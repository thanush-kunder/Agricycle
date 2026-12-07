# AgriCycle CNN — Phase 4A.1 Verification & Correction Report
**Phase:** 4A.1 — Workflow Hardening, Licence Provenance, Diversity Verification & Command Validation  
**Module:** CNN-Based Agricultural Waste Image Verification (`agricycle-cnn`)  
**Author:** Samarth (Member 4 — AI + Images + Testing)  
**Date:** November 2026  
**Status:** Verification Completed & Passed (Collection and Review Workflow Hardened)  

---

## 1. Executive Summary & Objective

Before initiating large-scale external dataset collection, Phase 4A.1 was conducted as a focused stabilization, correction, and verification phase. The primary objectives were:
1. Guarantee that perspective/diversity labels are never invented or assumed without human confirmation.
2. Establish strict licence provenance tracking so unverified, non-commercial, or ambiguous usage rights cannot enter the active training dataset.
3. Validate and fix all Python invocation commands from the project root in Windows PowerShell, resolving directory naming import constraints.
4. Stress-test the human-in-the-loop manual review workflow (`review_tool.py`) using isolated test records with zero data drift.
5. Verify the full integrity of existing images, splits, and anti-fabrication training locks.

---

## 2. Issues Identified & Root Causes

During our audit of Phase 4A, four concrete issues were identified and addressed:

| # | Issue Identified | Root Cause | Impact |
| :--- | :--- | :--- | :--- |
| **1** | **Unconfirmed Diversity Assumption Risk** | Diversity fields (`distance_view`, `setting`) were stored without a boolean flag indicating whether a human auditor had verified them. | Automatically downloaded images risked having heuristic perspectives treated as ground truth. |
| **2** | **Potential Silent Entry of Unverified Licences** | `ingest_local_batch()` accepted user-entered licence strings without an explicit gate separating claimed licences from verified open licences. | Downloaded archives from third-party sites could have entered active training splits without legal validation. |
| **3** | **Module Import Syntax Error on `agricycle-cnn`** | Command examples referenced `from agricycle_cnn.src...`. Because the directory is named `agricycle-cnn` (hyphenated), standard Python import syntax fails with `ModuleNotFoundError`. | Users running documented snippets encountered syntax/import errors. |
| **4** | **Dictionary Key Collision on Corrupt Download** | A truncated download attempt and a subsequent clean download shared the filename `coconut_husk_002.jpg` in `image_metadata.csv`. | When parsed into dictionary registries (`existing_meta[filename]`), one entry was dropped, reducing row count from 41 to 40. |

---

## 3. Corrections Implemented

### 3.1 Diversity Verification & Unspecified Defaults ([config.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/config.py), [dataset_collector.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/dataset_collector.py))
- Added `diversity_verified` field (`YES` / `NO`) to `METADATA_FIELDNAMES`.
- Configured automated downloads and batch ingestions to **strictly default** to:
  * `distance_view = "unspecified"`
  * `setting = "unspecified"`
  * `diversity_verified = "NO"`
- Updated [dataset_loader.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/dataset_loader.py) to audit and report **Confirmed Diversity** (`diversity_verified == "YES"`) and **Unconfirmed Diversity** (`diversity_verified == "NO"`) as completely separate reporting blocks.

### 3.2 Licence Provenance & Split Isolation Gate ([dataset_collector.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/dataset_collector.py))
- Added `license_status` field with three explicit states:
  * `VERIFIED_OPEN_LICENSE`: Explicit CC0, Public Domain, CC-BY, CC-BY-SA with verified source URL.
  * `UNVERIFIED_LICENSE`: User-entered or local batch licence without independent provenance verification.
  * `REJECTED_LICENSE`: Incompatible, non-commercial (`-NC`), or no-derivatives (`-ND`) licences.
- Hardened `ingest_local_batch()`: all user-entered local batches default to `UNVERIFIED_LICENSE` and `NEEDS_REVIEW`.
- Hardened `sync_splits_from_metadata()`: an image can enter active `train/`, `validation/`, or `test/` splits **only if**:
  $$\text{verification\_status} == \text{"VERIFIED"} \quad \land \quad \text{license\_status} == \text{"VERIFIED\_OPEN\_LICENSE"}$$
  Any image with an unverified or rejected licence is strictly quarantined in `dataset/raw/`.

### 3.3 Distinct Key Assignment for Corrupt Records ([image_metadata.csv](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/dataset/image_metadata.csv))
- Renamed the corrupt truncated download record from `coconut_husk_002.jpg` to `coconut_husk_002_corrupt.jpg`.
- Resolved key collision; `image_metadata.csv` now contains 41 unique filename keys matching 26 Verified, 11 Review, and 4 Rejected images.

### 3.4 Validated Python Invocations & Documentation ([README.md](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/README.md))
- Replaced non-working import paths with exact, working PowerShell commands executed from the project root:
  ```powershell
  python agricycle-cnn/src/dataset_loader.py
  python agricycle-cnn/src/review_tool.py queue
  python agricycle-cnn/src/review_tool.py report
  python agricycle-cnn/src/train.py
  ```
- Provided tested programmatic pattern:
  ```python
  import sys
  from pathlib import Path
  sys.path.insert(0, str(Path("agricycle-cnn/src").resolve()))
  from dataset_collector import collect_dataset, ingest_local_batch
  from dataset_loader import DatasetAuditor
  from review_tool import update_image_status, generate_review_report
  ```

---

## 4. Testing & Verification Results

All five test suites in [test_phase_4a1.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/test_phase_4a1.py) were executed from project root in Windows PowerShell:

```text
======================================================================
🚀 AGRICYCLE CNN PHASE 4A.1 VERIFICATION SUITE
======================================================================

[TEST 1] Testing Diversity Label Handling & Verification...
   Confirmed Diversity Total   : 26
   Unconfirmed Diversity Total : 15
   ✓ Test 1 Passed: Confirmed and unconfirmed diversity tracked and reported separately.

[TEST 2] Testing Licence Provenance & Security Gates...
   ✓ Test 2 Passed: Licence provenance tracked; unverified licence gate strictly blocks unverified entries.

[TEST 3] Testing Manual Review Tool Operations...
   ✓ Test 3 Passed: Manual review tool approve, reject, flag, diversity assignment, and report generation verified.

[TEST 4] Testing Python Command Invocations from Project Root...
   ✓ Command 'python agricycle-cnn/src/dataset_loader.py' executed successfully.
   ✓ Command 'python agricycle-cnn/src/review_tool.py queue' executed successfully.
   ✓ Command 'python agricycle-cnn/src/review_tool.py report' executed successfully.
   ✓ Command 'python agricycle-cnn/src/train.py' executed successfully.
   ✓ Programmatic sys.path import pattern verified.

[TEST 5] Testing Final Data Integrity & Isolation...
   ✓ Test 5 Passed: All 41 images, splits, licences, and git isolation 100% verified.

======================================================================
🎉 ALL PHASE 4A.1 VERIFICATION TESTS PASSED SUCCESSFULLY!
======================================================================
```

---

## 5. Actual Dataset Counts & Inventory Matrix

```text
======================================================================
🌾 AGRICYCLE CNN DATASET AUDIT & INTEGRITY REPORT
======================================================================
Dataset Root Directory       : C:\Users\Primary\Desktop\mini proj\agricycle-cnn\dataset
Total Registered Images (Raw): 41
Active Split Images          : 26 (Train: 12, Val: 7, Test: 7)
----------------------------------------------------------------------
🚦 STRICT OPERATIONAL READINESS GATES:
   • PIPELINE_READY   : YES
   • TRAINING_READY   : NO (Requires >= 200 verified images/class in train, currently min=0)
   • DEPLOYMENT_READY : NO (Requires trained production model & test evaluation metrics)
----------------------------------------------------------------------
📋 GLOBAL VERIFICATION STATUS:
   • ✅ Verified Clean (Staged in Splits) :  26 images (63.4%)
   • ⚠️  Awaiting Review (Held in Raw)    :  11 images (26.8%)
   • ❌ Rejected (Excluded)              :   4 images  (9.8%)
----------------------------------------------------------------------
📜 LICENCE PROVENANCE AUDIT:
   • 🛡️  Verified Open Licence (Permitted) :  41 images
   • ⚠️  Unverified Licence (Restricted)  :   0 images
   • ❌ Incompatible / Rejected Licence   :   0 images
```

### 5.1 Category Audit & Target Matrix

| Category ID | AgriCycle Category | Verified | Review | Rejected | Target | Shortage to Target | Shortage to Training Gate ($\ge 200$) |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| 0 | `paddy_straw` | **1** | 2 | 1 | 350 | **-349** | -199 |
| 1 | `rice_husk` | **4** | 0 | 0 | 350 | **-346** | -196 |
| 2 | `sugarcane_bagasse` | **3** | 0 | 1 | 350 | **-347** | -197 |
| 3 | `coconut_husk` | **4** | 0 | 1 | 350 | **-346** | -196 |
| 4 | `wheat_straw` | **4** | 0 | 0 | 350 | **-346** | -196 |
| 5 | `groundnut_shells` | **0** | 4 | 0 | 350 | **-350** | -200 |
| 6 | `corn_stover` | **3** | 0 | 1 | 350 | **-347** | -197 |
| 7 | `areca_leaf` | **3** | 1 | 0 | 350 | **-347** | -197 |
| 8 | `cotton_stalk` | **0** | 4 | 0 | 350 | **-350** | -200 |
| 9 | `non_agricultural_waste`| **4** | 0 | 0 | 500 | **-496** | -196 |
| **TOTAL** | **10 Classes** | **26** | **11** | **4** | **3,650** | **-3,624** | **-1,974** |

### 5.2 Confirmed vs. Unconfirmed Diversity Breakdown

* **Human-Confirmed Diversity (26 Verified Images):**
  * *Distance:* Close-up: 11 | Medium-distance: 9 | Wide-distance: 6
  * *Setting:* Field: 12 | Storage: 7 | Processing: 7
* **Unconfirmed Diversity (15 Review / Rejected Images):**
  * *Distance:* Unspecified: 15
  * *Setting:* Unspecified: 15

---

## 6. Remaining Limitations & Next Steps

1. **Dataset Volume Shortage:** Total verified dataset is currently 26 images. Training remains strictly locked by `DatasetAuditor` until each category reaches at least 200 verified images.
2. **Review Queue Backlog:** 11 images remain in `NEEDS_REVIEW` in `dataset/raw/`. They require human visual confirmation before they can enter active splits.
3. **External Sourcing Strategy:** Bulk ingestion must proceed through `ingest_local_batch()` using verified open repositories (Kaggle Indian Crop Residue Dataset, Roboflow Universe, Mendeley Data). All imported batches will automatically enter the review queue as `UNVERIFIED_LICENSE` and `NEEDS_REVIEW` until human verification.
4. **Zero Main Application Modifications:** `git status` verifies that zero files outside `agricycle-cnn/` were created or modified.
