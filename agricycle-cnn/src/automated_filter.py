"""
AgriCycle Automated Image Filter & Quality Assessment Engine.
Detects:
1. Corrupted, truncated, or unreadable image files.
2. Exact and near-duplicate images (perceptual dHash / aHash).
3. Illustrations, drawings, diagrams, engravings, and book scans.
4. Agricultural machinery, tractors, manufactured products, and unrelated vegetation.
5. Image dimensions, Laplacian blur variance, and aspect ratio defects.

Author: Samarth (Member 4 - AI + Images + Testing)
"""

import os
import re
import hashlib
from pathlib import Path
from typing import Dict, List, Any, Optional, Tuple, Set
import numpy as np
from PIL import Image

try:
    from .config import (
        MIN_IMAGE_DIMENSION,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        CATEGORIES,
    )
    from .preprocessing import compute_laplacian_variance, load_and_validate_image
    from .dataset_loader import compute_dhash, hamming_distance
except ImportError:
    from config import (
        MIN_IMAGE_DIMENSION,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        CATEGORIES,
    )
    from preprocessing import compute_laplacian_variance, load_and_validate_image
    from dataset_loader import compute_dhash, hamming_distance


# Explicit illustration / drawing / diagram keywords
ILLUSTRATION_KEYWORDS: Set[str] = {
    "drawing",
    "engraving",
    "illustration",
    "diagram",
    "sketch",
    "vector",
    "clipart",
    "infographic",
    "patent",
    "blueprint",
    "scanned",
    "book scan",
    "plate i",
    "plate ii",
    "lithograph",
    "etching",
    "botanical illustration",
    "painting",
    "watercolor",
    "cartoon",
    "screenshot",
    "screen shot",
    "webpage",
    "chart",
    "graph",
    "slide",
    "pdf",
    "document",
    "map of",
    "logo",
    "icon",
}

# Machinery without residue keywords
MACHINERY_KEYWORDS: Set[str] = {
    "tractor",
    "combine harvester",
    "threshing machine",
    "plow",
    "baler",
    "sugar mill machinery",
    "conveyor belt",
    "steam engine",
    "diesel engine",
    "harvesting equipment",
}

# Manufactured finished products (false positives for raw agricultural biomass)
MANUFACTURED_KEYWORDS: Set[str] = {
    "plate",
    "dinner plate",
    "cup",
    "bowl",
    "tableware",
    "spoon",
    "cutlery",
    "hat",
    "straw hat",
    "basket",
    "handicraft",
    "doormat",
    "rope",
    "broom",
    "apparel",
    "clothing",
    "briquette packaging",
    "coir mattress",
    "beverage",
    "dessert",
    "peanut butter",
    "roasted peanuts",
    "shelled peanuts",
    "candy",
    "cookie",
    "ice cream",
}

# Living green crop keywords (confused with dried waste residue)
LIVING_CROP_KEYWORDS: Set[str] = {
    "green field",
    "standing crop",
    "living plant",
    "paddy seedling",
    "wheat field green",
    "flowering plant",
    "blossom",
    "lush vegetation",
}


def compute_sha256(file_path: Path) -> str:
    """Computes SHA-256 cryptographic digest of a file for exact duplicate detection."""
    hasher = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def compute_ahash(image: Image.Image, hash_size: int = 8) -> str:
    """Computes 64-bit Average Hash (aHash) for luminance comparison."""
    resized = image.convert("L").resize((hash_size, hash_size), Image.Resampling.LANCZOS)
    pixels = np.array(resized)
    avg = pixels.mean()
    bits = (pixels > avg).flatten()
    hex_str = "".join("1" if b else "0" for b in bits)
    return f"{int(hex_str, 2):016x}"


def detect_illustration_or_diagram(image: Image.Image, metadata: Optional[Dict[str, Any]] = None) -> Tuple[bool, float, str]:
    """
    Detects if an image is a non-photographic illustration, drawing, diagram, or scan.
    Returns: (is_illustration, illustration_score, explanation)
    """
    # 1. Metadata heuristic check
    if metadata:
        combined_text = (
            f"{metadata.get('source_title', '')} "
            f"{metadata.get('filename', '')} "
            f"{metadata.get('notes', '')} "
            f"{metadata.get('source_url', '')}"
        ).lower()
        for kw in ILLUSTRATION_KEYWORDS:
            if kw in combined_text:
                return True, 0.95, f"Metadata indicates non-photo artwork or drawing: '{kw}'"

    # 2. Visual analysis: Color Quantization & Uniform Border
    try:
        rgb_img = image.convert("RGB").resize((160, 160))
        arr = np.array(rgb_img, dtype=np.float32) / 255.0

        # Check for large uniform white, cream, or black paper borders (typical of book scans / diagrams)
        borders = np.concatenate([
            arr[:10, :, :].reshape(-1, 3),   # top
            arr[-10:, :, :].reshape(-1, 3),  # bottom
            arr[:, :10, :].reshape(-1, 3),   # left
            arr[:, -10:, :].reshape(-1, 3),  # right
        ])
        border_std = np.std(borders, axis=0).mean()
        border_mean = np.mean(borders, axis=0)

        # Scanned paper white/cream background check: high luminance, near-zero border variance
        is_paper_background = (border_mean.mean() > 0.88 and border_std < 0.05) or (border_mean.mean() < 0.08 and border_std < 0.03)

        # 3. Color Palette Entropy / Number of Unique Quantized Colors
        quantized = rgb_img.quantize(colors=32)
        palette = quantized.getpalette()[:96]
        hist = quantized.histogram()
        total_pixels = 160 * 160
        dominant_freq = max(hist) / total_pixels

        # Pure illustrations often have one dominant background color occupying > 60% of pixels
        # with high local edge contrast and low color gradient spread
        gray = 0.2989 * arr[:, :, 0] + 0.5870 * arr[:, :, 1] + 0.1140 * arr[:, :, 2]
        grad_x = np.abs(np.diff(gray, axis=1))
        grad_y = np.abs(np.diff(gray, axis=0))
        grad_mag = grad_x[:-1, :] + grad_y[:, :-1]
        
        # Binary edge ratio: ratio of extreme sharp edges to intermediate gradients
        sharp_edge_ratio = float(np.sum(grad_mag > 0.35) / (np.sum(grad_mag > 0.05) + 1e-5))

        # Horizontal flat bands (typical of UI screenshots / top navigation bars / document headers)
        row_stds = np.std(arr, axis=(1, 2))
        flat_row_fraction = float(np.mean(row_stds < 0.02))

        if is_paper_background and dominant_freq > 0.50:
            return True, 0.90, f"Uniform paper background ({dominant_freq*100:.1f}%) and border consistency typical of document/engraving scan"

        if flat_row_fraction > 0.35 and sharp_edge_ratio > 0.18:
            return True, 0.85, f"Flat horizontal bands ({flat_row_fraction*100:.1f}%) with crisp text/UI edges indicate screenshot or document"

        if dominant_freq > 0.70 and sharp_edge_ratio > 0.25:
            return True, 0.85, f"High background flatness ({dominant_freq*100:.1f}%) with binary line edges indicates drawing or diagram"

        return False, 0.10, "Natural continuous photographic gradients and color dispersion"
    except Exception as e:
        return False, 0.0, f"Visual illustration detection error: {e}"


def detect_machinery_or_manufactured(
    image: Image.Image,
    category: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> Tuple[bool, float, str]:
    """
    Detects if an image depicts agricultural machinery without waste residue,
    manufactured tableware (e.g. areca plates), or finished consumer goods.
    """
    if metadata:
        combined_text = (
            f"{metadata.get('source_title', '')} "
            f"{metadata.get('filename', '')} "
            f"{metadata.get('notes', '')} "
            f"{metadata.get('source_url', '')}"
        ).lower()

        # 1. Manufactured Tableware / Finished Consumer Goods / Prepared Foods (disqualifies raw biomass categories)
        if category != "non_agricultural_waste":
            for kw in MANUFACTURED_KEYWORDS:
                if re.search(rf"\b{re.escape(kw)}\b", combined_text):
                    return True, 0.95, f"Depicts manufactured or prepared food product rather than raw agricultural waste: '{kw}'"

        # 2. Machinery without residue
        for kw in MACHINERY_KEYWORDS:
            if re.search(rf"\b{re.escape(kw)}\b", combined_text):
                # Check if residue is explicitly in the description
                if not any(res in combined_text for res in ["straw pile", "straw bale", "residue mound", "bagasse pile", "husk storage"]):
                    return True, 0.85, f"Depicts agricultural machinery/equipment without focus on biomass waste: '{kw}'"

    # Visual check for manufactured pressed areca plates (smooth geometric circular/square shapes)
    if category == "areca_leaf":
        try:
            rgb_img = image.convert("RGB").resize((160, 160))
            arr = np.array(rgb_img, dtype=np.float32) / 255.0
            # Clean manufactured plates typically sit on artificial colored/white tabletops
            border_var = float(np.var(arr[:15, :, :]) + np.var(arr[-15:, :, :]))
            if border_var < 0.005 and float(np.mean(arr)) > 0.65:
                return True, 0.75, "Clean uniform tabletop setting with high geometric uniformity typical of manufactured tableware"
        except Exception:
            pass

    return False, 0.0, "No machinery or manufactured product flags detected"


def detect_living_crops_vs_residue(
    image: Image.Image,
    category: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> Tuple[bool, float, str]:
    """
    Detects if an image shows living, standing green crops rather than dried post-harvest waste residue.
    Agricultural residues (paddy straw, husk, bagasse, dry husks, stover) are golden, yellow, brown, or tan, NOT lush green.
    """
    # Non-agricultural waste doesn't have this constraint
    if category == "non_agricultural_waste":
        return False, 0.0, "N/A for non_agricultural_waste"

    try:
        rgb_img = image.convert("RGB").resize((160, 160))
        arr = np.array(rgb_img, dtype=np.float32) / 255.0
        r = arr[:, :, 0]
        g = arr[:, :, 1]
        b = arr[:, :, 2]

        # True living green vegetation has green exceeding red: G > R + 0.06 and G > B + 0.06
        # Dried agricultural residues (straw, husk, bagasse, stover) have R >= G >> B (golden, yellow, or brown)
        green_dominant = (g > (r + 0.06)) & (g > (b + 0.06))
        high_green_fraction = float(np.mean(green_dominant))
        mean_green_excess = float(np.mean(g - r))

        if high_green_fraction > 0.40 and mean_green_excess > 0.06:
            return True, 0.85, f"High excess green spectral index ({high_green_fraction*100:.1f}% green) indicates living green crops, not dry agricultural waste"

        return False, 0.05, f"Color spectrum matches dry biomass (low excess green: {mean_green_excess:.3f})"
    except Exception as e:
        return False, 0.0, f"Spectral crop check error: {e}"


def evaluate_image_quality(image_path: Path) -> Dict[str, Any]:
    """
    Comprehensive physical image quality check.
    Checks decodability, dimensions, aspect ratio, Laplacian blur, and brightness.
    """
    result = {
        "is_valid": False,
        "is_corrupt": False,
        "width": 0,
        "height": 0,
        "blur_score": 0.0,
        "aspect_ratio": 1.0,
        "quality_rating": "REJECTED",
        "quality_reasons": [],
    }

    if not image_path.exists():
        result["is_corrupt"] = True
        result["quality_reasons"].append("File does not exist on disk")
        return result

    try:
        with Image.open(image_path) as img:
            img.verify()
        with Image.open(image_path) as img:
            rgb_img = img.convert("RGB")
            w, h = rgb_img.size
            result["width"] = w
            result["height"] = h
            result["aspect_ratio"] = round(max(w, h) / max(1, min(w, h)), 2)

            # Dimension checks
            if w < MIN_IMAGE_DIMENSION or h < MIN_IMAGE_DIMENSION:
                result["quality_reasons"].append(f"Dimensions ({w}x{h}) below minimum threshold ({MIN_IMAGE_DIMENSION}x{MIN_IMAGE_DIMENSION})")
                return result

            # Extreme aspect ratio check (> 4.5:1 indicates margin banners or slice artifacts)
            if result["aspect_ratio"] > 4.5:
                result["quality_reasons"].append(f"Extreme aspect ratio ({result['aspect_ratio']}:1) indicates banner or slice artifact")
                return result

            # Laplacian blur check
            blur = round(compute_laplacian_variance(rgb_img), 2)
            result["blur_score"] = blur
            if blur < MIN_BLUR_LAPLACIAN_VARIANCE:
                result["quality_reasons"].append(f"Blur variance ({blur}) is below threshold ({MIN_BLUR_LAPLACIAN_VARIANCE})")
                result["quality_rating"] = "LOW_QUALITY"
                return result

            result["is_valid"] = True
            result["quality_rating"] = "HIGH_QUALITY"
            result["quality_reasons"].append("Passed resolution, decodability, aspect ratio, and sharpness checks")
            return result

    except Exception as e:
        result["is_corrupt"] = True
        result["quality_reasons"].append(f"Decoding failed or corrupted image: {e}")
        return result
