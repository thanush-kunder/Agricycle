# AgriCycle CNN — Agricultural Waste Image Verification

This subproject provides a dedicated Deep Learning image classifier for the **AgriCycle** platform. It identifies and verifies crop residue photographs uploaded by farmers and industrial utilizers, enforcing quality standards and preventing fraudulent or non-agricultural listings.

---

## 1. Classification Categories (10 Classes)

The CNN classifies images across **10 mutually exclusive categories** aligned with the AgriCycle backend database schema:

| # | Class Name | Human Display Name | AgriCycle Platform Enum |
|---|---|---|---|
| 1 | `paddy_straw` | Paddy Straw / Rice Straw | `Paddy Straw` |
| 2 | `rice_husk` | Rice Husk / Chaff | `Other` (Sub-type: Husk) |
| 3 | `sugarcane_bagasse` | Sugarcane Bagasse | `Sugarcane Bagasse` |
| 4 | `coconut_husk` | Coconut Husk & Coir | `Coconut Husk` |
| 5 | `wheat_straw` | Wheat Straw | `Wheat Straw` |
| 6 | `groundnut_shells` | Groundnut Shells / Pods | `Other` (Sub-type: Shells) |
| 7 | `corn_stover` | Corn Stalks & Stover | `Corn Stover` |
| 8 | `areca_leaf` | Areca Leaf Sheaths | `Areca Leaf` |
| 9 | `cotton_stalk` | Cotton Stalk Biomass | `Cotton Stalk` |
| 10 | `non_agricultural_waste` | Non-Agricultural / Rejection | `REJECTED_NON_WASTE` |

---

## 2. Directory Structure

```text
agricycle-cnn/
├── dataset/
│   ├── raw/                      # Downloaded source archives
│   ├── train/                    # 70% Stratified training split (10 classes)
│   ├── validation/               # 15% Stratified validation split (10 classes)
│   └── test/                     # 15% Isolated holdout test split (10 classes)
├── src/
│   ├── __init__.py
│   ├── config.py                 # Central taxonomy, paths & hyperparameters
│   ├── preprocessing.py          # RGB conversion, MobileNetV2 scaling & blur check
│   ├── dataset_loader.py         # Split scanner, integrity check & dHash deduplication
│   ├── train.py                  # 2-stage transfer learning training pipeline
│   ├── evaluate.py               # Confusion matrix, Precision/Recall/F1 evaluator
│   └── predict.py                # 3-tier inference engine (ACCEPTED, UNCERTAIN, REJECTED)
├── models/                       # Checkpoint (.keras) and production (.h5) exports
├── reports/
│   ├── dataset_sources.md        # Documented public repositories & licences
│   └── evaluation_report.json    # Metrics generated after training
├── notebooks/                    # Interactive EDA and visualization notebooks
├── requirements.txt              # Pinned Python package dependencies
├── .gitignore
└── README.md
```

---

## 3. Python Environment Setup (Windows PowerShell)

> **Important**: TensorFlow currently provides precompiled binary wheels for **Python 3.11** and **3.12**. Use a dedicated virtual environment to avoid modifying your host installation.

```powershell
# 1. Navigate to the CNN directory
cd "c:\Users\Primary\Desktop\mini proj\agricycle-cnn"

# 2. Create a virtual environment using Python 3.11 or 3.12
py -3.11 -m venv venv
# (Or if py launcher defaults to 3.11/3.12: python -m venv venv)

# 3. Activate the virtual environment
.\venv\Scripts\Activate.ps1

# 4. Upgrade pip
python -m pip install --upgrade pip

# 5. Install dependencies
pip install -r requirements.txt
```

---

## 4. Dataset Curation & Validation

### Staging Images
Place genuine, verified photographs into their respective subdirectories:
```text
dataset/train/<category_name>/image_001.jpg
dataset/validation/<category_name>/image_001.jpg
dataset/test/<category_name>/image_001.jpg
```
*Consult `reports/dataset_sources.md` for verified public dataset sources (Kaggle, Roboflow, Mendeley Data, Zenodo).*

### Automated Dataset Collection & Metadata Reconciliation
Run the automated Wikimedia Commons & Openverse collector (which enforces strict open-licence checks before downloading, deduplicates via `SHA-256` & `dHash`, screens quality/off-topic artifacts, and queues valid candidates as `NEEDS_REVIEW`):
```powershell
# Collect up to 10 new open-licence candidates per category (prioritizing largest verified shortages)
python agricycle-cnn/src/dataset_collector.py collect 10

# Collect for specific shortage categories only
python agricycle-cnn/src/dataset_collector.py collect 8 groundnut_shells,cotton_stalk,paddy_straw

# Reconcile image_metadata.csv schema & hashes against physical raw/ files and re-sync active splits
python agricycle-cnn/src/dataset_collector.py reconcile

# Re-sync active train/validation/test splits strictly from VERIFIED + VERIFIED_OPEN_LICENSE records
python agricycle-cnn/src/dataset_collector.py sync
```

### Running Dataset Audit & Verification Tests
Run the integrity auditor and consolidated test suite before training:
```powershell
# Audit dataset partitions, duplicate leakage (SHA-256 & dHash), licence provenance, CSV-disk sync, and readiness gates
python agricycle-cnn/src/dataset_loader.py

# Run the consolidated 11-point dataset pipeline verification suite
python agricycle-cnn/src/test_dataset_pipeline_consolidated.py

# Run the automated verification benchmark suite (synthetic test fixtures + integrity preservation)
python agricycle-cnn/src/test_automated_verification.py

# Run Phase 4B.1 contact sheet, licence gate & split clustering tests
python agricycle-cnn/src/test_phase_4b1.py
```
This audit utility:
- Detects unreadable or corrupt files (`evaluate_image_quality` & `load_and_validate_image`).
- Computes `SHA-256` and perceptual difference hashes (`dHash`) to block duplicate photos across splits and categories.
- Audits licence provenance (`VERIFIED_OPEN_LICENSE` vs `UNVERIFIED_LICENSE` vs `REJECTED_LICENSE`).
- Reports human-confirmed diversity separately from unconfirmed images and verifies CSV-vs-disk reconciliation.
- Reports per-class counts, targets, and shortages against the strict 200-image training gate (`TRAINING_READY: YES/NO`).
*Latest readiness report: `reports/dataset_expansion_and_readiness_report.md`.*

### Automated Verification, Contact Sheets & Batch Review Studio
To reduce manual verification fatigue while guaranteeing zero false approvals, use the automated verification pipeline, visual contact sheets, and interactive Review Studio:

```powershell
# 1. Run automated category verification across all registered images
python agricycle-cnn/src/category_verifier.py

# 2. Regenerate category-grouped HTML contact sheets (reports/contact_sheets/)
python agricycle-cnn/src/contact_sheet_generator.py

# 3. Launch the interactive Review Studio web server (with Uncertain Queue, duplicate warnings & undo)
python agricycle-cnn/src/review_server.py --port 8000
```
Open `http://127.0.0.1:8000` in your web browser to:
- Filter candidates by confidence level (**All**, **Shortlisted (High)**, **Needs Review (Medium)**, **Auto-Rejected (Low)**) or open the dedicated **Uncertain Queue**.
- Inspect duplicate warnings, automated rejection reasons, licence URLs, source IDs, authors, and category contact sheets.
- One-click **Batch Approve Shortlist** (strictly limited to unreviewed `HIGH` confidence + `VERIFIED_OPEN_LICENSE` candidates) and **Batch Reject Low Confidence**.
- Revert any decision with multi-step **Undo**, backed by an immutable audit log (`reports/verification_audit_log.json`).

### Manual CLI Review Workflow
Alternatively, inspect and curate unverified candidates via the CLI tool:
```powershell
# 1. View all images awaiting visual verification
python agricycle-cnn/src/review_tool.py queue

# 2. Approve an image with confirmed diversity perspective, setting, and licence
python agricycle-cnn/src/review_tool.py approve <filename> --distance medium-distance --setting field --license-status VERIFIED_OPEN_LICENSE --notes "Human-confirmed farm pile"

# 3. Reject an off-topic or blurry image
python agricycle-cnn/src/review_tool.py reject <filename> --reason "Off-topic machinery drawing"

# 4. Flag an ambiguous image for team review
python agricycle-cnn/src/review_tool.py flag <filename> --reason "Needs verification"

# 5. Regenerate the manual review queue report and re-sync active splits
python agricycle-cnn/src/review_tool.py report
```

### Programmatic Python Invocation from Project Root
Because the directory name `agricycle-cnn` contains a hyphen `-`, standard Python syntax cannot use `from agricycle_cnn...`. Always add `agricycle-cnn/src` to `sys.path`:
```python
import sys
from pathlib import Path

# Add agricycle-cnn/src to sys.path
sys.path.insert(0, str(Path("agricycle-cnn/src").resolve()))

from dataset_collector import collect_dataset, ingest_local_batch
from dataset_loader import DatasetAuditor
from review_tool import update_image_status, generate_review_report
```

---

## 4B. Bulk Archive / Public Dataset Ingestion

When sourcing scarce categories (`groundnut_shells`, `cotton_stalk`, `paddy_straw`, `sugarcane_bagasse`, `corn_stover`) from external research repositories (Kaggle, Mendeley Data, Roboflow, Zenodo — see [reports/dataset_sources.md](reports/dataset_sources.md)):

```powershell
# Single-category archive or extracted folder (dry run first)
python src/bulk_dataset_ingest.py "path/to/groundnut_shells.zip" --category groundnut_shells --dry-run

# Actual ingestion with explicit open-licence verification
python src/bulk_dataset_ingest.py "path/to/groundnut_shells.zip" --category groundnut_shells --platform "Kaggle" --license-name "CC BY 4.0" --license-url "https://creativecommons.org/licenses/by/4.0/" --confirm-open-license

# Multi-folder archive auto-mapped by subfolder name
python src/bulk_dataset_ingest.py "path/to/multi_class_export/" --auto-subdirs --dry-run
```
Every ingested image is checked for corruption, blur, resolution, SHA-256 + dHash duplicates, and off-topic content, and staged strictly as `NEEDS_REVIEW` for human sign-off.

---

## 5. Training the Model (Phase 3)

### Option A: Google Colab GPU Notebook (Recommended for Fast Training)
Upload or open `AgriCycle_CNN_Colab_Training.ipynb` in Google Colab with a **T4 GPU** runtime once `TRAINING_READY: YES`:
1. Mount Drive or upload `agricycle-cnn/` and extract datasets.
2. Run `python src/dataset_collector.py sync` and `python src/dataset_loader.py` to build stratified TF splits.
3. Execute `python src/train.py` and `python src/evaluate.py` on GPU.
4. Download the trained `models/crop_residue_cnn.h5` back into your local `agricycle-cnn/models/` folder.

### Option B: Local Training
Once images are populated in `dataset/`:
```powershell
python src/train.py
```
The script implements **MobileNetV2 Transfer Learning**:
1. **Stage 1**: Freezes the ImageNet feature extractor; trains the classification head with Adam ($\text{LR}=10^{-4}$).
2. **Stage 2**: Unfreezes the top 30 layers for fine-tuning at lower learning rate ($\text{LR}=10^{-5}$) with Early Stopping.
3. Automatically exports the best weights to `models/best_mobilenetv2_agricycle.keras` and `models/crop_residue_cnn.h5`.

*Note: If `src/train.py` is executed before images are curated, it safely halts without fabricating fake results.*

---

## 6. Evaluating Model Performance

To compute accuracy, precision, recall, F1-scores, and confusion matrices on the isolated test set:
```powershell
python src/evaluate.py
```
*Note: If no trained weights exist in `models/`, the script cleanly reports that training must be performed first.*

---

## 7. Running Single-Image Prediction

To test inference on an image with the **3-tier verification decision logic**:
```powershell
python src/predict.py
```
Output schema:
```json
{
  "outcome": "ACCEPTED",
  "verified": true,
  "reason": "High-confidence match (92.4%) for Paddy Straw / Rice Straw.",
  "detected_class": "paddy_straw",
  "display_name": "Paddy Straw / Rice Straw",
  "platform_waste_type": "Paddy Straw",
  "confidence_score": 0.9240,
  "blur_score": 142.5
}
```
Possible decision outcomes:
- `ACCEPTED`: High confidence match ($\ge 75\%$, margin $> 25\%$) on valid residue.
- `UNCERTAIN`: Ambiguous residue ($50\% \le P < 75\%$). Flags for manual review.
- `REJECTED`: Blurry, corrupt, out-of-distribution, or identified as `non_agricultural_waste`.

---

## 8. Current Limitations & Scope

1. **No Pre-trained Weights Yet**: Model training has not been executed yet (`TRAINING_READY: NO` until each class meets its `>= 200` train / `30` val / `30` test verified image thresholds). Weights can be generated via `AgriCycle_CNN_Colab_Training.ipynb` or `src/train.py` once verified images reach quota.
2. **Hybrid Inference & Fallback Active**: When `crop_residue_cnn.h5` is loaded, confident CNN predictions return immediately from `AgriCycle_MobileNetV2`, while `UNCERTAIN` predictions on tricky/random uploads automatically defer to Gemini Vision (`AgriCycle_MobileNetV2+GeminiVision` in `ai-service/main.py`). When weights are absent locally, the FastAPI service falls back to heuristics + Gemini Vision.
3. **Hardware Acceleration**: For faster training on local GPUs, ensure NVIDIA CUDA and cuDNN drivers are configured if using an NVIDIA GPU, or use `AgriCycle_CNN_Colab_Training.ipynb` on Google Colab T4 GPUs.
