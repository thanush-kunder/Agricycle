"""
AgriCycle CNN Inference & Verification Pipeline.
Implements 3-tier verification decision logic (ACCEPTED, UNCERTAIN, REJECTED)
with image quality checks and unknown-class rejection.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
from pathlib import Path
from typing import Dict, Any, Union, Optional
import numpy as np
from PIL import Image

# Ensure directory is on path for both direct execution and package imports
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        CATEGORIES,
        NUM_CLASSES,
        DISPLAY_NAMES,
        PLATFORM_ENUM_MAP,
        CONFIDENCE_ACCEPT_THRESHOLD,
        CONFIDENCE_REJECT_THRESHOLD,
        CONFIDENCE_MARGIN_THRESHOLD,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        BEST_MODEL_PATH,
        PRODUCTION_MODEL_PATH,
    )
    from .preprocessing import (
        load_and_validate_image,
        compute_laplacian_variance,
        preprocess_for_mobilenetv2,
    )
except ImportError:
    from config import (
        CATEGORIES,
        NUM_CLASSES,
        DISPLAY_NAMES,
        PLATFORM_ENUM_MAP,
        CONFIDENCE_ACCEPT_THRESHOLD,
        CONFIDENCE_REJECT_THRESHOLD,
        CONFIDENCE_MARGIN_THRESHOLD,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        BEST_MODEL_PATH,
        PRODUCTION_MODEL_PATH,
    )
    from preprocessing import (
        load_and_validate_image,
        compute_laplacian_variance,
        preprocess_for_mobilenetv2,
    )


class AgriculturalWasteClassifier:
    """Production-grade inference and verification classifier with 3-tier outcome evaluation."""

    def __init__(self, model_path: Optional[Union[str, Path]] = None):
        self.model = None
        self.model_path = Path(model_path) if model_path else self._find_model_weights()
        if self.model_path:
            self._load_model()

    def _find_model_weights(self) -> Optional[Path]:
        """Locates trained model weights if present."""
        if PRODUCTION_MODEL_PATH.exists() and PRODUCTION_MODEL_PATH.stat().st_size > 0:
            return PRODUCTION_MODEL_PATH
        if BEST_MODEL_PATH.exists() and BEST_MODEL_PATH.stat().st_size > 0:
            return BEST_MODEL_PATH
        return None

    def _load_model(self) -> None:
        """Loads model weights if TensorFlow is available."""
        try:
            import tensorflow as tf
            self.model = tf.keras.models.load_model(str(self.model_path))
            print(f"✓ AgriCycle CNN Model loaded from: {self.model_path}")
        except Exception as e:
            print(f"⚠️  Could not load weights from {self.model_path}: {e}")
            self.model = None

    def predict(
        self,
        image_source: Union[str, Path, bytes],
        filename: str = "uploaded_residue.jpg",
    ) -> Dict[str, Any]:
        """
        Executes full inference and 3-tier verification pipeline:
        1. Decodability & format validation
        2. Blur & visual quality assessment
        3. Model inference (if model weights exist)
        4. Confidence & margin evaluation
        5. Returns structured 3-tier decision (ACCEPTED / UNCERTAIN / REJECTED)
        """
        # Step 1: Image Validation
        img, err = load_and_validate_image(image_source)
        if err:
            return {
                "outcome": "REJECTED",
                "verified": False,
                "reason": f"Image validation failed: {err}",
                "detected_class": None,
                "display_name": None,
                "platform_waste_type": None,
                "confidence_score": 0.0,
                "blur_score": 0.0,
                "details": {"filename": filename, "error": err},
            }

        # Step 2: Quality & Blur Assessment
        w, h = img.size
        blur_score = compute_laplacian_variance(img)
        if blur_score < MIN_BLUR_LAPLACIAN_VARIANCE:
            return {
                "outcome": "REJECTED",
                "verified": False,
                "reason": f"Image is too blurry or low-contrast (Laplacian variance: {blur_score:.1f} < {MIN_BLUR_LAPLACIAN_VARIANCE})",
                "detected_class": None,
                "display_name": None,
                "platform_waste_type": None,
                "confidence_score": 0.0,
                "blur_score": round(blur_score, 2),
                "details": {"filename": filename, "dimensions": f"{w}x{h}"},
            }

        # Step 3: Check Model Availability
        if self.model is None:
            return {
                "outcome": "UNCERTAIN",
                "verified": False,
                "reason": "CNN model weights not found (Model has not been trained yet). Fallback verification active.",
                "detected_class": None,
                "display_name": None,
                "platform_waste_type": None,
                "confidence_score": 0.0,
                "blur_score": round(blur_score, 2),
                "details": {
                    "filename": filename,
                    "dimensions": f"{w}x{h}",
                    "notice": "Train the model using src/train.py after curating dataset.",
                },
            }

        # Step 4: Model Inference
        processed_arr = preprocess_for_mobilenetv2(img)
        batch = np.expand_dims(processed_arr, axis=0)
        predictions = self.model.predict(batch, verbose=0)[0]  # (10,)

        # Sort top predictions
        top_indices = np.argsort(predictions)[::-1]
        top1_idx = int(top_indices[0])
        top2_idx = int(top_indices[1])

        top1_class = CATEGORIES[top1_idx]
        top1_conf = float(predictions[top1_idx])
        top2_conf = float(predictions[top2_idx])
        margin = top1_conf - top2_conf

        # Step 5: 3-Tier Decision Logic
        if top1_class == "non_agricultural_waste":
            outcome = "REJECTED"
            verified = False
            reason = "Uploaded image does not appear to be agricultural crop residue."
        elif top1_conf < CONFIDENCE_REJECT_THRESHOLD:
            outcome = "REJECTED"
            verified = False
            reason = f"Low classification confidence ({top1_conf:.1%}). Likely out-of-distribution image."
        elif top1_conf >= CONFIDENCE_ACCEPT_THRESHOLD and margin >= CONFIDENCE_MARGIN_THRESHOLD:
            outcome = "ACCEPTED"
            verified = True
            reason = f"High-confidence match ({top1_conf:.1%}) for {DISPLAY_NAMES[top1_class]}."
        else:
            outcome = "UNCERTAIN"
            verified = False
            reason = f"Ambiguous classification (Top: {DISPLAY_NAMES[top1_class]} {top1_conf:.1%}, Runner-up: {DISPLAY_NAMES[CATEGORIES[top2_idx]]} {top2_conf:.1%}). Manual review required."

        return {
            "outcome": outcome,
            "verified": verified,
            "reason": reason,
            "detected_class": top1_class,
            "display_name": DISPLAY_NAMES[top1_class],
            "platform_waste_type": PLATFORM_ENUM_MAP[top1_class],
            "confidence_score": round(top1_conf, 4),
            "margin": round(margin, 4),
            "blur_score": round(blur_score, 2),
            "top_candidates": [
                {"category": CATEGORIES[idx], "confidence": round(float(predictions[idx]), 4)}
                for idx in top_indices[:3]
            ],
            "details": {
                "filename": filename,
                "dimensions": f"{w}x{h}",
                "model_used": "AgriCycle_MobileNetV2",
            },
        }


if __name__ == "__main__":
    classifier = AgriculturalWasteClassifier()
    print("\n" + "=" * 65)
    print("🌾 AGRICYCLE CNN INFERENCE TEST")
    print("=" * 65)
    print(f"Loaded Model Weights: {classifier.model_path or 'NONE (Model not trained yet)'}")
    print("Inference Engine Status: Ready to accept images.")
    print("=" * 65 + "\n")
