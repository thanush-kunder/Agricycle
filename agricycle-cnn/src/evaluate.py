"""
AgriCycle CNN Model Evaluation & Metrics Suite.
Evaluates trained models on the isolated holdout test split.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import json
from pathlib import Path
from typing import Dict, Any, Optional, List
import numpy as np

# Ensure directory is on path for both direct execution and package imports
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        CATEGORIES,
        NUM_CLASSES,
        IMAGE_SIZE,
        BATCH_SIZE,
        TEST_DIR,
        REPORTS_DIR,
        BEST_MODEL_PATH,
        PRODUCTION_MODEL_PATH,
    )
except ImportError:
    from config import (
        CATEGORIES,
        NUM_CLASSES,
        IMAGE_SIZE,
        BATCH_SIZE,
        TEST_DIR,
        REPORTS_DIR,
        BEST_MODEL_PATH,
        PRODUCTION_MODEL_PATH,
    )


def check_model_weights_available() -> Optional[Path]:
    """Checks whether any trained model weights exist on disk."""
    if BEST_MODEL_PATH.exists() and BEST_MODEL_PATH.stat().st_size > 0:
        return BEST_MODEL_PATH
    if PRODUCTION_MODEL_PATH.exists() and PRODUCTION_MODEL_PATH.stat().st_size > 0:
        return PRODUCTION_MODEL_PATH
    return None


def run_evaluation() -> None:
    """
    Executes the model evaluation workflow:
    1. Checks for trained model weights
    2. Checks for test dataset availability
    3. Runs inference on test images
    4. Computes accuracy, precision, recall, F1-score, and confusion matrix
    5. Saves structured results to reports/evaluation_report.json
    """
    print("\n" + "=" * 65)
    print("🌾 AGRICYCLE CNN MODEL EVALUATION SUITE")
    print("=" * 65)

    model_path = check_model_weights_available()
    if not model_path:
        print("\n⚠️  MODEL NOT FOUND: No trained weights detected in models/ directory.")
        print("   • Looked for: models/best_mobilenetv2_agricycle.keras")
        print("   • Looked for: models/crop_residue_cnn.h5")
        print("   • Status: Model training has not taken place yet.")
        print("   • Action: Curate dataset images, run src/train.py, and re-run evaluation.")
        print("=" * 65 + "\n")
        return

    # If model exists, verify test images are present
    test_images = [
        p for ext in ("*.jpg", "*.jpeg", "*.png", "*.webp")
        for p in TEST_DIR.rglob(ext)
    ]
    if not test_images:
        print("\n⚠️  TEST DATASET EMPTY: No test images found in dataset/test/.")
        print("   • Cannot evaluate performance without verified test samples.")
        print("=" * 65 + "\n")
        return

    try:
        import tensorflow as tf
    except ImportError:
        print("\n❌ TensorFlow is not installed in the current Python environment.")
        print("   Activate Python 3.11/3.12 + TensorFlow to run holdout test evaluation.")
        return

    print(f"✓ Model weights found at: {model_path}")
    print(f"✓ Evaluating on {len(test_images)} holdout test images...")

    model = tf.keras.models.load_model(str(model_path))
    test_ds = tf.keras.utils.image_dataset_from_directory(
        str(TEST_DIR),
        labels="inferred",
        label_mode="int",
        class_names=CATEGORIES,
        image_size=IMAGE_SIZE,
        batch_size=BATCH_SIZE,
        shuffle=False,
    )
    preprocess_layer = tf.keras.applications.mobilenet_v2.preprocess_input
    test_prep = test_ds.map(lambda x, y: (preprocess_layer(x), y))

    y_true_list: List[int] = []
    y_pred_list: List[int] = []
    for batch_x, batch_y in test_prep:
        probs = model.predict(batch_x, verbose=0)
        y_true_list.extend(batch_y.numpy().astype(int).tolist())
        y_pred_list.extend(np.argmax(probs, axis=1).astype(int).tolist())

    y_true = np.asarray(y_true_list, dtype=np.int32)
    y_pred = np.asarray(y_pred_list, dtype=np.int32)
    overall_acc = float(np.mean(y_true == y_pred)) if len(y_true) > 0 else 0.0

    cm = np.zeros((NUM_CLASSES, NUM_CLASSES), dtype=int)
    for t_idx, p_idx in zip(y_true, y_pred):
        cm[t_idx, p_idx] += 1

    per_class: Dict[str, Dict[str, float]] = {}
    f1_scores: List[float] = []
    for idx, cat in enumerate(CATEGORIES):
        tp = int(cm[idx, idx])
        fp = int(np.sum(cm[:, idx]) - tp)
        fn = int(np.sum(cm[idx, :]) - tp)
        support = int(np.sum(cm[idx, :]))
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        per_class[cat] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": support,
        }
        if support > 0:
            f1_scores.append(f1)

    macro_f1 = float(np.mean(f1_scores)) if f1_scores else 0.0
    report_payload = {
        "model_path": str(model_path),
        "num_test_images": int(len(y_true)),
        "overall_accuracy": round(overall_acc, 4),
        "macro_f1": round(macro_f1, 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
        "categories": CATEGORIES,
    }
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    report_file = REPORTS_DIR / "evaluation_report.json"
    with open(report_file, "w", encoding="utf-8") as rf:
        json.dump(report_payload, rf, indent=2)

    print(f"✓ Evaluation complete: Accuracy={overall_acc:.4f} | Macro-F1={macro_f1:.4f}")
    print(f"✓ Saved report to: {report_file}")


if __name__ == "__main__":
    run_evaluation()
