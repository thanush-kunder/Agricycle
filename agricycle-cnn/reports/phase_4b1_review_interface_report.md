# AgriCycle CNN Phase 4B.1: Visual Dataset Review System & Data Splitting Safety Report

**Document Version:** 1.0.0  
**Phase:** 4B.1 — Visual Dataset Review System & Leakage-Proof Splitting Architecture  
**Module:** CNN-Based Waste Image Verification (AgriCycle)  
**Author:** Samarth (Member 4 — AI + Images + Testing)  
**Date:** 2026-11-28  

---

## 1. Executive Summary

Phase 4B.1 establishes a visual review and human-in-the-loop audit system for the AgriCycle agricultural waste dataset. With 141 new candidate images collected in Phase 4B (bringing the total dataset registry to 182 images), manual inspection and category validation are now supported by visual contact sheets and an interactive local review studio.

Key achievements in this phase:
1. **Visual Contact Sheets:** Self-contained, responsive HTML contact sheets generated for all 10 agricultural waste categories plus a master overview gallery index.
2. **Interactive Local Review Studio:** A zero-dependency Python HTTP server (`http://localhost:8050/`) supporting full-resolution image inspection, zoom, category validation guidelines, keyboard shortcuts, and real-time decision logging.
3. **Licence Security Gate:** Strict enforcement preventing approval of images with `UNVERIFIED_LICENSE` into active dataset partitions.
4. **Data Splitting Safety (Task 5):** Hardened split synchronization with cluster-aware partitioning. Images sharing near-duplicate perceptual hashes (dHash Hamming distance $\le 8$) or originating from the same capture photoshoot are clustered together and guaranteed to remain in the *same* split partition, preventing train/test data leakage.
5. **Zero Data Disruption:** All existing 26 verified, 152 review, and 4 rejected records remain strictly preserved. Active splits strictly retain only the 26 verified images (12 train, 7 validation, 7 test).
6. **100% Test Pass Rate:** All 6 test suites in `agricycle-cnn/src/test_phase_4b1.py` passed cleanly.

---

## 2. Files Created & Modified

### 2.1 New Modules & Interfaces
- **`agricycle-cnn/src/contact_sheet_generator.py`**: Reads `image_metadata.csv` and renders self-contained, responsive HTML visual contact sheets for each category and the master gallery index. Includes visual identification indicators and negative rejection rules for every category.
- **`agricycle-cnn/src/review_server.py`**: Zero-dependency local web server built with Python's standard `http.server`. Serves the interactive review dashboard, image files, contact sheets, and handles review decision API endpoints (`POST /api/review`).
- **`agricycle-cnn/src/test_phase_4b1.py`**: Comprehensive verification test suite covering contact sheet generation, display schemas, review actions, licence restrictions, cluster-aware split safety, and metadata integrity.

### 2.2 Generated Contact Sheets
- **`agricycle-cnn/reports/contact_sheets/index.html`**: Master gallery index with category cards, review progress bars, and status counts.
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_paddy_straw.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_rice_husk.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_sugarcane_bagasse.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_coconut_husk.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_wheat_straw.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_groundnut_shells.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_corn_stover.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_areca_leaf.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_cotton_stalk.html`**
- **`agricycle-cnn/reports/contact_sheets/contact_sheet_non_agricultural_waste.html`**

### 2.3 Hardened Core Modules
- **`agricycle-cnn/src/dataset_collector.py`**:
  - Added `cluster_images_by_provenance()` to group images by perceptual dHash distance ($\le 8$) and capture provenance.
  - Updated `sync_splits_from_metadata()` to allocate clusters as indivisible units across partitions, guaranteeing near-duplicates never cross train/validation/test boundaries.

---

## 3. How to Launch and Use the Visual Review Interface

### 3.1 Launching the Interactive Review Studio (Recommended)

From the project root (`c:\Users\Primary\Desktop\mini proj`):
```powershell
python agricycle-cnn/src/review_server.py
```
Open your browser to:
**`http://localhost:8050/`**

*(To run on a different port, pass the port number: `python agricycle-cnn/src/review_server.py 8080`)*

### 3.2 Offline Contact Sheet Browsing (No Server Required)

The generated contact sheets are completely self-contained static HTML documents. Open the master gallery directly in any browser:
```powershell
# Open master index in your default browser:
Start-Process "agricycle-cnn/reports/contact_sheets/index.html"
```

---

## 4. Inspection, Category Validation & Review Operations

### 4.1 Image Inspection Features
- **Central High-Resolution Viewport:** Displays the selected image with click-to-zoom magnification.
- **Filmstrip Navigator:** Displays thumbnails of all filtered images with colored status dots (green = verified, amber = needs review, red = rejected).
- **Navigation Controls:** Arrow buttons (`←`, `→`), filmstrip clicks, or keyboard arrow keys.
- **Category Validation Guide:** Prominently displays the category title, target biomass description, positive indicators, and strict rejection rules (e.g., rejecting manufactured plates, machinery without residue, drawings, or standing green crops).
- **Technical Metadata Display:** Shows exact pixel resolution ($W \times H$), Laplacian blur variance score, source platform, author/artist, and licence name.

### 4.2 Review Decisions (Approve, Reject, Flag)

1. **Approve Image (A):**
   - Requires confirming **Distance Perspective** (`close-up`, `medium-distance`, `wide-distance`).
   - Requires confirming **Environment Setting** (`field`, `storage`, `processing`).
   - Optional: Add specific auditor observations in the notes box.
   - Click **Approve Image (A)** or press `A` on your keyboard.
   - **Licence Security Gate:** If an image carries `UNVERIFIED_LICENSE`, the Approve button is disabled and an alert banner is displayed:
     > ⛔ *Approval Blocked: This image has an UNVERIFIED_LICENSE. It cannot be approved into active splits until licence provenance is confirmed.*
   - **Split Allocation:** Approving a valid image immediately stages it into the active train, validation, or test partition following cluster-safe reproducible rules.

2. **Reject Image (R):**
   - Click **Reject (R)** or press `R`.
   - The image status updates to `REJECTED`, and the file is guaranteed purged from active partitions.

3. **Flag / Skip Image (F):**
   - Click **Flag / Skip (F)** or press `F` to retain the image in the review queue with auditor notes for team discussion.

### 4.3 Keyboard Shortcuts
| Key | Action |
| :---: | :--- |
| `→` or `]` | Next Image |
| `←` or `[` | Previous Image |
| `A` | Approve Image (if open licence) |
| `R` | Reject Image |
| `F` | Flag for further review |
| `1` | Select Close-up distance |
| `2` | Select Medium distance |
| `3` | Select Wide distance |
| `4` | Select Field setting |
| `5` | Select Storage setting |
| `6` | Select Processing setting |

### 4.4 Regenerating Contact Sheets
- From the web interface: Click **Refresh Sheets** in the top navigation bar.
- From CLI:
  ```powershell
  python agricycle-cnn/src/contact_sheet_generator.py
  ```

---

## 5. Data Splitting Safety & Leakage Prevention (Task 5)

To ensure academic and deployment integrity, the dataset splitting mechanism has been hardened against data leakage:

### 5.1 Perceptual Near-Duplicate Clustering
- Raw images are audited with 64-bit difference hashing (`dHash`).
- Images within a Hamming distance $\le 8$ (indicating crops, rotations, brightness adjustments, or consecutive burst shots of the same scene) are joined into a single connected component cluster.
- Images sharing identical external photoshoot capture identifiers are merged into the same cluster.

### 5.2 Cluster-Aware Partitioning
- Entire clusters are allocated to partitions as indivisible units.
- Shuffling uses a fixed seed (`RANDOM_SEED = 42`) for 100% reproducibility.
- If a cluster is placed in `train`, none of its constituent images or near-duplicates can appear in `validation` or `test`.
- Evaluation on the test partition is guaranteed free from near-duplicate memory effects.

---

## 6. Verification Test Suite Results

The full test suite (`agricycle-cnn/src/test_phase_4b1.py`) was executed:

```powershell
python agricycle-cnn/src/test_phase_4b1.py
```

### Summary of Results:
1. **[TEST 1] Contact Sheet Generation:** PASS (all 10 category sheets and master index generated, verified $> 25$ KB each).
2. **[TEST 2] Metadata & Image Display Integrity:** PASS (all 182 entries validated against schema with valid fields).
3. **[TEST 3] Review Operations (Approve, Reject, Flag):** PASS (temporary test records approved, staged to splits, and purged on rejection).
4. **[TEST 4] Licence Security Gate:** PASS (unverified licence images strictly blocked from approval and split staging).
5. **[TEST 5] Data Splitting Safety & Near-Duplicate Clustering:** PASS (near-duplicates clustered together and isolated from crossing splits).
6. **[TEST 6] Dataset Integrity & Clean Isolation:** PASS (all 182 records preserved: 26 verified, 152 review, 4 rejected; splits intact at 12 train, 7 val, 7 test).

---

## 7. Current Dataset Status & Remaining Limitations

| Metric | Count | Status |
| :--- | :---: | :--- |
| **Total Registered Images** | 182 | Documented in `image_metadata.csv` |
| **Human-Verified Images** | 26 | Staged in active partitions (12 train, 7 val, 7 test) |
| **Images Awaiting Review** | 152 | Quarantined in `dataset/raw/` |
| **Rejected Images** | 4 | Excluded from partitions |
| **Verified Open Licences** | 169 | CC0, CC BY, CC BY-SA, Public Domain |
| **Unverified Licences** | 13 | Quarantined against partition admission |

### Operational Readiness Gates:
- **`PIPELINE_READY`**: ✅ **YES**
- **`TRAINING_READY`**: ❌ **NO** (Requires $\ge 200$ human-verified images per class in training; currently 0–4 per class)
- **`DEPLOYMENT_READY`**: ❌ **NO** (Model training intentionally locked)

### Next Steps:
1. Conduct human review sessions using the local studio (`python agricycle-cnn/src/review_server.py`) or CLI (`python agricycle-cnn/src/review_tool.py`) to visually audit the 152 candidate images.
2. Promote verified candidates with diversity tags to expand the active partitions toward the 200 images/class training threshold.
