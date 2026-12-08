"""
AgriCycle AI Service
FastAPI microservice for CNN image verification and conversational AI agricultural advisor.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import os
import io
import sys
import math
import logging
from pathlib import Path
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, File, UploadFile, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import numpy as np
from PIL import Image
from dotenv import load_dotenv

# Modular AgriCycle Engines
from gemini_vision import (
    analyze_with_gemini_vision,
    analyze_with_heuristic_cv,
    INVALID_IMAGE_CATEGORY,
    SUPPORTED_CATEGORIES,
    normalize_category,
)
from clip_classifier import get_clip_classifier
from quality_engine import calculate_quality_assessment, RULES_VERSION, CATEGORY_QUALITY_CRITERIA
from recommendation_engine import get_recommendations_for_waste
from pricing_engine import estimate_waste_valuation, get_all_reference_prices, update_reference_price
from llm_chat import chat_orchestrator, stream_chat_orchestrator

# Configure logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("agricycle-ai")

# Load environment variables explicitly from ai-service/.env regardless of cwd
load_dotenv(Path(__file__).resolve().parent / ".env")

def is_valid_api_key(key: Optional[str]) -> bool:
    """Validate that an API key is present and not a placeholder value."""
    if not key:
        return False
    cleaned = key.strip()
    lower = cleaned.lower()
    if len(cleaned) < 10:
        return False
    if lower.startswith("your_") or "placeholder" in lower or "changeme" in lower:
        return False
    return True


PORT = int(os.getenv("PORT", 8000))
MODEL_PATH = os.getenv("MODEL_PATH", "models/crop_residue_cnn.h5")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

if not is_valid_api_key(GEMINI_API_KEY):
    logger.warning("GEMINI_API_KEY is missing or placeholder; Gemini Vision/Chat will use local fallback.")
if not is_valid_api_key(OPENAI_API_KEY):
    logger.info("OPENAI_API_KEY is not configured; OpenAI fallback is disabled.")

_CNN_CLASSIFIER = None
_CNN_INIT_ATTEMPTED = False


def get_cnn_classifier():
    """Lazily loads AgriculturalWasteClassifier from agricycle-cnn if trained weights exist."""
    global _CNN_CLASSIFIER, _CNN_INIT_ATTEMPTED
    if _CNN_INIT_ATTEMPTED:
        return _CNN_CLASSIFIER
    _CNN_INIT_ATTEMPTED = True

    repo_root = Path(__file__).resolve().parent.parent
    cnn_src = repo_root / "agricycle-cnn" / "src"
    if not cnn_src.exists():
        return None

    try:
        if str(cnn_src) not in sys.path:
            sys.path.insert(0, str(cnn_src))
        from predict import AgriculturalWasteClassifier

        candidate_paths = [
            Path(MODEL_PATH),
            repo_root / "agricycle-cnn" / "models" / "crop_residue_cnn.h5",
            repo_root / "agricycle-cnn" / "models" / "best_mobilenetv2_agricycle.keras",
        ]
        resolved_weights = next((p for p in candidate_paths if p.exists() and p.stat().st_size > 0), None)
        if resolved_weights is None:
            return None

        clf = AgriculturalWasteClassifier(model_path=resolved_weights)
        if clf.model is not None:
            _CNN_CLASSIFIER = clf
    except Exception as exc:
        logger.warning(f"Could not initialize AgriCycle CNN classifier (fallback active): {exc}")
        _CNN_CLASSIFIER = None
    return _CNN_CLASSIFIER

app = FastAPI(
    title="AgriCycle AI Service",
    description="Deep learning crop residue verification & conversational circular bio-economy advisor",
    version="1.0.0",
)

# CORS setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Supported crop residues according to backend schema
SUPPORTED_RESIDUES = [
    "Paddy Straw",
    "Coconut Husk",
    "Sugarcane Bagasse",
    "Areca Leaf",
    "Cotton Stalk",
    "Corn Stover",
    "Wheat Straw",
    "Other",
]

# Request & Response Models
class ChatMessage(BaseModel):
    role: str = Field(..., description="Role: user or assistant")
    content: str = Field(..., min_length=1, max_length=15000)

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=15000, description="User prompt or inquiry")
    history: Optional[List[ChatMessage]] = Field(default=[], description="Previous conversation turns")
    user_role: Optional[str] = Field(default="generator", description="generator (farmer) or utilizer (buyer)")
    crop_context: Optional[str] = Field(default=None, description="Optional crop residue context")

class ChatResponse(BaseModel):
    success: bool
    reply: str
    suggestions: List[str] = []
    disclaimer: Optional[str] = None
    model_used: Optional[str] = None
    provider: Optional[str] = None

class VerifyPathRequest(BaseModel):
    image_path: str = Field(..., description="Local server file path or URL to crop residue image")

class VerificationResponse(BaseModel):
    success: bool
    verified: bool
    crop_detected: str
    quality_grade: str
    moisture_percentage: float
    confidence_score: float
    verified_by: str
    details: Dict[str, Any]


class FarmerDetailsModel(BaseModel):
    quantity_kg: float = Field(..., gt=0, description="Available batch quantity in kg")
    moisture_percentage: Optional[float] = Field(default=None, ge=0, le=100, description="Measured moisture percentage, if known")
    storage_condition: Optional[str] = Field(default="Covered storage", description="Storage: Covered storage | Indoor storage | Open storage | Other")
    harvest_date: Optional[str] = Field(default=None, description="Harvest or collection date")
    location: Optional[str] = Field(default=None, description="Geographic location or village/district")
    additional_description: Optional[str] = Field(default=None, description="Any additional notes or physical measurements")
    is_dried: Optional[bool] = Field(default=False, description="Whether the material has been sun-dried")


class AssessQualityRequest(BaseModel):
    waste_type: str = Field(..., description="Agricultural waste category (auto-detected or farmer-corrected)")
    visual_observations: Dict[str, Any] = Field(..., description="Visual observations from image analysis")
    farmer_details: FarmerDetailsModel


class UpdatePriceRequest(BaseModel):
    category: str = Field(..., description="Waste category")
    grade: str = Field(..., description="Quality grade: A, B, or C")
    price: float = Field(..., gt=0, description="New reference price in ₹/kg")


@app.get("/health", tags=["Health"])
@app.get("/api/ai/health", tags=["Health"])
def health_check():
    """Health check endpoint for service monitoring."""
    cnn = get_cnn_classifier()
    clip_clf = get_clip_classifier()
    gemini_ok = is_valid_api_key(GEMINI_API_KEY)
    openai_ok = is_valid_api_key(OPENAI_API_KEY)
    return {
        "status": "ok",
        "service": "AgriCycle AI Microservice",
        "version": "1.0.0",
        "model_path": MODEL_PATH,
        "cnn_weights_loaded": bool(cnn is not None and cnn.model is not None),
        "clip_classifier_loaded": bool(clip_clf is not None and clip_clf.model is not None),
        "clip_model": clip_clf.model_name if clip_clf is not None else None,
        "gemini_configured": gemini_ok,
        "openai_configured": openai_ok,
        "external_llm_configured": gemini_ok or openai_ok,
        "mode": "external_llm" if (gemini_ok or openai_ok) else "heuristic_fallback",
    }


def analyze_image_heuristics(img: Image.Image) -> Dict[str, Any]:
    """
    Computer Vision heuristic analysis on crop residue images:
    - Analyzes RGB/HSV color spectrum for biomass classification
    - Measures texture variance via spatial gradients (Laplacian approximation)
    - Estimates moisture content based on green/wet absorption ratios
    """
    # Resize to standard analysis size (224x224)
    img_resized = img.resize((224, 224)).convert("RGB")
    arr = np.array(img_resized, dtype=np.float32) / 255.0  # (224, 224, 3)

    r_mean = float(np.mean(arr[:, :, 0]))
    g_mean = float(np.mean(arr[:, :, 1]))
    b_mean = float(np.mean(arr[:, :, 2]))

    # Grayscale conversion for texture variance & brightness
    gray = 0.2989 * arr[:, :, 0] + 0.5870 * arr[:, :, 1] + 0.1140 * arr[:, :, 2]
    brightness = float(np.mean(gray))
    greenness = float(g_mean / (r_mean + g_mean + b_mean + 1e-6))

    # Calculate discrete spatial gradients (texture roughness)
    dx = np.diff(gray, axis=1)
    dy = np.diff(gray, axis=0)
    texture_var = float(np.var(dx) + np.var(dy))

    # Moisture indicator:
    # Dry golden/yellow straw has high red and green with low blue.
    # Higher moisture/freshness is characterized by green dominance over red (excess green)
    # and darker water-saturated reflectance (lower brightness).
    excess_green = max(0.0, g_mean - r_mean)
    darkness = max(0.0, 0.6 - brightness)
    base_moisture = 11.0 + (excess_green * 35.0) + (darkness * 20.0)
    moisture_pct = round(max(8.0, min(38.0, base_moisture)), 1)

    # Determine Crop Residue classification based on spectral signatures
    # Coconut husk: deep brownish-red, fibrous texture
    # Paddy straw: golden-yellow, high red/green, lower blue
    # Sugarcane Bagasse: pale whitish-yellow, high brightness
    # Areca Leaf: dark green/brownish large flat leaf texture
    # Corn Stover: pale yellow-tan with fibrous stalks
    if greenness > 0.40 and excess_green > 0.05:
        detected_crop = "Areca Leaf"
    elif r_mean > 0.45 and g_mean > 0.35 and b_mean < 0.25:
        detected_crop = "Paddy Straw"
    elif r_mean > 0.40 and g_mean < 0.30 and b_mean < 0.22:
        detected_crop = "Coconut Husk"
    elif brightness > 0.55 and abs(r_mean - g_mean) < 0.10:
        detected_crop = "Sugarcane Bagasse"
    elif brightness > 0.45 and r_mean > 0.38:
        detected_crop = "Wheat Straw"
    elif texture_var > 0.04 and r_mean > 0.30:
        detected_crop = "Cotton Stalk"
    else:
        detected_crop = "Paddy Straw"  # Default common baseline

    # Determine Quality Grade
    # Grade A: Moisture < 16%, high texture uniformity, bright golden/dry tone
    # Grade B: Moisture 16% - 24%
    # Grade C: Moisture > 24% (high risk of mold/spoilage during storage)
    if moisture_pct < 16.0 and brightness > 0.35:
        quality_grade = "Grade A (High)"
        confidence = round(0.88 + (texture_var * 0.1), 2)
    elif moisture_pct <= 24.0:
        quality_grade = "Grade B (Medium)"
        confidence = round(0.80 + (texture_var * 0.08), 2)
    else:
        quality_grade = "Grade C (Low)"
        confidence = round(0.72 + (texture_var * 0.05), 2)

    confidence = min(0.98, max(0.65, confidence))
    is_verified = confidence >= 0.70

    return {
        "crop_detected": detected_crop,
        "quality_grade": quality_grade,
        "moisture_percentage": moisture_pct,
        "confidence_score": confidence,
        "is_verified": is_verified,
        "texture_roughness": round(texture_var, 4),
        "brightness": round(brightness, 3),
    }


def _storage_recommendation(moisture_percentage: float) -> str:
    return (
        "Safe for baling and storage"
        if moisture_percentage < 16.0
        else "Dry under sunlight before baling to prevent fungal decay"
    )


def _build_gemini_verification_response(
    gem_res: Dict[str, Any],
    analysis: Dict[str, Any],
    filename: str,
    width: int,
    height: int,
    verified_by: str,
    engine: str,
    extra_details: Optional[Dict[str, Any]] = None,
) -> VerificationResponse:
    """Formats a live Gemini Vision response into a standard VerificationResponse."""
    gem_crop = normalize_category(gem_res.get("waste_type", ""))
    gem_conf = float(gem_res.get("identification_confidence", 0.75))
    gem_grade = (gem_res.get("visual_quality") or {}).get("preliminary_grade", "B")
    grade_label = (
        "Grade A (High)" if gem_grade == "A"
        else ("Grade B (Medium)" if gem_grade == "B" else "Grade C (Low)")
    )
    is_valid_agri = (
        gem_crop not in (INVALID_IMAGE_CATEGORY, "Other Agricultural Residues")
        and gem_conf >= 0.70
    )
    details: Dict[str, Any] = {
        "filename": filename,
        "dimensions": f"{width}x{height}",
        "engine": engine,
        "gemini_source": gem_res.get("analysis_source"),
        "visual_observations": gem_res.get("visual_observations", {}),
        "visual_quality": gem_res.get("visual_quality", {}),
        "warnings": gem_res.get("warnings", []),
        "storage_recommendation": _storage_recommendation(analysis["moisture_percentage"]),
    }
    if extra_details:
        details.update(extra_details)

    return VerificationResponse(
        success=True,
        verified=is_valid_agri,
        crop_detected=gem_crop,
        quality_grade=grade_label,
        moisture_percentage=analysis["moisture_percentage"],
        confidence_score=round(gem_conf, 4),
        verified_by=verified_by,
        details=details,
    )


def process_image_bytes(contents: bytes, filename: str = "image.jpg") -> VerificationResponse:
    """Helper function to validate and verify uploaded crop residue images (Gemini Vision primary, offline CV fallback)."""
    if len(contents) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image file exceeds maximum 10MB size limit.")

    try:
        image = Image.open(io.BytesIO(contents))
        image.verify()
        image = Image.open(io.BytesIO(contents))
    except Exception as e:
        logger.error(f"Invalid image structure: {str(e)}")
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid, decodable image.")

    width, height = image.size
    if width < 50 or height < 50:
        raise HTTPException(status_code=400, detail="Image resolution too small for accurate verification (min 50x50).")

    analysis = analyze_image_heuristics(image)
    cnn = get_cnn_classifier()
    if cnn is not None and cnn.model is not None:
        cnn_res = cnn.predict(contents, filename=filename)
        cnn_outcome = cnn_res.get("outcome", "UNCERTAIN")

        # Hybrid safeguard: if CNN is UNCERTAIN on a tricky/random upload, defer to Gemini Vision if available
        if cnn_outcome == "UNCERTAIN":
            gem_res = analyze_with_gemini_vision(
                image_bytes=contents,
                api_key=os.getenv("GEMINI_API_KEY"),
                model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-flash"),
                filename=filename,
            )
            if str(gem_res.get("analysis_source", "")).startswith("Gemini_Vision_"):
                return _build_gemini_verification_response(
                    gem_res=gem_res,
                    analysis=analysis,
                    filename=filename,
                    width=width,
                    height=height,
                    verified_by="AgriCycle_MobileNetV2+GeminiVision",
                    engine="MobileNetV2_CNN_Uncertain_Gemini_Fallback",
                    extra_details={
                        "cnn_outcome": cnn_outcome,
                        "cnn_reason": cnn_res.get("reason"),
                        "top_candidates": cnn_res.get("top_candidates", []),
                    },
                )

            # Gemini unavailable/offline while CNN was UNCERTAIN: keep verified=False cleanly
            return VerificationResponse(
                success=True,
                verified=False,
                crop_detected=cnn_res.get("platform_waste_type") or cnn_res.get("display_name") or analysis["crop_detected"],
                quality_grade=analysis["quality_grade"],
                moisture_percentage=analysis["moisture_percentage"],
                confidence_score=float(cnn_res.get("confidence_score", analysis["confidence_score"])),
                verified_by="AgriCycle_MobileNetV2",
                details={
                    "filename": filename,
                    "dimensions": f"{width}x{height}",
                    "engine": "MobileNetV2_CNN_Uncertain_Offline",
                    "cnn_outcome": cnn_outcome,
                    "cnn_reason": cnn_res.get("reason"),
                    "top_candidates": cnn_res.get("top_candidates", []),
                    "texture_score": analysis["texture_roughness"],
                    "brightness_index": analysis["brightness"],
                    "storage_recommendation": _storage_recommendation(analysis["moisture_percentage"]),
                },
            )

        return VerificationResponse(
            success=True,
            verified=bool(cnn_res.get("verified", False)),
            crop_detected=cnn_res.get("platform_waste_type") or cnn_res.get("display_name") or analysis["crop_detected"],
            quality_grade=analysis["quality_grade"],
            moisture_percentage=analysis["moisture_percentage"],
            confidence_score=float(cnn_res.get("confidence_score", analysis["confidence_score"])),
            verified_by="AgriCycle_MobileNetV2",
            details={
                "filename": filename,
                "dimensions": f"{width}x{height}",
                "engine": "MobileNetV2_CNN",
                "cnn_outcome": cnn_outcome,
                "cnn_reason": cnn_res.get("reason"),
                "top_candidates": cnn_res.get("top_candidates", []),
                "texture_score": analysis["texture_roughness"],
                "brightness_index": analysis["brightness"],
                "storage_recommendation": _storage_recommendation(analysis["moisture_percentage"]),
            },
        )

    # Tier 2: Zero-Shot SigLIP Classifier (all 10 AgriCycle classes + out-of-domain rejection offline)
    clip_clf = get_clip_classifier()
    if clip_clf is not None and clip_clf.model is not None:
        clip_res = clip_clf.predict(contents, filename=filename)
        clip_outcome = clip_res.get("outcome", "UNCERTAIN")

        if clip_outcome == "REJECTED":
            return VerificationResponse(
                success=True,
                verified=False,
                crop_detected=INVALID_IMAGE_CATEGORY,
                quality_grade="Grade C (Low)",
                moisture_percentage=analysis["moisture_percentage"],
                confidence_score=float(clip_res.get("confidence_score", 0.0)),
                verified_by="AgriCycle_SigLIP_ZeroShot",
                details={
                    "filename": filename,
                    "dimensions": f"{width}x{height}",
                    "engine": "SigLIP_ZeroShot_Classifier",
                    "clip_model": clip_res.get("model_name"),
                    "clip_outcome": clip_outcome,
                    "clip_reason": clip_res.get("reason"),
                    "top_candidates": clip_res.get("top_candidates", []),
                    "texture_score": analysis["texture_roughness"],
                    "brightness_index": analysis["brightness"],
                    "storage_recommendation": "Image rejected: upload a clear photograph of genuine agricultural crop residue.",
                },
            )

        if clip_outcome == "UNCERTAIN":
            gem_res = analyze_with_gemini_vision(
                image_bytes=contents,
                api_key=os.getenv("GEMINI_API_KEY"),
                model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-flash"),
                filename=filename,
            )
            if str(gem_res.get("analysis_source", "")).startswith("Gemini_Vision_"):
                return _build_gemini_verification_response(
                    gem_res=gem_res,
                    analysis=analysis,
                    filename=filename,
                    width=width,
                    height=height,
                    verified_by="AgriCycle_SigLIP+GeminiVision",
                    engine="SigLIP_Uncertain_Gemini_Fallback",
                    extra_details={
                        "clip_outcome": clip_outcome,
                        "clip_reason": clip_res.get("reason"),
                        "top_candidates": clip_res.get("top_candidates", []),
                    },
                )

            return VerificationResponse(
                success=True,
                verified=False,
                crop_detected=clip_res.get("display_name") or analysis["crop_detected"],
                quality_grade=analysis["quality_grade"],
                moisture_percentage=analysis["moisture_percentage"],
                confidence_score=float(clip_res.get("confidence_score", analysis["confidence_score"])),
                verified_by="AgriCycle_SigLIP_ZeroShot",
                details={
                    "filename": filename,
                    "dimensions": f"{width}x{height}",
                    "engine": "SigLIP_Uncertain_Offline",
                    "clip_model": clip_res.get("model_name"),
                    "clip_outcome": clip_outcome,
                    "clip_reason": clip_res.get("reason"),
                    "top_candidates": clip_res.get("top_candidates", []),
                    "texture_score": analysis["texture_roughness"],
                    "brightness_index": analysis["brightness"],
                    "storage_recommendation": _storage_recommendation(analysis["moisture_percentage"]),
                },
            )

        return VerificationResponse(
            success=True,
            verified=bool(clip_res.get("verified", False)),
            crop_detected=clip_res.get("display_name") or analysis["crop_detected"],
            quality_grade=analysis["quality_grade"],
            moisture_percentage=analysis["moisture_percentage"],
            confidence_score=float(clip_res.get("confidence_score", analysis["confidence_score"])),
            verified_by="AgriCycle_SigLIP_ZeroShot",
            details={
                "filename": filename,
                "dimensions": f"{width}x{height}",
                "engine": "SigLIP_ZeroShot_Classifier",
                "clip_model": clip_res.get("model_name"),
                "clip_outcome": clip_outcome,
                "clip_reason": clip_res.get("reason"),
                "top_candidates": clip_res.get("top_candidates", []),
                "texture_score": analysis["texture_roughness"],
                "brightness_index": analysis["brightness"],
                "storage_recommendation": _storage_recommendation(analysis["moisture_percentage"]),
            },
        )

    # Primary verification via Gemini Vision (with graceful offline local CV heuristic fallback)
    gem_res = analyze_with_gemini_vision(
        image_bytes=contents,
        api_key=os.getenv("GEMINI_API_KEY"),
        model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-flash"),
        filename=filename,
    )
    if str(gem_res.get("analysis_source", "")).startswith("Gemini_Vision_"):
        return _build_gemini_verification_response(
            gem_res=gem_res,
            analysis=analysis,
            filename=filename,
            width=width,
            height=height,
            verified_by="AgriCycle_GeminiVision",
            engine="Gemini_Vision_Primary",
        )

    return VerificationResponse(
        success=True,
        verified=analysis["is_verified"],
        crop_detected=analysis["crop_detected"],
        quality_grade=analysis["quality_grade"],
        moisture_percentage=analysis["moisture_percentage"],
        confidence_score=analysis["confidence_score"],
        verified_by="AI_CNN",
        details={
            "filename": filename,
            "dimensions": f"{width}x{height}",
            "engine": "Heuristic_Fallback_Gemini_Offline",
            "texture_score": analysis["texture_roughness"],
            "brightness_index": analysis["brightness"],
            "warnings": gem_res.get("warnings", []),
            "storage_recommendation": _storage_recommendation(analysis["moisture_percentage"]),
        },
    )


@app.post("/api/ai/verify-image", response_model=VerificationResponse, tags=["AI Verification"])
def verify_crop_image(file: UploadFile = File(...)):
    """
    Accepts an uploaded crop residue image file, validates MIME type and dimensions,
    and runs the CNN / computer vision quality assessment.
    """
    allowed_types = ["image/jpeg", "image/png", "image/webp", "image/jpg"]
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{file.content_type}'. Please upload JPEG, PNG, or WebP images.",
        )

    try:
        contents = file.file.read()
    except Exception as e:
        logger.error(f"Error reading file upload: {str(e)}")
        raise HTTPException(status_code=400, detail="Failed to read uploaded image.")

    return process_image_bytes(contents, file.filename or "uploaded_crop.jpg")


@app.post("/api/ai/verify-path", response_model=VerificationResponse, tags=["AI Verification"])
def verify_image_by_path(req: VerifyPathRequest):
    """
    Verifies an image stored on the local filesystem (e.g. server/uploads) or reachable path.
    """
    path = req.image_path.strip()
    if not path:
        raise HTTPException(status_code=400, detail="image_path cannot be empty.")

    # Resolve relative server upload path if passed like '/uploads/xyz.jpg'
    resolved_path = path
    if path.startswith("/uploads/"):
        server_uploads = os.path.join(os.path.dirname(__file__), "..", "server", "uploads", path.replace("/uploads/", ""))
        resolved_path = os.path.abspath(server_uploads)

    if not os.path.exists(resolved_path):
        raise HTTPException(status_code=404, detail=f"Image file not found at path: {path}")

    try:
        with open(resolved_path, "rb") as f:
            contents = f.read()
    except Exception as e:
        logger.error(f"Error reading image path {resolved_path}: {e}")
        raise HTTPException(status_code=500, detail="Error reading local image file.")

    return process_image_bytes(contents, os.path.basename(resolved_path))


def generate_expert_advisory(prompt: str, user_role: str, crop_context: Optional[str] = None) -> Dict[str, Any]:
    """
    Expert domain knowledge reasoning engine for AgriCycle.
    Provides accurate, reliable agricultural guidance for crop residue valorization.
    """
    p_lower = prompt.lower()

    # Topic 1: Paddy Straw
    if "paddy" in p_lower or "straw" in p_lower or (crop_context and "paddy" in crop_context.lower()):
        reply = (
            "🌾 **Paddy Straw Valorization & Utilization Guidance:**\n\n"
            "1. **Mushroom Cultivation:** Paddy straw is the premier substrate for cultivating Oyster (*Pleurotus*) "
            "and Paddy Straw (*Volvariella volvacea*) mushrooms. Yields reach 50–70% biological efficiency with pasteurized straw.\n"
            "2. **Bio-pellets & Briquettes:** Straw compressed into 6–8mm pellets serves as a high-calorific alternative "
            "to coal in cement factories and thermal boilers (Calorific value: ~3,200–3,500 kcal/kg).\n"
            "3. **Composting & Mulching:** In-situ retention or aerobic microbial decomposition enriches soil organic carbon "
            "and saves up to 25% of subsequent NPK fertilizer requirements.\n"
            "4. **Biogas & Compressed Bio-Gas (CBG):** Anaerobic digestion yields methane, preventing open-field burning.\n\n"
            "💡 **Market Tip:** Keep moisture below 15% to qualify for **Grade A** listing pricing (typically ₹1.50–₹2.50/kg in Karnataka)."
        )
        suggestions = [
            "How do I prepare straw for mushroom cultivation?",
            "What is the average price of baled paddy straw?",
            "How to measure straw moisture without expensive equipment?",
        ]

    # Topic 2: Coconut Husk & Coir
    elif "coconut" in p_lower or "husk" in p_lower or "coir" in p_lower:
        reply = (
            "🥥 **Coconut Husk & Shell Circular Economy:**\n\n"
            "1. **Coir Fiber Extraction:** Husk fibers are spun into geo-textiles, coir ropes, and erosion-control netting.\n"
            "2. **Coco Peat / Coir Pith:** High water-retention medium used globally in horticulture, urban gardening, "
            "and hydroponic substrates. Desalinated coco peat commands significant export value.\n"
            "3. **Activated Carbon:** Coconut shells produce high-grade microporous activated carbon for water purification "
            "and gold recovery.\n\n"
            "💡 **Logistics:** Husks require bulk volume transport. Self-pickup by regional coir de-fibering mills is common."
        )
        suggestions = [
            "How to sell coconut husks to coir mills?",
            "What is the bulk price for raw coconut husks?",
            "How to wash and neutralize coco peat for nursery use?",
        ]

    # Topic 3: Sugarcane Bagasse
    elif "bagasse" in p_lower or "sugarcane" in p_lower:
        reply = (
            "🎋 **Sugarcane Bagasse Applications:**\n\n"
            "1. **Paper & Pulp Industry:** Excellent non-wood fiber source for eco-friendly kraft paper and cardboard packaging.\n"
            "2. **Bio-degradable Tableware:** Thermoformed tableware (plates, clamshell containers) replacing single-use plastics.\n"
            "3. **Cogeneration Boilers:** Sugar mills generate their own electricity and export surplus power to the state grid.\n"
            "4. **Cellulosic 2G Ethanol:** Bio-refineries hydrolyze bagasse into fermentable sugars for green fuel blending."
        )
        suggestions = [
            "Who buys sugarcane bagasse near me?",
            "What moisture level is required for boiler fuel?",
            "Can bagasse be fed to livestock as cattle fodder?",
        ]

    # Topic 4: Areca Leaf
    elif "areca" in p_lower or "leaf" in p_lower or "plate" in p_lower:
        reply = (
            "🍃 **Areca Leaf Utilization & Value Addition:**\n\n"
            "1. **Eco-Friendly Tableware:** Naturally fallen areca sheaths are washed, heat-pressed, and trimmed into biodegradable plates, bowls, and cutlery.\n"
            "2. **Export Demand:** Areca leaf tableware is heavily exported to European and North American markets as a zero-plastic alternative.\n"
            "3. **Compost & Mulch:** Rejected leaves can be shredded for intensive orchard mulching and vermicomposting.\n\n"
            "💡 **Market Tip:** Dry, undamaged leaves free of fungal spots command ₹1.00–₹2.00 per leaf from plate-pressing manufacturers in coastal Karnataka."
        )
        suggestions = [
            "How to preserve areca leaves before pressing?",
            "What machinery is needed for areca plate making?",
            "What is the market price per 1000 areca leaves?",
        ]

    # Topic 5: Price / Rates
    elif "price" in p_lower or "rate" in p_lower or "cost" in p_lower or "value" in p_lower:
        reply = (
            "💰 **AgriCycle Market Price Guide (Karnataka & South India):**\n\n"
            "• **Paddy Straw (Baled):** ₹1.50 – ₹2.50 per kg (Free or nominal in-field if buyer incurs baling & haulage)\n"
            "• **Coconut Husk:** ₹0.50 – ₹1.20 per husk (or ₹800 – ₹1,500 per metric ton)\n"
            "• **Sugarcane Bagasse:** ₹1.80 – ₹2.80 per kg (dry basis, dependent on distance to paper mills/distilleries)\n"
            "• **Areca Leaf:** ₹1.00 – ₹2.00 per whole dry leaf suitable for plate pressing\n"
            "• **Cotton Stalks / Corn Stover:** ₹1.20 – ₹2.00 per kg for biomass power plants\n\n"
            "🚚 *Note: Transport distance significantly impacts net realization. Use AgriCycle's Haversine proximity match to find buyers within 30 km.*"
        )
        suggestions = [
            "How is the transport cost calculated?",
            "What is the minimum quantity buyers usually purchase?",
            "How does AI Quality Grade affect my listing price?",
        ]

    # Topic 6: Burning / Pollution / Environmental Impact
    elif "burn" in p_lower or "smoke" in p_lower or "pollution" in p_lower or "emission" in p_lower or "co2" in p_lower:
        reply = (
            "🌱 **Environmental Impact & Stubble Burning Prevention:**\n\n"
            "• **Emissions Avoided:** Burning 1 metric ton of crop residue releases ~1,460 kg of CO2 equivalent, "
            "along with toxic particulate matter (PM2.5, PM10), carbon monoxide, and nitrous oxide.\n"
            "• **Soil Health Protection:** Open burning kills beneficial nitrogen-fixing soil microflora, volatilizes "
            "valuable organic nitrogen and sulfur, and hardens the topsoil.\n"
            "• **AgriCycle Impact:** Every completed exchange on AgriCycle automatically computes the biomass diverted "
            "and CO2 mitigated, displaying verified carbon metrics on your public impact dashboard."
        )
        suggestions = [
            "How do I check my carbon mitigation score?",
            "What are the legal regulations against crop residue burning?",
            "What microbial decomposers can speed up soil enrichment?",
        ]

    # Default general greeting & guidance
    else:
        reply = (
            "Hello! I am **AgriCycle AI Advisor**, your agricultural circular bio-economy assistant.\n\n"
            "I can assist you with:\n"
            "• **Crop Residue Valorization:** Finding the best commercial reuse for paddy straw, coconut husk, bagasse, and areca leaves.\n"
            "• **Quality & Moisture Advice:** Tips to achieve **Grade A** certification and higher marketplace rates.\n"
            "• **Fair Pricing Guidance:** Current market rates and haulage feasibility estimates.\n"
            "• **Circular Bio-Economy:** Mushroom farming substrates, bio-pellets, coir fiber, and composting methods.\n\n"
            "How can I help you today? Please feel free to ask about any specific crop residue or marketplace requirement!"
        )
        suggestions = [
            "What can I do with surplus paddy straw?",
            "How to sell coconut husks on AgriCycle?",
            "What are the typical buying rates for biomass?",
        ]

    return {
        "reply": reply,
        "suggestions": suggestions,
        "disclaimer": "AI recommendations are for advisory guidance. Verify localized market contracts before final commercial transactions.",
    }


@app.post("/api/ai/chat", response_model=ChatResponse, tags=["Conversational AI"])
def chat_with_advisor(req: ChatRequest):
    """
    Conversational AI endpoint providing open-ended dialogue, coding, analysis,
    and agricultural circular bio-economy expertise.
    """
    clean_message = req.message.strip()
    if not clean_message:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message prompt cannot be empty or solely whitespace.",
        )

    logger.info(f"Chat request received: '{clean_message[:50]}...' [Role: {req.user_role}]")

    history_dicts = [{"role": h.role, "content": h.content} for h in (req.history or [])]
    result = chat_orchestrator(
        message=clean_message,
        history=history_dicts,
        user_role=req.user_role or "generator",
        crop_context=req.crop_context,
    )

    return ChatResponse(
        success=True,
        reply=result["reply"],
        suggestions=result.get("suggestions", []),
        disclaimer=result.get("disclaimer"),
        model_used=result.get("model_used"),
        provider=result.get("provider"),
    )


@app.post("/api/ai/chat/stream", tags=["Conversational AI"])
async def stream_chat_with_advisor(req: ChatRequest):
    """
    Streaming Conversational AI endpoint yielding Server-Sent Events (SSE).
    """
    clean_message = req.message.strip()
    if not clean_message:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message prompt cannot be empty or solely whitespace.",
        )

    logger.info(f"Streaming chat request: '{clean_message[:50]}...'")
    history_dicts = [{"role": h.role, "content": h.content} for h in (req.history or [])]

    def event_stream():
        import json
        try:
            for chunk in stream_chat_orchestrator(
                message=clean_message,
                history=history_dicts,
                user_role=req.user_role or "generator",
                crop_context=req.crop_context,
            ):
                payload = json.dumps({"chunk": chunk, "done": False})
                yield f"data: {payload}\n\n"
            yield f"data: {json.dumps({'chunk': '', 'done': True})}\n\n"
        except Exception as e:
            logger.error(f"Stream error: {e}")
            yield f"data: {json.dumps({'error': str(e), 'done': True})}\n\n"

    from fastapi.responses import StreamingResponse
    return StreamingResponse(event_stream(), media_type="text/event-stream")


# ==============================================================================
# Quality Assessment & Intelligent Valuation Endpoints
# ==============================================================================

def _build_rejected_analysis_response(
    filename: str,
    heuristics: Dict[str, Any],
    local_pred: Dict[str, Any],
    local_engine_name: Optional[str],
    contamination_label: str = "Non-agricultural material / unrelated object",
) -> Dict[str, Any]:
    """Builds a standardized rejected response when an image fails agricultural residue verification."""
    reason = (
        local_pred.get("reason")
        or "Non-agricultural or unrelated object detected. Please upload a clear photo of crop residue."
    )
    confidence = float(local_pred.get("confidence_score", 0.0))
    return {
        "success": True,
        "filename": filename,
        "verified": False,
        "waste_type": INVALID_IMAGE_CATEGORY,
        "identification_confidence": confidence,
        "visual_observations": {
            "colour": heuristics["visual_observations"]["colour"],
            "visible_condition": "Poor",
            "visible_damage": "High",
            "visible_contamination": contamination_label,
            "visible_deterioration": "Not applicable",
            "fungal_growth": "Not applicable",
        },
        "visual_quality": {
            "preliminary_grade": "C",
            "description": reason,
            "confidence": confidence,
        },
        "warnings": [reason],
        "recommended_next_steps": [
            "Upload a clear photograph of genuine agricultural crop residue (e.g., straw, husk, bagasse, shells, or stalks)."
        ],
        "top_candidates": local_pred.get("top_candidates", []),
        "analysis_source": local_engine_name,
    }


@app.post("/api/ai/analyze-waste", tags=["Quality & Valuation"])
async def analyze_waste_image(
    file: Optional[UploadFile] = File(None),
    image_path: Optional[str] = Query(None),
):
    """
    Step 1 & 2: Analyzes agricultural waste image using Google Gemini Vision API
    (with automatic fallback to local Computer Vision heuristic if offline).
    Returns structured visual observations and preliminary grade.
    """
    contents = b""
    filename = "crop_residue.jpg"

    if file is not None:
        filename = file.filename or "crop_residue.jpg"
        contents = await file.read()
    elif image_path:
        path = image_path.strip()
        resolved_path = path
        if path.startswith("/uploads/"):
            server_uploads = os.path.join(os.path.dirname(__file__), "..", "server", "uploads", path.replace("/uploads/", ""))
            resolved_path = os.path.abspath(server_uploads)
        if not os.path.exists(resolved_path):
            raise HTTPException(status_code=404, detail=f"Image file not found: {path}")
        with open(resolved_path, "rb") as f:
            contents = f.read()
        filename = os.path.basename(resolved_path)
    else:
        raise HTTPException(
            status_code=400,
            detail="Please provide an image file upload or image_path parameter.",
        )

    if not contents or len(contents) == 0:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")

    # Validate decodable image before running vision models
    try:
        pil_img = Image.open(io.BytesIO(contents))
        pil_img.verify()
        pil_img = Image.open(io.BytesIO(contents)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid image.")

    heuristics = analyze_with_heuristic_cv(contents, filename)
    cnn = get_cnn_classifier()
    clip_clf = get_clip_classifier()

    local_pred: Optional[Dict[str, Any]] = None
    local_engine_name = None

    if cnn is not None and getattr(cnn, "model", None) is not None:
        cnn_res = cnn.predict(contents, filename=filename)
        if cnn_res.get("outcome") in ("ACCEPTED", "REJECTED"):
            local_pred = cnn_res
            local_engine_name = "MobileNetV2_CNN"

    if local_pred is None and clip_clf is not None and clip_clf.model is not None:
        local_pred = clip_clf.predict(contents, filename=filename)
        local_engine_name = f"SigLIP_ZeroShot ({local_pred.get('model_name', 'ViT-B-16-SigLIP')})"

    # If local deep-learning classifier explicitly rejected non-agricultural content, reject cleanly offline
    if local_pred is not None and local_pred.get("outcome") == "REJECTED":
        return _build_rejected_analysis_response(filename, heuristics, local_pred, local_engine_name)

    # Optionally enrich visual observations using Gemini Vision when configured (bounded timeout when SigLIP already succeeded)
    gemini_analysis = analyze_with_gemini_vision(
        image_bytes=contents,
        api_key=os.getenv("GEMINI_API_KEY"),
        model_name=os.getenv("GEMINI_MODEL", "gemini-1.5-flash"),
        filename=filename,
        timeout_sec=5 if (local_pred is not None and local_pred.get("outcome") == "ACCEPTED") else 20,
    )
    gemini_live = str(gemini_analysis.get("analysis_source", "")).startswith("Gemini_Vision_")

    if gemini_live and gemini_analysis.get("waste_type") == INVALID_IMAGE_CATEGORY:
        return {
            "success": True,
            "filename": filename,
            "verified": False,
            **gemini_analysis,
            "top_candidates": local_pred.get("top_candidates", []) if local_pred else [],
        }

    if local_pred is not None and local_pred.get("outcome") == "ACCEPTED":
        detected_type = local_pred.get("platform_waste_type") or gemini_analysis.get("waste_type") or heuristics["waste_type"]
        # Use Gemini's detailed observations when live, otherwise local CV surface observations
        base_obs = gemini_analysis if gemini_live else heuristics
        source_label = (
            f"{local_engine_name} + {gemini_analysis['analysis_source']}"
            if gemini_live
            else local_engine_name
        )
        return {
            "success": True,
            "filename": filename,
            "verified": True,
            "waste_type": detected_type,
            "identification_confidence": float(local_pred.get("confidence_score", 0.85)),
            "visual_observations": base_obs.get("visual_observations", heuristics["visual_observations"]),
            "visual_quality": base_obs.get("visual_quality", heuristics["visual_quality"]),
            "warnings": list(base_obs.get("warnings", [])) if gemini_live else [],
            "recommended_next_steps": base_obs.get("recommended_next_steps", heuristics["recommended_next_steps"]),
            "top_candidates": local_pred.get("top_candidates", []),
            "analysis_source": source_label,
        }

    # If SigLIP/CNN was uncertain and Gemini Vision is offline/unavailable, do NOT accept via heuristic fallback
    if local_pred is not None and not gemini_live and local_pred.get("outcome") != "ACCEPTED":
        return _build_rejected_analysis_response(
            filename,
            heuristics,
            local_pred,
            local_engine_name,
            contamination_label="Unverified / non-agricultural image",
        )

    # Fallback: Gemini Vision primary or Heuristic CV
    is_valid = gemini_analysis.get("waste_type") != INVALID_IMAGE_CATEGORY
    return {
        "success": True,
        "filename": filename,
        "verified": is_valid,
        **gemini_analysis,
        "top_candidates": local_pred.get("top_candidates", []) if local_pred else [],
    }


@app.post("/api/ai/assess-quality", tags=["Quality & Valuation"])
def assess_waste_quality(req: AssessQualityRequest):
    """
    Step 3-7: Evaluates farmer-provided details alongside visual observations
    using the deterministic Python Quality Assessment Engine, Recommendation Engine,
    and Intelligent Price Estimation Engine.
    """
    waste_type = normalize_category(req.waste_type)
    farmer_dict = req.farmer_details.model_dump()
    visual_obs = req.visual_observations

    # 1. Quality Assessment Engine
    assessment = calculate_quality_assessment(
        waste_type=waste_type,
        visual_observations=visual_obs,
        farmer_details=farmer_dict,
    )

    # 2. Recommendation Engine
    grade_code = assessment["grade_code"]
    visible_damage = visual_obs.get("visible_damage", "Low")
    visible_contamination = visual_obs.get("visible_contamination", "Low")
    recommendations = get_recommendations_for_waste(
        waste_type=waste_type,
        grade_code=grade_code,
        visible_damage=visible_damage,
        visible_contamination=visible_contamination,
    )

    # 3. Intelligent Price Estimation Engine
    quantity_kg = farmer_dict.get("quantity_kg", 100.0)
    location = farmer_dict.get("location")
    valuation = estimate_waste_valuation(
        waste_type=waste_type,
        grade_code=grade_code,
        quantity_kg=quantity_kg,
        location=location,
        quality_score=assessment["quality_score"],
    )

    return {
        "success": True,
        "waste_type": waste_type,
        "quality_grade": assessment["final_grade"],
        "grade_code": grade_code,
        "quality_score": assessment["quality_score"],
        "assessment_completeness": assessment["assessment_completeness"],
        "score_breakdown": assessment["score_breakdown"],
        "grading_rules_version": assessment["grading_rules_version"],
        "category_criteria": assessment["category_criteria"],
        "recommendations": recommendations,
        "valuation": valuation,
        "disclaimer": assessment["disclaimer"],
    }


@app.get("/api/ai/pricing-references", tags=["Quality & Valuation"])
def get_pricing_references_endpoint():
    """Returns administrator reference pricing catalog."""
    return get_all_reference_prices()


@app.put("/api/ai/pricing-references", tags=["Quality & Valuation"])
def update_pricing_reference_endpoint(req: UpdatePriceRequest):
    """Administrator endpoint to update reference price for a waste category and grade."""
    category = normalize_category(req.category)
    success = update_reference_price(category, req.grade.upper(), req.price)
    if not success:
        raise HTTPException(
            status_code=400,
            detail=f"Could not update pricing for category '{req.category}' and grade '{req.grade}'.",
        )
    return {
        "success": True,
        "message": f"Updated {category} Grade {req.grade.upper()} reference price to ₹{req.price:.2f}/kg",
        "pricing": get_all_reference_prices(),
    }


@app.get("/api/ai/grading-rules", tags=["Quality & Valuation"])
def get_grading_rules_endpoint():
    """Returns category-specific quality grading criteria and rules version."""
    return {
        "success": True,
        "rules_version": RULES_VERSION,
        "supported_categories": SUPPORTED_CATEGORIES,
        "criteria": CATEGORY_QUALITY_CRITERIA,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=PORT, reload=True)
