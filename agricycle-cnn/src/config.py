"""
AgriCycle CNN Configuration Module.
Central repository for category taxonomy, model parameters, paths, and verification thresholds.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import os
from pathlib import Path
from typing import Dict, List

# Base Paths
PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATASET_DIR = PROJECT_ROOT / "dataset"
TRAIN_DIR = DATASET_DIR / "train"
VAL_DIR = DATASET_DIR / "validation"
TEST_DIR = DATASET_DIR / "test"
RAW_DIR = DATASET_DIR / "raw"
MODELS_DIR = PROJECT_ROOT / "models"
REPORTS_DIR = PROJECT_ROOT / "reports"

# ── 1. EXACT CLASSIFICATION CATEGORIES (10 Classes) ──
CATEGORIES: List[str] = [
    "paddy_straw",
    "rice_husk",
    "sugarcane_bagasse",
    "coconut_husk",
    "wheat_straw",
    "groundnut_shells",
    "corn_stover",
    "areca_leaf",
    "cotton_stalk",
    "non_agricultural_waste",
]

NUM_CLASSES: int = len(CATEGORIES)

CLASS_TO_INDEX: Dict[str, int] = {cat: idx for idx, cat in enumerate(CATEGORIES)}
INDEX_TO_CLASS: Dict[int, str] = {idx: cat for idx, cat in enumerate(CATEGORIES)}

# Human-Readable Display Names
DISPLAY_NAMES: Dict[str, str] = {
    "paddy_straw": "Paddy Straw / Rice Straw",
    "rice_husk": "Rice Husk / Chaff",
    "sugarcane_bagasse": "Sugarcane Bagasse",
    "coconut_husk": "Coconut Husk & Coir",
    "wheat_straw": "Wheat Straw",
    "groundnut_shells": "Groundnut Shells / Pods",
    "corn_stover": "Corn Stalks & Stover",
    "areca_leaf": "Areca Leaf Sheaths",
    "cotton_stalk": "Cotton Stalk Biomass",
    "non_agricultural_waste": "Non-Agricultural / Background / Other",
}

# Mapping to AgriCycle Backend MongoDB Schema Enums
PLATFORM_ENUM_MAP: Dict[str, str] = {
    "paddy_straw": "Paddy Straw",
    "rice_husk": "Other",
    "sugarcane_bagasse": "Sugarcane Bagasse",
    "coconut_husk": "Coconut Husk",
    "wheat_straw": "Wheat Straw",
    "groundnut_shells": "Other",
    "corn_stover": "Corn Stover",
    "areca_leaf": "Areca Leaf",
    "cotton_stalk": "Cotton Stalk",
    "non_agricultural_waste": "REJECTED_NON_WASTE",
}

# ── 2. IMAGE PREPROCESSING SPECIFICATIONS ──
IMAGE_WIDTH: int = 224
IMAGE_HEIGHT: int = 224
IMAGE_CHANNELS: int = 3
IMAGE_SIZE = (IMAGE_WIDTH, IMAGE_HEIGHT)
INPUT_SHAPE = (IMAGE_WIDTH, IMAGE_HEIGHT, IMAGE_CHANNELS)
MIN_IMAGE_DIMENSION: int = 224

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}

# ── 3. METADATA & DIVERSITY TRACKING TAXONOMY ──
METADATA_FILE = DATASET_DIR / "image_metadata.csv"
REVIEW_REPORT_PATH = REPORTS_DIR / "manual_review_queue.md"
EXPANSION_REPORT_PATH = REPORTS_DIR / "dataset_expansion_report.md"

DIVERSITY_DISTANCES: List[str] = [
    "close-up",
    "medium-distance",
    "wide-distance",
    "unspecified",
]

DIVERSITY_SETTINGS: List[str] = [
    "field",
    "storage",
    "processing",
    "unspecified",
]

DIVERSITY_VERIFIED_CHOICES: List[str] = ["YES", "NO"]

VALID_LICENSE_STATUSES: List[str] = [
    "VERIFIED_OPEN_LICENSE",
    "UNVERIFIED_LICENSE",
    "REJECTED_LICENSE",
]

VERIFIED_OPEN_LICENSES = {
    "CC0",
    "PUBLIC DOMAIN",
    "CC BY",
    "CC BY-SA",
    "CC BY 2.0",
    "CC BY 3.0",
    "CC BY 4.0",
    "CC BY-SA 2.0",
    "CC BY-SA 3.0",
    "CC BY-SA 4.0",
    "CC-BY",
    "CC-BY-SA",
    "CC-BY-4.0",
    "CC-BY-SA-4.0",
    "BY",
    "BY-SA",
    "PDM",
    "GODL-INDIA",
}

CANONICAL_OPEN_LICENSE_URLS = (
    "creativecommons.org/licenses/by/",
    "creativecommons.org/licenses/by-sa/",
    "creativecommons.org/publicdomain/zero/",
    "creativecommons.org/publicdomain/mark/",
    "data.gov.in/",
    "opendefinition.org/",
)

METADATA_FIELDNAMES: List[str] = [
    "filename",
    "rel_path",
    "category",
    "source_platform",
    "source_id",
    "source_title",
    "source_url",
    "author",
    "license_name",
    "license_url",
    "license_status",
    "image_width",
    "image_height",
    "blur_score",
    "sha256",
    "dhash",
    "downloaded_at",
    "distance_view",
    "setting",
    "diversity_verified",
    "verification_status",
    "decision_source",
    "confidence_level",
    "rejection_reason",
    "notes",
]

# ── 4. CATEGORY-SPECIFIC SEARCH QUERIES ──
CATEGORY_SEARCH_QUERIES: Dict[str, List[str]] = {
    "paddy_straw": [
        "rice straw",
        "paddy straw",
        "rice straw bales",
        "rice straw stack field",
        "paddy straw pile",
        "harvested rice straw",
    ],
    "rice_husk": [
        "rice husk",
        "rice hulls",
        "rice chaff",
        "paddy husk",
        "rice husk pile",
        "rice mill husk",
    ],
    "sugarcane_bagasse": [
        "sugarcane bagasse",
        "bagasse pile",
        "crushed sugarcane bagasse",
        "sugar mill bagasse",
        "bagasse biomass",
    ],
    "coconut_husk": [
        "coconut husk",
        "dry coconut husks",
        "coconut coir fiber",
        "coconut husk pile",
        "coconut shell husk",
    ],
    "wheat_straw": [
        "wheat straw",
        "wheat straw bales",
        "wheat stubble",
        "wheat straw stack",
        "wheat harvest straw",
    ],
    "groundnut_shells": [
        "peanut shells empty",
        "peanut hulls",
        "discarded peanut shells",
        "empty groundnut shells",
        "peanut shell waste",
        "cracked peanut shells",
    ],
    "corn_stover": [
        "corn stover",
        "maize stover",
        "corn stalks dry",
        "maize stalks harvest",
        "empty corn cobs pile",
    ],
    "areca_leaf": [
        "areca leaf sheath",
        "areca palm sheath",
        "betel nut leaf sheath",
        "dry areca frond",
        "areca catechu leaf",
    ],
    "cotton_stalk": [
        "dried cotton stalks",
        "cotton stalks field",
        "cotton plant stems dry",
        "cotton crop stubble",
        "harvested cotton field stalks",
        "cotton stalks biomass",
    ],
    "non_agricultural_waste": [
        "plastic waste litter",
        "plastic bottles trash",
        "cardboard waste",
        "metal scrap waste",
        "glass bottles litter",
        "municipal solid waste",
    ],
}

# ── 5. TRAINING & HYPERPARAMETER SPECIFICATIONS ──
# Dataset Target Volumes (Phase 3.5 Expansion Plan)
TARGET_CLASS_IMAGES: Dict[str, int] = {
    "paddy_straw": 350,
    "rice_husk": 350,
    "sugarcane_bagasse": 350,
    "coconut_husk": 350,
    "wheat_straw": 350,
    "groundnut_shells": 350,
    "corn_stover": 350,
    "areca_leaf": 350,
    "cotton_stalk": 350,
    "non_agricultural_waste": 500,
}

# Strict Training-Readiness Criteria
MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING: int = 200
MIN_VAL_IMAGES_PER_CLASS: int = 30
MIN_TEST_IMAGES_PER_CLASS: int = 30

BATCH_SIZE: int = 32
STAGE1_EPOCHS: int = 10
STAGE1_LR: float = 1e-4

STAGE2_EPOCHS: int = 20
STAGE2_LR: float = 1e-5
STAGE2_UNFREEZE_LAYERS: int = 30

DROPOUT_RATE: float = 0.35
LABEL_SMOOTHING: float = 0.05
RANDOM_SEED: int = 42

# ── 4. VERIFICATION DECISION THRESHOLDS ──
# Minimum softmax confidence required for immediate ACCEPTED outcome
CONFIDENCE_ACCEPT_THRESHOLD: float = 0.75

# Minimum confidence below which prediction is marked REJECTED (flat entropy)
CONFIDENCE_REJECT_THRESHOLD: float = 0.50

# Minimum margin between top-1 and top-2 predictions to avoid ambiguity
CONFIDENCE_MARGIN_THRESHOLD: float = 0.25

# Minimum Laplacian variance below which an image is flagged as blurry
MIN_BLUR_LAPLACIAN_VARIANCE: float = 50.0

# Model Save Paths
BEST_MODEL_PATH = MODELS_DIR / "best_mobilenetv2_agricycle.keras"
PRODUCTION_MODEL_PATH = MODELS_DIR / "crop_residue_cnn.h5"
