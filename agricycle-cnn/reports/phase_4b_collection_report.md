# AgriCycle CNN Phase 4B: First Substantial Agricultural Waste Dataset Collection Report

**Document Version:** 1.0.0  
**Phase:** 4B — Real Agricultural Waste Image Dataset Collection  
**Module:** CNN-Based Waste Image Verification (AgriCycle)  
**Author:** Samarth (Member 4 — AI + Images + Testing)  
**Date:** 2026-11-28  

---

## 1. Executive Summary

In Phase 4B, the first substantial batch of authentic agricultural waste images was successfully collected, decodability-validated, deduplicated via perceptual dHash hashing, and logged into the AgriCycle dataset registry.

Following strict data integrity, anti-leakage, and provenance rules:
1. **Zero fabricated or synthetic images:** All images originate from genuine, publicly verifiable open-access platforms (Wikimedia Commons API and Openverse API).
2. **Strict Quarantining:** All **141 newly downloaded candidate images** immediately entered the `NEEDS_REVIEW` state and remain exclusively in `dataset/raw/`.
3. **Zero Split Leakage:** Active dataset partitions (`train/`, `validation/`, `test/`) strictly retain only the **26 previously verified images** (12 train, 7 validation, 7 test). No unreviewed candidate image was admitted into active training splits.
4. **Licence Verification Gate:** 169 images carry verified open licenses (`VERIFIED_OPEN_LICENSE`); 13 carry unverified license metadata (`UNVERIFIED_LICENSE`) and are locked against partition staging.
5. **Diversity Verification Gate:** Diversity tags for all new downloads default to `unspecified` with `diversity_verified = 'NO'`, ensuring unverified diversity cannot be counted as confirmed.
6. **Training Lock Enforced:** CNN training remains strictly locked (`TRAINING_READY: NO`).

---

## 2. Collection Volume & Category Breakdown

A total of **141 new candidate images** were successfully retrieved, audited, and registered, bringing the total dataset registry from 41 to **182 images**.

| Category | Previously Registered | New Candidate Images | Total Registered | Verified (Active Splits) | Needs Review (Quarantined) | Rejected (Corrupt/Off-Topic) | Phase Target | Shortage to Target |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `paddy_straw` | 4 | +15 | 19 | 1 | 17 | 1 | 350 | 349 |
| `rice_husk` | 4 | +15 | 19 | 4 | 15 | 0 | 350 | 346 |
| `sugarcane_bagasse` | 4 | +15 | 19 | 3 | 15 | 1 | 350 | 347 |
| `coconut_husk` | 5 | +10 | 15 | 4 | 10 | 1 | 350 | 346 |
| `wheat_straw` | 4 | +15 | 19 | 4 | 15 | 0 | 350 | 346 |
| `groundnut_shells` | 4 | +15 | 19 | 0 | 19 | 0 | 350 | 350 |
| `corn_stover` | 4 | +15 | 19 | 3 | 15 | 1 | 350 | 347 |
| `areca_leaf` | 4 | +11 | 15 | 3 | 12 | 0 | 350 | 347 |
| `cotton_stalk` | 4 | +15 | 19 | 0 | 19 | 0 | 350 | 350 |
| `non_agricultural_waste` | 4 | +15 | 19 | 4 | 15 | 0 | 500 | 496 |
| **TOTAL** | **41** | **+141** | **182** | **26** | **152** | **4** | **3,650** | **3,468** |

---

## 3. Provenance & Source Distribution

Every downloaded image is tracked in `dataset/image_metadata.csv` with its unique filename, source platform, source title, source URL, author/creator, licence name, licence URL, and licence verification status.

### 3.1 Platform Distribution

| Platform | Images | Percentage | Status |
| :--- | :---: | :---: | :--- |
| **Wikimedia Commons API** | 172 | 94.5% | Legitimate open media repository |
| **Openverse API** | 10 | 5.5% | Legitimate open-access public search |
| **TOTAL** | **182** | **100.0%** | All images from legitimate public APIs |

### 3.2 Licence Distribution & Compliance

| Licence Type | Count | Status | Access to Splits |
| :--- | :---: | :---: | :--- |
| `VERIFIED_OPEN_LICENSE` (CC0, CC BY 2.0-4.0, CC BY-SA 2.0-4.0, Public Domain) | 169 | Permitted | Eligible for splits **only upon human visual verification** |
| `UNVERIFIED_LICENSE` (Unspecified or third-party license URL) | 13 | Quarantined | **Strictly blocked** from entering active splits |
| `REJECTED_LICENSE` (Non-commercial or restrictive licenses) | 0 | Excluded | N/A |
| **TOTAL** | **182** | — | **100% compliant with AgriCycle security gates** |

---

## 4. Quality Audit & Automated Screening

During the Phase 4B batch collection process, multi-stage automated verification filters were executed in real time:

1. **Negative Keyword Screening:** Filtered out off-topic subjects (machinery without residue, tractors, combine harvesters, drawings, patent blueprints, dolls, manufactured plates/cups/cutlery, fashion apparel, and decorative arrangements).
2. **Decodability & Integrity Validation:** Every candidate was verified with Pillow (`Image.verify()` and `load_and_validate_image()`). All 141 saved candidates are valid, non-corrupted RGB images.
3. **Dimensional Checks:** Every image was validated against the minimum input dimension of $224 \times 224$. Any undersized or thumbnail image was automatically rejected.
4. **Blur Variance Evaluation:** Laplacian variance was computed for every image ($\ge 50.0$). Blur scores range from 378.47 to 7,010.83, confirming high visual clarity.
5. **Perceptual dHash Deduplication:** Perceptual 64-bit difference hashes (`dHash`) were generated for all images. Candidates within a Hamming distance $\le 4$ of any existing image were automatically identified and skipped. Across all 182 registered files, 0 duplicate pairs exist.

---

## 5. Diversity Tracking Breakdown

In accordance with Phase 4A.1 rules, diversity labels are strictly partitioned between human-confirmed diversity and unconfirmed diversity:

### A. Confirmed Diversity (26 Verified Images Only)
- **Distance / View:**
  - Close-up: 11 images (42.3%)
  - Medium-distance: 9 images (34.6%)
  - Wide-distance: 6 images (23.1%)
- **Setting / Environment:**
  - Field: 12 images (46.2%)
  - Storage: 7 images (26.9%)
  - Processing: 7 images (26.9%)

### B. Unconfirmed Diversity (156 Quarantined & Rejected Images)
- **Distance / View:** `unspecified` (156 images, 100%)
- **Setting / Environment:** `unspecified` (156 images, 100%)
- **Confirmed Flag:** `diversity_verified = 'NO'` (156 images, 100%)

---

## 6. Review Queue & Human-in-the-Loop Workflow

All 141 new candidates currently reside in the human review queue. The updated ledger has been regenerated at:
`agricycle-cnn/reports/manual_review_queue.md`

### How to Review and Approve Candidate Images:

The dedicated CLI review tool (`agricycle-cnn/src/review_tool.py`) allows interactive or command-line inspection and approval:

1. **Inspect Pending Queue:**
   ```powershell
   python agricycle-cnn/src/review_tool.py queue
   ```
   Or filter by specific category:
   ```powershell
   python agricycle-cnn/src/review_tool.py queue paddy_straw
   ```

2. **Approve a Verified Image:**
   When visual inspection confirms the image contains genuine agricultural waste, approve it with its diversity tags:
   ```powershell
   python agricycle-cnn/src/review_tool.py approve <filename> --distance medium-distance --setting field --notes "Verified raw field residue"
   ```
   *Note: Approval automatically promotes `verification_status` to `VERIFIED`, sets `diversity_verified = 'YES'`, and stages the image into active `train/`, `validation/`, or `test/` splits via `sync_splits_from_metadata()`.*

3. **Reject an Unsuitable Image:**
   If an image contains machinery, manufactured goods, or off-topic subjects:
   ```powershell
   python agricycle-cnn/src/review_tool.py reject <filename> --reason "Contains tractor with minimal residue"
   ```

4. **Regenerate Queue Report:**
   ```powershell
   python agricycle-cnn/src/review_tool.py report
   ```

---

## 7. Operational Readiness & Training Gate Status

| Gate | Status | Threshold / Requirement | Current State |
| :--- | :---: | :--- | :--- |
| **Pipeline Ready** | ✅ **YES** | Preprocessing, split synchronization, audit tools, and evaluation architecture functional | Operational and fully validated |
| **Training Ready** | ❌ **NO** | $\ge 200$ human-verified images per class in training partition | Minimum verified per class is 0 (cotton_stalk, groundnut_shells) to 4; total active images = 26 |
| **Deployment Ready** | ❌ **NO** | Trained production weights (`crop_residue_cnn.h5`) & test evaluation | Model training intentionally blocked |

Running `python agricycle-cnn/src/train.py` outputs:
```
❌ CANNOT START TRAINING: Dataset is not training-ready.
   • PIPELINE_READY   : YES
   • TRAINING_READY   : NO (Requires >= 200 images/class)
   • Total valid active images found : 26
   • Note: Training will not fabricate or simulate training metrics.
```

---

## 8. Verification Audit Commands

To reproduce and verify all checks independently from the workspace root (`C:\Users\Primary\Desktop\mini proj`):

```powershell
# 1. Run the comprehensive Phase 4B dataset audit:
python agricycle-cnn/src/audit_phase_4b.py

# 2. Run the dataset loader integrity and readiness check:
python agricycle-cnn/src/dataset_loader.py

# 3. Verify training lock is strictly active:
python agricycle-cnn/src/train.py

# 4. View the manual review queue:
python agricycle-cnn/src/review_tool.py queue

# 5. Regenerate the review queue report:
python agricycle-cnn/src/review_tool.py report

# 6. Run the Phase 4A.1 verification test suite (temporary record test):
python agricycle-cnn/src/test_phase_4a1.py
```
