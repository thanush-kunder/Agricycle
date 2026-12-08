# AgriCycle CNN — Dataset Expansion, Quality Screening & Training Readiness Report

**Audit & Verification Date:** 2026-12-01  
**Project Scope:** `agricycle-cnn/` (10-class post-harvest agricultural residue & municipal waste dataset for MobileNetV2 transfer learning)  
**Model Training Gate:** `TRAINING_READY: NO` (Model training remains **LOCKED**)

---

## 1. Initial Baseline Dataset Status (Phase 1 Audit)

Prior to expanding the dataset or modifying pipeline modules, a complete audit of `dataset/image_metadata.csv`, `dataset/raw/`, `dataset/train/`, `dataset/validation/`, and `dataset/test/` established the following baseline:

| Metric | Baseline Count | Notes |
| --- | ---: | --- |
| Registered metadata records | 182 | Stored in `dataset/image_metadata.csv` |
| Physical image files in `dataset/raw/` | 181 | `coconut_husk_002_corrupt.jpg` is a historical `REJECTED` corrupt entry missing from disk |
| Verified clean (staged in splits) | 26 | `train`: 12, `validation`: 7, `test`: 7 |
| Pending human review (`NEEDS_REVIEW`) | 139 | Held in `raw/`, excluded from active splits |
| Rejected (`REJECTED`) | 17 | Historical rejections preserved (including 13 in `groundnut_shells`) |
| Verified open licences (`VERIFIED_OPEN_LICENSE`) | 169 | Commercial/modification safe open licences |
| Unverified licences (`UNVERIFIED_LICENSE`) | 13 | Strictly blocked from training/approval |
| Cross-split / active duplicate leakage | 0 | Zero leakage across train/validation/test |
| Corrupted files in active splits | 0 | Clean active partitions |
| Readiness (`PIPELINE_READY` / `TRAINING_READY`) | `YES` / `NO` | Minimum per-class verified threshold is 200 train, 30 val, 30 test |

### Baseline Code & Pipeline Gaps Found
1. **Unverified Licence Defaults**: `query_wikimedia_images` and `query_openverse_images` fell back to default open-licence strings (`"CC-BY-SA-4.0"` / `"CC-BY"`) when API licence fields were absent, and `evaluate_license_status` accepted short codes without verifying the licence URL domain.
2. **Incomplete Provenance Schema**: `image_metadata.csv` lacked structured columns for `source_id`, `author`, `sha256`, `dhash`, `downloaded_at`, `decision_source`, `confidence_level`, and `rejection_reason`.
3. **Heuristic Over-Trust**: `category_verifier.py` could assign `HIGH` confidence solely from visual color/texture affinity without metadata corroboration or cross-category ambiguity checks.
4. **Auditor Coverage**: `DatasetAuditor` checked `dHash` exact equality across splits but did not check `SHA-256`, perceptual near-duplicates (`dHash <= 4`) across splits/categories, or full CSV-vs-disk reconciliation.

---

## 2. Pipeline Improvements Implemented (Phases 2–5)

All modifications were restricted strictly inside `agricycle-cnn/`:

- **[src/config.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/config.py)**:
  - Expanded `METADATA_FIELDNAMES` with `source_id`, `author`, `sha256`, `dhash`, `downloaded_at`, `decision_source`, `confidence_level`, and `rejection_reason`.
  - Added `CANONICAL_OPEN_LICENSE_URLS` and refined `CATEGORY_SEARCH_QUERIES` (e.g., targeting empty/discarded shells for `groundnut_shells`).
- **[src/automated_filter.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/automated_filter.py)**:
  - Added `compute_sha256()`.
  - Expanded `detect_illustration_or_diagram()` to catch UI screenshots, flat header bars, documents, plots, and charts.
  - Expanded `detect_machinery_or_manufactured()` with word-boundary matching across all non-municipal agricultural residue categories (blocking consumer goods, packaging, and equipment).
- **[src/category_verifier.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/category_verifier.py)**:
  - Added `CATEGORY_RELEVANCE_TERMS`, `SIMILAR_BIOMASS_CONFUSION_PAIRS`, and `assess_category_relevance_and_ambiguity()`.
  - Integrated exact `SHA-256` and `dHash <= 4` duplicate rejection (plus `dHash <= 7` visual similarity warnings).
  - Enforced strict policy: heuristic color/texture affinity **never** produces `HIGH` confidence alone; ambiguous or uncorroborated items are routed to `MEDIUM` (`NEEDS_HUMAN_REVIEW`).
  - Updated `evaluate_entire_dataset()` to prioritize verified anchors and detect cross-category collisions without modifying historical human decisions.
- **[src/dataset_collector.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/dataset_collector.py)**:
  - Removed all fake licence defaults; enforced strict `evaluate_license_status()` **before** downloading any candidate image.
  - Added `reconcile_and_backfill_metadata()` to migrate all 182 historical rows to the expanded schema (backfilling `sha256`, `dhash`, `author`, `decision_source`) while preserving 100% of historical human decisions.
  - Updated `collect_dataset()` to sort categories by largest verified shortage, enforce per-author concentration caps (`max_per_author_per_category=3`), maintain `.collector_skipped_urls.json` idempotency, deduplicate via URL/`source_id`/`SHA-256`/`dHash <= 4` across all categories, and screen every new download through Phase 3 `verify_image_candidate()` while keeping valid candidates as `NEEDS_REVIEW`.
  - Enhanced `cluster_images_by_provenance()` with `SHA-256`, `dHash <= 8`, base URL series, and author+title clustering to prevent split leakage.
- **[src/dataset_loader.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/dataset_loader.py)**:
  - Updated `DatasetAuditor` to check exact `SHA-256` and `dHash <= 4` duplicates both within and across splits as well as across active categories in `raw/`.
  - Added `metadata_reconciliation` tracking (`missing_active_files`, `historical_rejected_missing`, `unregistered_raw_files`, `physical_raw_count`) and included them in the strict `TRAINING_READY` gate.
- **[src/review_server.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/review_server.py)** & **[src/review_tool.py](file:///c:/Users/Primary/Desktop/mini%20proj/agricycle-cnn/src/review_tool.py)**:
  - Added UI duplicate warnings, rejection reason display, `source_id`, `downloaded_at`, clickable original source URL, `Uncertain Queue` filter, and category-specific contact sheet links.
  - Protected `/api/batch_review` server-side so batch operations never alter existing `VERIFIED`/`REJECTED` human decisions, and batch approval strictly requires `NEEDS_REVIEW` + `HIGH` confidence + `VERIFIED_OPEN_LICENSE`.

---

## 3. Dataset Expansion Results (New Candidates Collected)

Automated collection batches were executed against **Wikimedia Commons** and **Openverse** with strict pre-download open-licence validation, quality filtering, and zero auto-approval:

- **Newly collected valid candidate images:** **41**
  - **Openverse:** 21 images
  - **Wikimedia Commons:** 20 images
- **Human verification preservation:** All **26** baseline `VERIFIED` and **17** baseline `REJECTED` records remain completely untouched.
- **Verification status of new downloads:** All **41** newly downloaded images are staged in `dataset/raw/` with `verification_status = NEEDS_REVIEW`, `license_status = VERIFIED_OPEN_LICENSE`, full `sha256`/`dhash`, `author`, `source_id`, and `downloaded_at`.
- **Total dataset inventory after expansion:** **223** registered rows (`222` physical files in `raw/` + `1` historical missing corrupt rejection `coconut_husk_002_corrupt.jpg`).

### Summary by Status & Screening Triage (223 Registered Images)
- **Human/Registry Status (`image_metadata.csv`):**
  - `VERIFIED` (Active Splits): **26** (`train`: 12, `validation`: 7, `test`: 7)
  - `NEEDS_REVIEW` (Awaiting Review): **180** (`139` baseline + `41` new)
  - `REJECTED` (Excluded): **17** (historical)
- **Automated Verification Screening (`category_verifier.py` across all 223 records):**
  - `HIGH` (Shortlisted for approval): **69**
  - `MEDIUM` (Uncertain queue / human review): **106**
  - `LOW` (Flagged / auto-reject recommended): **48** (`ILLUSTRATION_OR_DIAGRAM`: 40, `MACHINERY_OR_MANUFACTURED`: 5, `LIVING_GREEN_CROP`: 2, `CORRUPT_OR_UNDERSIZED`: 1)

---

## 4. Category-Wise Progress & Remaining Shortages

The minimum verified-image threshold remains strictly locked at **200 verified training images per class** (`MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING = 200`), alongside **30 validation** and **30 test** images (`TARGET_CLASS_IMAGES` = `350` for crop categories, `500` for `non_agricultural_waste`).

| Category | Baseline Verified | New Collected | Total Registered | Current Verified | Pending Review | Rejected | Auto Triage (H / M / L) | Target | Shortage vs Target | Shortage vs 200 Train Min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | ---: | ---: |
| `paddy_straw` | 1 | +8 | 27 | 1 | 25 | 1 | 11 / 12 / 4 | 350 | 349 | 199 |
| `rice_husk` | 4 | +4 | 23 | 4 | 19 | 0 | 10 / 11 / 2 | 350 | 346 | 196 |
| `sugarcane_bagasse` | 3 | +6 | 25 | 3 | 21 | 1 | 6 / 19 / 0 | 350 | 347 | 197 |
| `coconut_husk` | 4 | +4 | 19 | 4 | 14 | 1 | 3 / 12 / 4 | 350 | 346 | 196 |
| `wheat_straw` | 4 | +2 | 21 | 4 | 17 | 0 | 3 / 1 / 17 | 350 | 346 | 196 |
| `groundnut_shells` | 0 | +7 | 26 | 0 | 13 | 13 | 8 / 13 / 5 | 350 | 350 | 200 |
| `corn_stover` | 3 | +2 | 21 | 3 | 17 | 1 | 3 / 11 / 7 | 350 | 347 | 197 |
| `areca_leaf` | 3 | +2 | 17 | 3 | 14 | 0 | 3 / 13 / 1 | 350 | 347 | 197 |
| `cotton_stalk` | 0 | +2 | 21 | 0 | 21 | 0 | 1 / 13 / 7 | 350 | 350 | 200 |
| `non_agricultural_waste` | 4 | +4 | 23 | 4 | 19 | 0 | 21 / 1 / 1 | 500 | 496 | 196 |
| **Total** | **26** | **+41** | **223** | **26** | **180** | **17** | **69 / 106 / 48** | **3,650** | **3,624** | **1,974** |

---

## 5. Licence Compliance, Duplicate & Leakage Checks

### Licence Breakdown
- **`VERIFIED_OPEN_LICENSE`:** **210** images (`169` baseline + `41` newly collected)
  - New additions breakdown: `CC0` (9), `CC BY-SA 3.0` (8), `CC BY-SA 4.0` (7), `BY-SA` (7), `BY` (5), `CC BY 2.0` (3), `CC BY-SA 2.0` (1), `Public domain` (1)
- **`UNVERIFIED_LICENSE`:** **13** historical baseline images (strictly blocked from training splits and approval controls)
- **`REJECTED_LICENSE`:** **0** images

### Duplicate, Leakage & Disk Integrity Checks (`DatasetAuditor`)
- **Cross-split duplicates (`SHA-256` & `dHash <= 4`):** **0**
- **Cross-category active duplicates (`SHA-256` & `dHash <= 4`):** **0**
- **Unverified images in active splits:** **0**
- **Unverified-licence images in active splits:** **0**
- **Corrupted images in active splits:** **0**
- **Metadata vs disk reconciliation:** **222** physical raw files, **0** missing active files, **0** unregistered raw files, **1** historical rejected corrupt row preserved (`coconut_husk_002_corrupt.jpg`).

---

## 6. Consolidated Test Results (Phase 7)

All automated test suites were executed after the final code and dataset edits with zero failures:

1. **`test_dataset_pipeline_consolidated.py`** — **11/11 tests passed (`OK`)**:
   - Wikimedia Commons & Openverse response parsing & licence pre-filtering
   - Metadata schema & hash completeness across all 223 rows
   - Strict open-licence validation (rejects unknown, empty, URL-less, `-NC`, `-ND`)
   - Corrupt byte-stream decoding rejection
   - Quality, screenshot/illustration, machinery, manufactured product, & living green crop rejection
   - Exact `SHA-256` and perceptual `dHash <= 4` duplicate rejection across categories
   - Category verification: visual heuristics alone and mixed/ambiguous descriptions route to `MEDIUM` (`NEEDS_HUMAN_REVIEW`)
   - Historical human review preservation (`26` `VERIFIED`, `17` `REJECTED`)
   - Provenance clustering and split leakage checks
   - `DatasetAuditor` reconciliation & strict threshold checks
   - Training lock verification (`TRAINING_READY == False` and `train.py` aborts cleanly)
2. **`test_automated_verification.py`** — **All benchmark & integrity tests passed** (`0.00%` false-approval rate across synthetic test fixtures, batch/undo audit trail verified, 223 records with 26 verified & 17 rejected intact).
3. **`test_phase_4b1.py`** — **All 6 Phase 4B.1 UI, contact sheet, licence gate & split safety tests passed**.

---

## 7. Training Readiness Declaration

- `PIPELINE_READY: YES`
- **`TRAINING_READY: NO`**
- `DEPLOYMENT_READY: NO`

Every category currently remains well below the required `>= 200` verified training images (`min = 0` in `groundnut_shells` and `cotton_stalk`, `max = 4` verified) as well as the `30` validation / `30` test per-class requirements. Model training remains **strictly locked** until sufficient candidates are collected, human-reviewed in Review Studio / Visual Contact Sheets, and staged cleanly via `sync_splits_from_metadata()`.
