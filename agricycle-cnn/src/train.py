"""
AgriCycle CNN Model Training Pipeline.
Implements MobileNetV2 transfer learning with two-stage fine-tuning.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import json
import sys
from pathlib import Path
from typing import Tuple, Optional, Any, Dict

# Ensure directory is on path for both direct execution and package imports
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        CATEGORIES,
        NUM_CLASSES,
        INPUT_SHAPE,
        IMAGE_SIZE,
        BATCH_SIZE,
        STAGE1_EPOCHS,
        STAGE1_LR,
        STAGE2_EPOCHS,
        STAGE2_LR,
        STAGE2_UNFREEZE_LAYERS,
        DROPOUT_RATE,
        LABEL_SMOOTHING,
        RANDOM_SEED,
        TRAIN_DIR,
        VAL_DIR,
        MODELS_DIR,
        REPORTS_DIR,
        BEST_MODEL_PATH,
        PRODUCTION_MODEL_PATH,
    )
    from .dataset_loader import DatasetAuditor
except ImportError:
    from config import (
        CATEGORIES,
        NUM_CLASSES,
        INPUT_SHAPE,
        IMAGE_SIZE,
        BATCH_SIZE,
        STAGE1_EPOCHS,
        STAGE1_LR,
        STAGE2_EPOCHS,
        STAGE2_LR,
        STAGE2_UNFREEZE_LAYERS,
        DROPOUT_RATE,
        LABEL_SMOOTHING,
        RANDOM_SEED,
        TRAIN_DIR,
        VAL_DIR,
        MODELS_DIR,
        REPORTS_DIR,
        BEST_MODEL_PATH,
        PRODUCTION_MODEL_PATH,
    )
    from dataset_loader import DatasetAuditor


def build_mobilenetv2_model(
    num_classes: int = NUM_CLASSES,
    input_shape: Tuple[int, int, int] = INPUT_SHAPE,
    dropout_rate: float = DROPOUT_RATE,
) -> Any:
    """
    Constructs the MobileNetV2 transfer learning architecture:
    1. Input layer (224, 224, 3)
    2. MobileNetV2 pretrained feature extractor (ImageNet weights)
    3. GlobalAveragePooling2D
    4. Dense feature projection (256 units, ReLU)
    5. BatchNormalization
    6. Dropout (0.35)
    7. Softmax classification head (num_classes)

    Note: Requires TensorFlow installed in the active environment.
    """
    try:
        import tensorflow as tf
        from tensorflow.keras import layers, models
        from tensorflow.keras.applications import MobileNetV2
    except ImportError:
        raise ImportError(
            "TensorFlow is required to build the model. "
            "Please activate a Python 3.11/3.12 virtual environment and run: pip install -r requirements.txt"
        )

    # Base feature extractor
    base_model = MobileNetV2(
        weights="imagenet",
        include_top=False,
        input_shape=input_shape,
    )
    base_model.trainable = False  # Freeze for Stage 1

    inputs = layers.Input(shape=input_shape, name="input_image")
    x = base_model(inputs, training=False)
    x = layers.GlobalAveragePooling2D(name="global_avg_pool")(x)
    x = layers.Dense(256, activation="relu", name="dense_features")(x)
    x = layers.BatchNormalization(name="batch_norm")(x)
    x = layers.Dropout(dropout_rate, name="dropout")(x)
    outputs = layers.Dense(
        num_classes,
        activation="softmax",
        name="waste_classification",
    )(x)

    model = models.Model(inputs=inputs, outputs=outputs, name="AgriCycle_MobileNetV2")
    return model, base_model


def run_training_pipeline() -> None:
    """
    Executes the training workflow:
    1. Audits dataset readiness (aborts cleanly if dataset is empty)
    2. Builds model architecture
    3. Stage 1: Trains head with frozen feature extractor
    4. Stage 2: Unfreezes top layers for low-learning-rate fine-tuning
    5. Exports best checkpoint to models/
    """
    print("\n" + "=" * 65)
    print("🌾 AGRICYCLE CNN TRAINING PIPELINE INITIALIZATION")
    print("=" * 65)

    # 1. Verify Dataset Readiness
    auditor = DatasetAuditor()
    audit = auditor.audit_entire_dataset()

    if not audit["TRAINING_READY"]:
        print("\n❌ CANNOT START TRAINING: Dataset is not training-ready.")
        print(f"   • PIPELINE_READY   : {'YES' if audit['PIPELINE_READY'] else 'NO'}")
        print(f"   • TRAINING_READY   : NO (Requires >= 200 images/class)")
        print(f"   • Total valid active images found : {audit.get('total_active_images', audit.get('total_dataset_images', 0))}")
        print("   • Next Steps: Follow reports/dataset_expansion_report.md to ingest additional")
        print("                 verified images into dataset/train/, dataset/validation/, and dataset/test/.")
        print("   • Note: Training will not fabricate or simulate training metrics.")
        print("=" * 65 + "\n")
        return

    # Check for TensorFlow
    try:
        import tensorflow as tf
    except ImportError:
        print("\n❌ TensorFlow is not installed in the current Python environment.")
        print("   Please create a Python 3.11 virtual environment:")
        print("   python -m venv venv")
        print("   .\\venv\\Scripts\\Activate.ps1")
        print("   pip install -r requirements.txt")
        print("=" * 65 + "\n")
        return

    print("✓ Dataset verified. Initializing MobileNetV2 two-stage training...")
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    tf.keras.utils.set_random_seed(RANDOM_SEED)

    train_ds = tf.keras.utils.image_dataset_from_directory(
        str(TRAIN_DIR),
        labels="inferred",
        label_mode="categorical",
        class_names=CATEGORIES,
        image_size=IMAGE_SIZE,
        batch_size=BATCH_SIZE,
        shuffle=True,
        seed=RANDOM_SEED,
    )
    val_ds = tf.keras.utils.image_dataset_from_directory(
        str(VAL_DIR),
        labels="inferred",
        label_mode="categorical",
        class_names=CATEGORIES,
        image_size=IMAGE_SIZE,
        batch_size=BATCH_SIZE,
        shuffle=False,
    )

    preprocess_layer = tf.keras.applications.mobilenet_v2.preprocess_input
    augment_layer = tf.keras.Sequential([
        tf.keras.layers.RandomFlip("horizontal"),
        tf.keras.layers.RandomRotation(0.12),
        tf.keras.layers.RandomZoom(0.10),
        tf.keras.layers.RandomContrast(0.10),
    ], name="agri_augmentation")

    autotune = tf.data.AUTOTUNE
    train_prep = train_ds.map(
        lambda x, y: (preprocess_layer(augment_layer(x, training=True)), y),
        num_parallel_calls=autotune,
    ).prefetch(autotune)
    val_prep = val_ds.map(
        lambda x, y: (preprocess_layer(x), y),
        num_parallel_calls=autotune,
    ).prefetch(autotune)

    # Balanced class weights from verified train partition counts
    train_counts = audit["splits"]["train"]["class_counts"]
    total_train = sum(train_counts.values())
    class_weight: Dict[int, float] = {}
    for idx, cat in enumerate(CATEGORIES):
        cnt = max(1, train_counts.get(cat, 1))
        class_weight[idx] = float(total_train) / (NUM_CLASSES * float(cnt))

    model, base_model = build_mobilenetv2_model()

    # Stage 1: Train classification head with frozen ImageNet backbone
    print(f"\n🚀 Stage 1 Training ({STAGE1_EPOCHS} epochs, lr={STAGE1_LR})...")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=STAGE1_LR),
        loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=LABEL_SMOOTHING),
        metrics=["accuracy"],
    )
    s1_callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            filepath=str(BEST_MODEL_PATH),
            monitor="val_accuracy",
            save_best_only=True,
            mode="max",
            verbose=1,
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=4,
            restore_best_weights=True,
        ),
    ]
    hist1 = model.fit(
        train_prep,
        validation_data=val_prep,
        epochs=STAGE1_EPOCHS,
        class_weight=class_weight,
        callbacks=s1_callbacks,
    )

    # Stage 2: Unfreeze top layers of MobileNetV2 (keeping BatchNormalization frozen)
    print(f"\n🔥 Stage 2 Fine-Tuning (top {STAGE2_UNFREEZE_LAYERS} layers, lr={STAGE2_LR})...")
    base_model.trainable = True
    freeze_until = max(0, len(base_model.layers) - STAGE2_UNFREEZE_LAYERS)
    for layer in base_model.layers[:freeze_until]:
        layer.trainable = False
    for layer in base_model.layers[freeze_until:]:
        if isinstance(layer, tf.keras.layers.BatchNormalization):
            layer.trainable = False

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=STAGE2_LR),
        loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=LABEL_SMOOTHING),
        metrics=["accuracy"],
    )
    s2_callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            filepath=str(BEST_MODEL_PATH),
            monitor="val_accuracy",
            save_best_only=True,
            mode="max",
            verbose=1,
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=5,
            restore_best_weights=True,
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=2,
            min_lr=1e-7,
        ),
    ]
    hist2 = model.fit(
        train_prep,
        validation_data=val_prep,
        epochs=STAGE2_EPOCHS,
        class_weight=class_weight,
        callbacks=s2_callbacks,
    )

    # Export production model weights and training history
    best_model = tf.keras.models.load_model(str(BEST_MODEL_PATH)) if BEST_MODEL_PATH.exists() else model
    best_model.save(str(PRODUCTION_MODEL_PATH))
    history_payload = {
        "stage1": {k: [float(v) for v in vals] for k, vals in hist1.history.items()},
        "stage2": {k: [float(v) for v in vals] for k, vals in hist2.history.items()},
        "best_model_path": str(BEST_MODEL_PATH),
        "production_model_path": str(PRODUCTION_MODEL_PATH),
    }
    with open(REPORTS_DIR / "training_history.json", "w", encoding="utf-8") as hf:
        json.dump(history_payload, hf, indent=2)

    print(f"✓ Training complete. Production model saved to: {PRODUCTION_MODEL_PATH}")


if __name__ == "__main__":
    run_training_pipeline()
