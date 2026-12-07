"""
AgriCycle CNN Image Preprocessing Pipeline.
Provides robust image loading, validation, MobileNetV2 normalization, and domain augmentations.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import io
import sys
from pathlib import Path
from typing import Tuple, Union, Optional
import numpy as np
from PIL import Image, ImageOps

# Ensure directory is on path for both direct execution and package imports
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        IMAGE_WIDTH,
        IMAGE_HEIGHT,
        IMAGE_SIZE,
        INPUT_SHAPE,
        ALLOWED_EXTENSIONS,
        MIN_BLUR_LAPLACIAN_VARIANCE,
    )
except ImportError:
    from config import (
        IMAGE_WIDTH,
        IMAGE_HEIGHT,
        IMAGE_SIZE,
        INPUT_SHAPE,
        ALLOWED_EXTENSIONS,
        MIN_BLUR_LAPLACIAN_VARIANCE,
    )


def is_valid_extension(filepath: Union[str, Path]) -> bool:
    """Checks whether the file has an approved image extension."""
    suffix = Path(filepath).suffix.lower()
    return suffix in ALLOWED_EXTENSIONS


def load_and_validate_image(
    source: Union[str, Path, bytes, io.BytesIO]
) -> Tuple[Optional[Image.Image], Optional[str]]:
    """
    Safely opens and validates an image from disk path or raw bytes.
    Ensures the image is decodable, non-empty, and converts to RGB color space.

    Returns:
        (PIL.Image.Image, None) if successful
        (None, error_message_str) if validation fails
    """
    try:
        if isinstance(source, (str, Path)):
            path = Path(source)
            if not path.is_file():
                return None, f"File does not exist: {path}"
            if not is_valid_extension(path):
                return None, f"Unsupported file extension '{path.suffix}'. Allowed: {ALLOWED_EXTENSIONS}"
            if path.stat().st_size == 0:
                return None, f"Image file is empty (0 bytes): {path}"

            with open(path, "rb") as f:
                raw_bytes = f.read()
        elif isinstance(source, bytes):
            raw_bytes = source
        elif isinstance(source, io.BytesIO):
            raw_bytes = source.getvalue()
        else:
            return None, f"Unsupported image source type: {type(source)}"

        if len(raw_bytes) == 0:
            return None, "Raw image byte stream is empty."

        # Verify integrity
        img_stream = io.BytesIO(raw_bytes)
        img = Image.open(img_stream)
        img.verify()

        # Reopen for actual processing (verify closes stream in PIL)
        img = Image.open(io.BytesIO(raw_bytes))

        # Correct EXIF rotation orientation if present
        img = ImageOps.exif_transpose(img)

        # Convert to strict RGB (stripping alpha / CMYK / grayscale)
        if img.mode != "RGB":
            img = img.convert("RGB")

        # Basic resolution guard
        w, h = img.size
        if w < 50 or h < 50:
            return None, f"Image resolution too small ({w}x{h}). Minimum required: 50x50."

        return img, None

    except Exception as e:
        return None, f"Image decoding failed: {str(e)}"


def compute_laplacian_variance(img: Image.Image) -> float:
    """
    Computes spatial gradient variance on grayscale image.
    Low variance (< 50) indicates motion blur, out-of-focus capture, or featureless surfaces.
    """
    gray = img.convert("L").resize((128, 128))
    arr = np.asarray(gray, dtype=np.float32)

    # Vectorized 3x3 Laplacian discrete kernel convolution:
    # kernel = [[0, 1, 0], [1, -4, 1], [0, 1, 0]]
    padded = np.pad(arr, 1, mode="edge")
    laplacian = (
        padded[:-2, 1:-1]
        + padded[2:, 1:-1]
        + padded[1:-1, :-2]
        + padded[1:-1, 2:]
        - 4.0 * padded[1:-1, 1:-1]
    )

    return float(np.var(laplacian))


def preprocess_for_mobilenetv2(img: Image.Image) -> np.ndarray:
    """
    Prepares a PIL Image for MobileNetV2 inference:
    1. High-quality Lanczos bicubic resize to (224, 224)
    2. Convert to float32 numpy array
    3. Normalizes pixel intensities to [-1.0, 1.0] as expected by ImageNet MobileNetV2:
       x_norm = (x / 127.5) - 1.0
    """
    resized = img.resize(IMAGE_SIZE, Image.Resampling.LANCZOS)
    arr = np.asarray(resized, dtype=np.float32)

    # Ensure shape is (224, 224, 3)
    if arr.ndim == 2:
        arr = np.stack([arr] * 3, axis=-1)
    elif arr.shape[-1] == 4:
        arr = arr[:, :, :3]

    # MobileNetV2 scaling to [-1, 1]
    normalized = (arr / 127.5) - 1.0
    return normalized


def apply_training_augmentation(arr: np.ndarray, seed: Optional[int] = None) -> np.ndarray:
    """
    Lightweight, deterministic domain-preserving numpy augmentations for training data:
    - Random horizontal flip (p=0.5)
    - Small brightness adjustment (+/- 8%)
    - Minor contrast shift
    Used if full TensorFlow data augmentation layers are not active.
    """
    rng = np.random.default_rng(seed)
    augmented = arr.copy()

    # 1. Random horizontal flip
    if rng.random() > 0.5:
        augmented = np.fliplr(augmented)

    # 2. Subtle brightness scaling (within [-1, 1] space)
    brightness_factor = rng.uniform(0.92, 1.08)
    augmented = np.clip(augmented * brightness_factor, -1.0, 1.0)

    return augmented
