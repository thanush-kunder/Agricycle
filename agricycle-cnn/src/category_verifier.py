"""
AgriCycle Category Verification & Three-Level Decision Engine.
Implements:
1. Category-specific semantic and visual biomass descriptors for all 10 classes.
2. Distinction between raw agricultural materials and post-harvest waste residue.
3. Three-level decision engine:
   - HIGH_CONFIDENCE: Placed in automated approval shortlist (requires verified open licence).
   - MEDIUM_CONFIDENCE: Sent to human review interface.
   - LOW_CONFIDENCE: Quarantined or rejected (corrupt, duplicate, illustration, off-topic).
4. Detailed audit trail and reasoning for every automated decision.

Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import os
from pathlib import Path
from typing import Dict, List, Any, Optional, Tuple
import numpy as np
from PIL import Image

try:
    from .config import (
        CATEGORIES,
        DISPLAY_NAMES,
        DATASET_DIR,
        RAW_DIR,
        METADATA_FILE,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        MIN_IMAGE_DIMENSION,
    )
    from .automated_filter import (
        evaluate_image_quality,
        detect_illustration_or_diagram,
        detect_machinery_or_manufactured,
        detect_living_crops_vs_residue,
        compute_ahash,
        compute_sha256,
    )
    from .preprocessing import load_and_validate_image
    from .dataset_loader import compute_dhash, hamming_distance
except ImportError:
    from config import (
        CATEGORIES,
        DISPLAY_NAMES,
        DATASET_DIR,
        RAW_DIR,
        METADATA_FILE,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        MIN_IMAGE_DIMENSION,
    )
    from automated_filter import (
        evaluate_image_quality,
        detect_illustration_or_diagram,
        detect_machinery_or_manufactured,
        detect_living_crops_vs_residue,
        compute_ahash,
        compute_sha256,
    )
    from preprocessing import load_and_validate_image
    from dataset_loader import compute_dhash, hamming_distance


# Category Biomass Semantic Descriptors (Task 2)
CATEGORY_DESCRIPTORS: Dict[str, Dict[str, Any]] = {
    "paddy_straw": {
        "title": "Paddy Straw / Rice Straw",
        "description": "Dried harvested rice straw, loose stalks, tied sheaves, or threshing piles.",
        "expected_colors": "Golden-yellow, dry tan, light amber",
        "expected_texture": "Linear fibrous stalks, straw windrows, threshed stems",
        "confusion_warnings": "Do not confuse with standing green paddy crops, straw hats, or mushrooms.",
    },
    "rice_husk": {
        "title": "Rice Husk / Chaff",
        "description": "Granular golden-brown outer husk byproduct from rice milling operations.",
        "expected_colors": "Warm amber, tan, light brown",
        "expected_texture": "Granular particulate heaps, coarse chaff flakes, mill storage piles",
        "confusion_warnings": "Do not confuse with clean white edible rice grains or loose straw stalks.",
    },
    "sugarcane_bagasse": {
        "title": "Sugarcane Bagasse",
        "description": "Crushed fibrous residue remaining after extracting juice from sugarcane stalks.",
        "expected_colors": "Pale cream, beige, light tan, bleached dry fiber",
        "expected_texture": "Matted shredded pulp fibers, coarse mounds, boiler fuel heaps",
        "confusion_warnings": "Do not confuse with intact fresh sugarcane or juice extraction machines without residue.",
    },
    "coconut_husk": {
        "title": "Coconut Husk & Coir",
        "description": "Halved or fragmented dry fibrous outer husk and coir pith from ripe coconuts.",
        "expected_colors": "Reddish-brown, dark fibrous tan, coir amber",
        "expected_texture": "Coarse fibrous mesocarp strands, broken woody shells, coir piles",
        "confusion_warnings": "Do not confuse with whole green drinking coconuts or manufactured retail doormats/ropes.",
    },
    "wheat_straw": {
        "title": "Wheat Straw",
        "description": "Post-harvest dry wheat stems, stubble, rectangular/round straw bales, and threshing chaff.",
        "expected_colors": "Golden-yellow, straw blonde, light brown",
        "expected_texture": "Packed straw bales, field windrows, stubble straw piles",
        "confusion_warnings": "Do not confuse with living green wheat crops, bread, or flour.",
    },
    "groundnut_shells": {
        "title": "Groundnut Shells / Pods",
        "description": "Empty, cracked, or separated groundnut/peanut hulls and shell pods.",
        "expected_colors": "Tan, light beige, dry sandy brown",
        "expected_texture": "Brittle hollow pod fragments, reticulated shell surfaces, shell heaps",
        "confusion_warnings": "Do not confuse with uncracked edible peanuts with nuts inside, or peanut butter.",
    },
    "corn_stover": {
        "title": "Corn Stover",
        "description": "Harvested dried maize stalks, empty stripped cobs, husks, and farmyard chopped stover.",
        "expected_colors": "Dry straw-yellow, weathered tan, pale cob-white",
        "expected_texture": "Coarse dried stalk segments, stripped empty cobs, stover windrows",
        "confusion_warnings": "Do not confuse with fresh sweet corn ears ready for eating, or living green maize fields.",
    },
    "areca_leaf": {
        "title": "Areca Leaf Sheaths",
        "description": "Fallen dry natural leaf sheaths shed by Areca catechu (betel nut) palms.",
        "expected_colors": "Beige, light tan, pale brown with natural grain",
        "expected_texture": "Curved fibrous natural sheaths, dried palm frond bases, plantation bundles",
        "confusion_warnings": "Do not confuse with manufactured dinner plates pressed from sheath, or betel nut fruits.",
    },
    "cotton_stalk": {
        "title": "Cotton Stalk Biomass",
        "description": "Dry, woody branched stalks and roots remaining in fields after cotton picking.",
        "expected_colors": "Dark brown, weathered gray, woody tan",
        "expected_texture": "Branched woody stalks, stick piles, chipped gasification feedstock",
        "confusion_warnings": "Do not confuse with white fluffy cotton lint/fiber, finished textiles, or living green cotton.",
    },
    "non_agricultural_waste": {
        "title": "Non-Agricultural / Background / Other",
        "description": "Synthetic discarded materials, plastic bottles, packaging, cardboard, metal scrap, or glass.",
        "expected_colors": "Artificial multicolored plastics, cardboard kraft brown, metallic silver",
        "expected_texture": "Crushed synthetic bottles, boxes, packaging litter, mixed municipal waste",
        "confusion_warnings": "Do not confuse with agricultural biomass (straw, husk, bagasse).",
    },
}


def compute_spectral_biomass_affinity(image: Image.Image, category: str) -> Tuple[float, List[str]]:
    """
    Computes visual biomass affinity score for the target category.
    Evaluates color spectrum (HSV/RGB), brightness, and gradient energy.
    Returns: (score between 0.0 and 1.0, list of explanatory reasons)
    """
    reasons = []
    try:
        rgb_img = image.convert("RGB").resize((160, 160))
        arr = np.array(rgb_img, dtype=np.float32) / 255.0
        r_mean = float(np.mean(arr[:, :, 0]))
        g_mean = float(np.mean(arr[:, :, 1]))
        b_mean = float(np.mean(arr[:, :, 2]))

        gray = 0.2989 * arr[:, :, 0] + 0.5870 * arr[:, :, 1] + 0.1140 * arr[:, :, 2]
        brightness = float(np.mean(gray))

        # Directional gradient energy (fibrous texture indicator)
        dx = np.diff(gray, axis=1)
        dy = np.diff(gray, axis=0)
        grad_energy = float(np.var(dx) + np.var(dy))

        # Color ratios
        yellow_index = (r_mean + g_mean) / (2.0 * b_mean + 1e-4)
        brown_ratio = r_mean / (b_mean + 1e-4)
        # Excess green over red (true green plant vs yellow straw)
        green_excess = g_mean - r_mean

        score = 0.50  # Baseline neutral

        # Category-specific rules
        if category in ["paddy_straw", "wheat_straw"]:
            # Straw should be golden-yellow, dry tan, with high yellow index and directional gradient
            if yellow_index > 1.35 and brown_ratio > 1.3:
                score += 0.30
                reasons.append("Color spectrum strongly matches dry golden-yellow agricultural straw")
            elif yellow_index > 1.15:
                score += 0.15
                reasons.append("Moderate straw yellow-tan spectral characteristics")

            if grad_energy > 0.001:
                score += 0.15
                reasons.append("High directional linear texture typical of straw bundles and stalks")

            if green_excess > 0.05:
                score -= 0.35
                reasons.append("Green dominance suggests living crop rather than dry straw")

        elif category == "rice_husk":
            # Rice husk: warm amber-brown, granular fine texture
            if brown_ratio > 1.25 and 0.25 < brightness < 0.70:
                score += 0.30
                reasons.append("Warm amber-tan coloration consistent with bulk rice husk residue")
            if grad_energy > 0.0015:
                score += 0.15
                reasons.append("Fine granular surface variance typical of husk chaff")

        elif category == "sugarcane_bagasse":
            # Bagasse: pale cream, high brightness, fine shredded fiber
            if brightness > 0.45 and yellow_index > 1.1:
                score += 0.30
                reasons.append("Pale fibrous luminance matching crushed sugarcane bagasse")
            if grad_energy > 0.002:
                score += 0.15
                reasons.append("Shredded fiber texture distribution detected")

        elif category == "coconut_husk":
            # Coconut husk: deep reddish brown, high contrast coir fiber
            if brown_ratio > 1.4 and r_mean > 0.35:
                score += 0.30
                reasons.append("Reddish-brown chromatic profile matching dry coconut husk/coir")
            if grad_energy > 0.0025:
                score += 0.15
                reasons.append("Coarse fibrous strands and broken husk shell texture detected")

        elif category == "groundnut_shells":
            # Groundnut shells: dry tan/beige hollow pods with reticulated surface
            if 1.2 < brown_ratio < 2.0 and 0.30 < brightness < 0.75:
                score += 0.30
                reasons.append("Tan/beige color profile consistent with cracked groundnut hulls")
            if grad_energy > 0.0018:
                score += 0.15
                reasons.append("High-frequency reticulated texture matching peanut shell fragments")

        elif category == "corn_stover":
            # Corn stover: mixed golden stalks, empty cobs, coarse dry leaves
            if yellow_index > 1.2 and 0.30 < brightness < 0.80:
                score += 0.30
                reasons.append("Dry stover chromatic signature matching harvested corn stalks/cobs")
            if grad_energy > 0.002:
                score += 0.15
                reasons.append("Coarse post-harvest stalk and husk texture")

        elif category == "areca_leaf":
            # Areca leaf: natural beige-brown sheath, subtle lengthwise grain
            if 1.15 < brown_ratio < 1.85 and brightness > 0.30:
                score += 0.30
                reasons.append("Natural beige sheath coloration matching fallen Areca palm bases")
            if grad_energy > 0.001:
                score += 0.15
                reasons.append("Fibrous sheath grain structure detected")

        elif category == "cotton_stalk":
            # Cotton stalk: woody dark brown / gray sticks
            if brown_ratio > 1.1 and brightness < 0.60:
                score += 0.30
                reasons.append("Dark woody color profile matching dried post-harvest cotton stalks")
            if grad_energy > 0.002:
                score += 0.15
                reasons.append("Branched woody stick texture pattern detected")

        elif category == "non_agricultural_waste":
            # Synthetic materials, plastics, metals: artificial colors, high variance
            color_std = float(np.std(arr, axis=(0, 1)).mean())
            if color_std > 0.15 or brightness > 0.60:
                score += 0.30
                reasons.append("Artificial color contrast typical of synthetic packaging or municipal trash")
            if yellow_index < 1.1 and brown_ratio < 1.2:
                score += 0.15
                reasons.append("Absence of biological crop biomass amber-yellow tones")

        score = float(np.clip(score, 0.05, 0.95))
        return round(score, 2), reasons

    except Exception as e:
        return 0.50, [f"Spectral analysis error: {e}"]


CATEGORY_RELEVANCE_TERMS: Dict[str, List[str]] = {
    "paddy_straw": ["paddy straw", "rice straw", "rice", "paddy", "straw"],
    "rice_husk": ["rice husk", "rice hull", "rice chaff", "paddy husk", "husk", "chaff"],
    "sugarcane_bagasse": ["bagasse", "sugarcane", "sugar cane"],
    "coconut_husk": ["coconut", "coir", "husk"],
    "wheat_straw": ["wheat straw", "wheat", "stubble", "straw"],
    "groundnut_shells": ["groundnut", "peanut", "shell", "hull"],
    "corn_stover": ["corn", "maize", "stover", "cob", "stalk"],
    "areca_leaf": ["areca", "betel", "sheath", "frond", "palm leaf"],
    "cotton_stalk": ["cotton", "stalk", "gossypium"],
    "non_agricultural_waste": ["plastic", "trash", "garbage", "litter", "scrap", "cardboard", "bottle", "metal", "glass", "waste"],
}

SIMILAR_BIOMASS_CONFUSION_PAIRS: Dict[str, List[str]] = {
    "paddy_straw": ["wheat_straw", "corn_stover"],
    "wheat_straw": ["paddy_straw", "corn_stover"],
    "sugarcane_bagasse": ["corn_stover", "paddy_straw"],
    "rice_husk": ["groundnut_shells", "wheat_straw"],
    "groundnut_shells": ["rice_husk", "coconut_husk"],
    "corn_stover": ["sugarcane_bagasse", "paddy_straw", "cotton_stalk"],
    "cotton_stalk": ["corn_stover", "areca_leaf"],
    "areca_leaf": ["coconut_husk", "corn_stover"],
    "coconut_husk": ["areca_leaf", "groundnut_shells"],
}


def assess_category_relevance_and_ambiguity(
    metadata: Dict[str, Any],
    target_category: str,
) -> Tuple[bool, bool, List[str]]:
    """
    Evaluates category relevance strictly from source provenance metadata without relying solely on
    colour/texture heuristics, flagging ambiguous or cross-category conflicts as NEEDS_REVIEW.
    Returns: (has_corroboration, is_ambiguous, reasons)
    """
    title_notes = (
        f"{metadata.get('source_title', '')} "
        f"{metadata.get('notes', '')}"
    ).lower()
    reasons: List[str] = []

    expected_terms = CATEGORY_RELEVANCE_TERMS.get(target_category, [])
    matched_terms = [t for t in expected_terms if t in title_notes]
    has_corroboration = len(matched_terms) > 0

    # Check if text references another specific agricultural material (including mixed/ambiguous descriptions)
    other_conflicts = []
    same_crop_material_anchors = {
        "paddy_straw": {"rice husk", "rice hull", "rice chaff", "paddy husk", "chaff"},
        "rice_husk": {"paddy straw", "rice straw"},
    }
    for other_cat, other_terms in CATEGORY_RELEVANCE_TERMS.items():
        if other_cat == target_category or other_cat == "non_agricultural_waste":
            continue
        # Only look at specific material anchors (ignore generic 'straw'/'husk'/'stalk'/'shell'/'hull')
        specific_anchors = [t for t in other_terms if t not in {"straw", "husk", "stalk", "shell", "hull"}]
        if {target_category, other_cat} == {"paddy_straw", "rice_husk"}:
            specific_anchors = [a for a in specific_anchors if a not in {"rice", "paddy"}]
        if target_category in same_crop_material_anchors and other_cat in {"paddy_straw", "rice_husk"}:
            specific_anchors = list(same_crop_material_anchors[target_category])
        if any(anchor in title_notes for anchor in specific_anchors):
            other_conflicts.append(other_cat)

    is_ambiguous = False
    if other_conflicts:
        is_ambiguous = True
        reasons.append(
            f"Metadata references another agricultural material ({', '.join(other_conflicts)}); manual verification required."
        )
    elif not has_corroboration:
        is_ambiguous = True
        similar = SIMILAR_BIOMASS_CONFUSION_PAIRS.get(target_category, [])
        reasons.append(
            f"Visual heuristics alone cannot reliably distinguish [{target_category}] from similar residues "
            f"({', '.join(similar) or 'other biomass'}); requires human review."
        )
    else:
        reasons.append(f"Provenance text corroborates [{target_category}] ({', '.join(matched_terms[:3])}).")

    # Whole intact edible food vs empty discarded shell check for groundnut_shells
    if target_category == "groundnut_shells":
        if any(w in title_notes for w in ["peanut kernel", "whole peanut", "roasted peanut", "salted peanut"]):
            is_ambiguous = True
            reasons.append("Title/notes may depict whole edible peanuts rather than empty discarded shells; requires review.")

    return has_corroboration, is_ambiguous, reasons


def verify_image_candidate(
    image_path: Path,
    target_category: str,
    metadata: Dict[str, Any],
    registered_hashes: Optional[Dict[str, str]] = None,
    registered_sha256: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Executes the complete multi-stage automated verification pipeline on a candidate image.
    Emits a 3-level decision:
      - HIGH_CONFIDENCE -> SHORTLISTED_FOR_APPROVAL (requires provenance corroboration + visual affinity + open licence)
      - MEDIUM_CONFIDENCE -> NEEDS_HUMAN_REVIEW (ambiguous classes, uncorroborated heuristics, or unverified licence)
      - LOW_CONFIDENCE -> AUTO_REJECTED (corrupt, blurry, exact/near-duplicate, illustration, screenshot, living crop)
    """
    decision_log = {
        "filename": metadata.get("filename", image_path.name),
        "category": target_category,
        "confidence_level": "LOW",
        "decision": "AUTO_REJECTED",
        "affinity_score": 0.0,
        "reasons": [],
        "flags": [],
        "duplicate_warning": "",
        "quality_metrics": {},
    }

    # 1. Quality & Decodability Filter
    quality = evaluate_image_quality(image_path)
    decision_log["quality_metrics"] = {
        "width": quality["width"],
        "height": quality["height"],
        "blur_score": quality["blur_score"],
        "aspect_ratio": quality["aspect_ratio"],
    }

    if quality["is_corrupt"] or not quality["is_valid"]:
        decision_log["confidence_level"] = "LOW"
        decision_log["decision"] = "AUTO_REJECTED"
        decision_log["reasons"].extend(quality["quality_reasons"])
        decision_log["flags"].append("CORRUPT_OR_UNDERSIZED")
        return decision_log

    # 2a. Exact SHA-256 Duplicate Check (within and across categories)
    try:
        file_sha = metadata.get("sha256") or compute_sha256(image_path)
    except Exception:
        file_sha = ""
    if file_sha and registered_sha256:
        for ex_f, ex_sha in registered_sha256.items():
            if ex_f != metadata.get("filename") and ex_sha and ex_sha == file_sha:
                decision_log["confidence_level"] = "LOW"
                decision_log["decision"] = "AUTO_REJECTED"
                msg = f"Exact SHA-256 duplicate of existing image [{ex_f}]"
                decision_log["reasons"].append(msg)
                decision_log["duplicate_warning"] = msg
                decision_log["flags"].append("EXACT_DUPLICATE")
                return decision_log

    # Open decoded image for subsequent checks
    with Image.open(image_path) as img:
        rgb_img = img.convert("RGB")

        # 2b. Perceptual Near-Duplicate Check (across all categories)
        img_dhash = compute_dhash(rgb_img)
        if registered_hashes:
            for ex_f, ex_h in registered_hashes.items():
                if ex_f != metadata.get("filename") and hamming_distance(img_dhash, ex_h) <= 4:
                    decision_log["confidence_level"] = "LOW"
                    decision_log["decision"] = "AUTO_REJECTED"
                    msg = f"Perceptual near-duplicate of existing image [{ex_f}] (dHash distance <= 4)"
                    decision_log["reasons"].append(msg)
                    decision_log["duplicate_warning"] = msg
                    decision_log["flags"].append("DUPLICATE")
                    return decision_log
                elif ex_f != metadata.get("filename") and hamming_distance(img_dhash, ex_h) <= 7:
                    decision_log["duplicate_warning"] = f"Similar visual structure to [{ex_f}] (dHash distance <= 7)"

        # 3. Illustration / Drawing / Diagram / Screenshot Check
        is_illus, illus_score, illus_reason = detect_illustration_or_diagram(rgb_img, metadata)
        if is_illus:
            decision_log["confidence_level"] = "LOW"
            decision_log["decision"] = "AUTO_REJECTED"
            decision_log["reasons"].append(illus_reason)
            decision_log["flags"].append("ILLUSTRATION_OR_DIAGRAM")
            return decision_log

        # 4. Machinery / Manufactured Products / Prepared Food Check
        is_mach, mach_score, mach_reason = detect_machinery_or_manufactured(rgb_img, target_category, metadata)
        if is_mach:
            decision_log["confidence_level"] = "LOW"
            decision_log["decision"] = "AUTO_REJECTED"
            decision_log["reasons"].append(mach_reason)
            decision_log["flags"].append("MACHINERY_OR_MANUFACTURED")
            return decision_log

        # 5. Living Green Crops vs Post-Harvest Residue Check
        is_living, living_score, living_reason = detect_living_crops_vs_residue(rgb_img, target_category, metadata)
        if is_living:
            decision_log["confidence_level"] = "LOW"
            decision_log["decision"] = "AUTO_REJECTED"
            decision_log["reasons"].append(living_reason)
            decision_log["flags"].append("LIVING_GREEN_CROP")
            return decision_log

        # 6. Category Affinity & Strict Ambiguity Check (Heuristics alone NEVER prove category!)
        affinity_score, affinity_reasons = compute_spectral_biomass_affinity(rgb_img, target_category)
        has_corroboration, is_ambiguous, relevance_reasons = assess_category_relevance_and_ambiguity(metadata, target_category)
        decision_log["affinity_score"] = affinity_score
        decision_log["reasons"].extend(relevance_reasons)
        decision_log["reasons"].extend(affinity_reasons)

        # 7. Licence Provenance Gate
        license_status = metadata.get("license_status", "UNVERIFIED_LICENSE")
        is_open_license = license_status == "VERIFIED_OPEN_LICENSE"

        # ── 3-LEVEL DECISION MAPPING ──
        # HIGH CONFIDENCE (Shortlist for Approval):
        # Must pass quality + blur >= 80 + VERIFIED_OPEN_LICENSE + affinity >= 0.70
        # AND explicit provenance corroboration with NO cross-category ambiguity.
        if (
            affinity_score >= 0.70
            and is_open_license
            and quality["blur_score"] >= 80.0
            and has_corroboration
            and not is_ambiguous
        ):
            decision_log["confidence_level"] = "HIGH"
            decision_log["decision"] = "SHORTLISTED_FOR_APPROVAL"
            decision_log["reasons"].insert(0, "Passed quality checks, verified open licence, visual profile, and category provenance corroboration")

        # MEDIUM CONFIDENCE (Send to Human Review):
        # Ambiguous material distinction, corroborated provenance with varying color/lighting, or unverified licence
        elif affinity_score >= 0.50 or not is_open_license or is_ambiguous or has_corroboration:
            decision_log["confidence_level"] = "MEDIUM"
            decision_log["decision"] = "NEEDS_HUMAN_REVIEW"
            if not is_open_license:
                decision_log["flags"].append("UNVERIFIED_LICENSE")
                decision_log["reasons"].insert(0, f"Licence status is '{license_status}'; requires human licence verification before approval")
            elif is_ambiguous:
                decision_log["flags"].append("AMBIGUOUS_CATEGORY")
                decision_log["reasons"].insert(0, "Ambiguous or heuristic-only category match; classified NEEDS_REVIEW for human confirmation")
            elif affinity_score < 0.50 and has_corroboration:
                decision_log["flags"].append("LOW_HEURISTIC_AFFINITY_CORROBORATED")
                decision_log["reasons"].insert(0, f"Metadata corroborates [{target_category}], though visual color/texture profile ({affinity_score:.2f}) requires human review")
            else:
                decision_log["reasons"].insert(0, f"Moderate category affinity ({affinity_score:.2f}); sent to reviewer for visual confirmation")

        # LOW CONFIDENCE (Auto-Rejected): uncorroborated AND low visual affinity
        else:
            decision_log["confidence_level"] = "LOW"
            decision_log["decision"] = "AUTO_REJECTED"
            decision_log["flags"].append("LOW_CATEGORY_AFFINITY")
            decision_log["reasons"].insert(0, f"Uncorroborated biomass texture/color affinity ({affinity_score:.2f}) below threshold for [{target_category}]")

    return decision_log


# Global evaluation cache
_EVAL_CACHE: Dict[str, Any] = {"mtime": 0.0, "data": None}


def evaluate_entire_dataset(force: bool = False) -> Dict[str, Any]:
    """
    Evaluates all registered images in image_metadata.csv.
    Emits categorized results without modifying existing human review decisions.
    Caches evaluation by metadata modification timestamp for instant responsiveness.
    """
    global _EVAL_CACHE
    metadata_path = METADATA_FILE
    if not metadata_path.exists():
        return {"error": "Metadata file not found"}

    current_mtime = metadata_path.stat().st_mtime
    if not force and _EVAL_CACHE["data"] is not None and _EVAL_CACHE["mtime"] == current_mtime:
        return _EVAL_CACHE["data"]

    import csv
    with open(metadata_path, "r", encoding="utf-8") as f:
        records = list(csv.DictReader(f))

    # Pre-collect hashes (prefer cached CSV values, fallback to computing from disk)
    precomputed_dhash: Dict[str, str] = {}
    precomputed_sha256: Dict[str, str] = {}
    record_cat_map: Dict[str, str] = {}
    for r in records:
        fn = r.get("filename", "")
        if not fn:
            continue
        record_cat_map[fn] = r.get("category", "")
        img_p = DATASET_DIR / r.get("rel_path", "")
        if r.get("dhash") and len(r["dhash"]) == 16:
            precomputed_dhash[fn] = r["dhash"]
        elif img_p.exists():
            try:
                with Image.open(img_p) as im:
                    precomputed_dhash[fn] = compute_dhash(im.convert("RGB"))
            except Exception:
                pass

        if r.get("sha256"):
            precomputed_sha256[fn] = r["sha256"]
        elif img_p.exists():
            try:
                precomputed_sha256[fn] = compute_sha256(img_p)
            except Exception:
                pass

    summary = {
        "total_evaluated": len(records),
        "high_confidence_shortlist": [],
        "medium_confidence_review": [],
        "low_confidence_rejected": [],
        "cross_category_duplicates": [],
        "category_breakdown": {
            cat: {"high": 0, "medium": 0, "low": 0, "total": 0}
            for cat in CATEGORIES
        },
        "flags_breakdown": {},
        "results": {},
    }

    # Evaluate VERIFIED first so historical human-verified anchors stay canonical
    status_priority = {"VERIFIED": 0, "NEEDS_REVIEW": 1, "REJECTED": 2}
    ordered_records = sorted(
        records,
        key=lambda rec: status_priority.get(rec.get("verification_status", "NEEDS_REVIEW"), 1),
    )

    seen_hashes: Dict[str, str] = {}
    seen_sha256: Dict[str, str] = {}

    for r in ordered_records:
        cat = r.get("category", "")
        fn = r.get("filename", "")
        img_p = DATASET_DIR / r.get("rel_path", "")
        res = verify_image_candidate(
            img_p,
            cat,
            r,
            registered_hashes=seen_hashes,
            registered_sha256=seen_sha256,
        )
        summary["results"][fn] = res

        # Detect cross-category duplicates explicitly for reporting
        if fn in precomputed_sha256:
            cur_sha = precomputed_sha256[fn]
            for other_fn, other_sha in seen_sha256.items():
                if other_fn != fn and other_sha == cur_sha and record_cat_map.get(other_fn) != cat:
                    summary["cross_category_duplicates"].append({
                        "file_a": other_fn,
                        "cat_a": record_cat_map.get(other_fn, ""),
                        "file_b": fn,
                        "cat_b": cat,
                        "type": "exact_sha256",
                    })
                    break
        if fn in precomputed_dhash:
            cur_dh = precomputed_dhash[fn]
            for other_fn, other_dh in seen_hashes.items():
                if (
                    other_fn != fn
                    and record_cat_map.get(other_fn) != cat
                    and hamming_distance(cur_dh, other_dh) <= 4
                ):
                    summary["cross_category_duplicates"].append({
                        "file_a": other_fn,
                        "cat_a": record_cat_map.get(other_fn, ""),
                        "file_b": fn,
                        "cat_b": cat,
                        "type": "perceptual_dhash",
                    })
                    break

        if fn in precomputed_dhash:
            seen_hashes[fn] = precomputed_dhash[fn]
        if fn in precomputed_sha256:
            seen_sha256[fn] = precomputed_sha256[fn]

        if cat not in summary["category_breakdown"]:
            summary["category_breakdown"][cat] = {"high": 0, "medium": 0, "low": 0, "total": 0}

        conf = res["confidence_level"]
        if conf == "HIGH":
            summary["high_confidence_shortlist"].append(fn)
            summary["category_breakdown"][cat]["high"] += 1
        elif conf == "MEDIUM":
            summary["medium_confidence_review"].append(fn)
            summary["category_breakdown"][cat]["medium"] += 1
        else:
            summary["low_confidence_rejected"].append(fn)
            summary["category_breakdown"][cat]["low"] += 1

        summary["category_breakdown"][cat]["total"] += 1

        for fl in res["flags"]:
            summary["flags_breakdown"][fl] = summary["flags_breakdown"].get(fl, 0) + 1

    _EVAL_CACHE["mtime"] = current_mtime
    _EVAL_CACHE["data"] = summary
    return summary


def resolve_record_author(record: Dict[str, Any]) -> str:
    """Resolves author metadata cleanly from explicit author column or historical notes."""
    explicit_author = (record.get("author") or "").strip()
    if explicit_author:
        return explicit_author
    notes = record.get("notes", "")
    if "Author:" in notes:
        parsed = notes.split("Author:")[1].split("|")[0].strip()
        if parsed:
            return parsed
    return "Contributor"


def get_eligible_high_review_candidates(
    records: Optional[List[Dict[str, Any]]] = None,
    eval_summary: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Returns ONLY eligible HIGH-confidence candidates currently awaiting human review:
    - verification_status == 'NEEDS_REVIEW' (never modifies VERIFIED or REJECTED)
    - automated confidence_level == 'HIGH'
    - license_status == 'VERIFIED_OPEN_LICENSE'
    - physical image exists and passes load_and_validate_image decoding
    """
    import csv
    if records is None:
        if not METADATA_FILE.exists():
            records = []
        else:
            with open(METADATA_FILE, "r", encoding="utf-8") as f:
                records = list(csv.DictReader(f))

    if eval_summary is None:
        eval_summary = evaluate_entire_dataset(force=True)

    eval_results = eval_summary.get("results", {})
    by_category: Dict[str, List[Dict[str, Any]]] = {cat: [] for cat in CATEGORIES}
    eligible_candidates: List[Dict[str, Any]] = []

    total_high_all = 0
    already_verified_high = 0
    already_rejected_high = 0
    ineligible_reasons: List[Dict[str, str]] = []

    for r in sorted(records, key=lambda x: (x.get("category", ""), x.get("filename", ""))):
        fn = r.get("filename", "")
        if not fn:
            continue
        auto_res = eval_results.get(fn, {})
        if auto_res.get("confidence_level") != "HIGH":
            continue

        total_high_all += 1
        st = r.get("verification_status", "NEEDS_REVIEW")
        if st == "VERIFIED":
            already_verified_high += 1
            continue
        if st == "REJECTED":
            already_rejected_high += 1
            continue
        if st != "NEEDS_REVIEW":
            ineligible_reasons.append({"filename": fn, "reason": f"Unexpected status {st}"})
            continue

        if r.get("license_status") != "VERIFIED_OPEN_LICENSE":
            ineligible_reasons.append({
                "filename": fn,
                "reason": f"Unverified licence status: {r.get('license_status')}",
            })
            continue

        rel_path = r.get("rel_path") or f"raw/{r.get('category', '')}/{fn}"
        img_path = DATASET_DIR / rel_path
        img_obj, img_err = load_and_validate_image(img_path)
        if img_err or img_obj is None:
            ineligible_reasons.append({
                "filename": fn,
                "reason": f"Invalid or missing image file: {img_err or 'missing'}",
            })
            continue

        enriched = dict(r)
        enriched["resolved_author"] = resolve_record_author(r)
        enriched["affinity_score"] = auto_res.get("affinity_score", 0.0)
        enriched["automated_reasons"] = list(auto_res.get("reasons", []))
        enriched["duplicate_warning"] = auto_res.get("duplicate_warning", "")
        enriched["confidence_level"] = "HIGH"
        enriched["rel_path"] = rel_path.replace("\\", "/")

        cat = r.get("category", "")
        if cat not in by_category:
            by_category[cat] = []
        by_category[cat].append(enriched)
        eligible_candidates.append(enriched)

    return {
        "candidates": eligible_candidates,
        "by_category": by_category,
        "counts_by_category": {cat: len(by_category[cat]) for cat in CATEGORIES},
        "eligible_count": len(eligible_candidates),
        "total_high_all": total_high_all,
        "already_verified_high": already_verified_high,
        "already_rejected_high": already_rejected_high,
        "ineligible_high_needs_review": ineligible_reasons,
    }


if __name__ == "__main__":
    print("🌾 Running AgriCycle Automated Category Verification Pipeline...")
    res = evaluate_entire_dataset()
    print(f"\nAudit Evaluation Complete across {res['total_evaluated']} registered images:")
    print(f"  • HIGH CONFIDENCE (Shortlisted for approval) : {len(res['high_confidence_shortlist'])}")
    print(f"  • MEDIUM CONFIDENCE (Needs human review)     : {len(res['medium_confidence_review'])}")
    print(f"  • LOW CONFIDENCE (Auto-rejected)             : {len(res['low_confidence_rejected'])}")
    print("\nFlags Summary:", res["flags_breakdown"])
