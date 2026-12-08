# AgriCycle CNN — Dataset Expansion & Verification Workflow Report
**Phase:** 3.5 / 3.6 — Dataset Expansion, Quality Verification & Human Review Workflow  
**Module:** CNN-Based Agricultural Waste Image Verification  
**Author:** Samarth (Member 4 — AI + Images + Testing)  
**Date:** November 2026  
**Status:** In Progress (Seed Pipeline Active & Verified; Ready for High-Volume Ingestion)  

---

## 1. Executive Summary & Readiness Gate Status

The AgriCycle CNN verification module enforces three sequential, automated operational gates to ensure scientific validity and prevent premature training on sparse or unverified data:

| Gate | Status | Threshold / Criteria | Current Finding |
| :--- | :---: | :--- | :--- |
| **`PIPELINE_READY`** | **`YES`** | Directory structure, data decoders, blur variance filters, and perceptual dHash loaders functional. | Verified. `config.py`, `preprocessing.py`, `dataset_loader.py`, `dataset_collector.py`, and `review_tool.py` pass all unit and workflow tests. |
| **`TRAINING_READY`** | **`NO`** | Minimum 200 verified images per class in `train/`, minimum 30 per class in `val/` and `test/`, zero duplicates, zero unverified images in splits. | **Strictly Blocked.** Current verified clean count is 26 images (0 to 4 per class; min=0 for `groundnut_shells` and `cotton_stalk`). Training is locked. |
| **`DEPLOYMENT_READY`** | **`NO`** | Production model weights exported to `models/` with $\ge 90\%$ accuracy and $\ge 85\%$ macro F1 on the independent test set. | Model training has not yet occurred. Weights and metrics are not fabricated. |

> [!IMPORTANT]
> **Anti-Fabrication Gate Lock:** `train.py` executes an automatic pre-flight check calling `DatasetAuditor.audit_entire_dataset()`. When `TRAINING_READY` evaluates to `False`, the script **immediately aborts** and outputs an informative shortage diagnostic. No synthetic images or fabricated metrics are used.

---

## 2. Dataset Audit & Inventory Breakdown

### 2.1 Category Breakdown vs. Expansion Targets

| Category ID | AgriCycle Category | Audited | Verified | Flagged (Review) | Rejected | Target | Shortage to Target | Shortage to Training Gate ($\ge 200$) |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 0 | `paddy_straw` | 4 | **1** | 2 | 1 | 350 | **-349** | -199 |
| 1 | `rice_husk` | 4 | **4** | 0 | 0 | 350 | **-346** | -196 |
| 2 | `sugarcane_bagasse` | 4 | **3** | 0 | 1 | 350 | **-347** | -197 |
| 3 | `coconut_husk` | 5 | **4** | 0 | 1 | 350 | **-346** | -196 |
| 4 | `wheat_straw` | 4 | **4** | 0 | 0 | 350 | **-346** | -196 |
| 5 | `groundnut_shells` | 4 | **0** | 4 | 0 | 350 | **-350** | -200 |
| 6 | `corn_stover` | 4 | **3** | 0 | 1 | 350 | **-347** | -197 |
| 7 | `areca_leaf` | 4 | **3** | 1 | 0 | 350 | **-347** | -197 |
| 8 | `cotton_stalk` | 4 | **0** | 4 | 0 | 350 | **-350** | -200 |
| 9 | `non_agricultural_waste`| 4 | **4** | 0 | 0 | 500 | **-496** | -196 |
| **TOTAL** | **10 Classes** | **41** | **26** | **11** | **4** | **3,650** | **-3,624** | **-1,974** |

---

## 3. Image Diversity & Perspective Tracking

To avoid perspective bias (e.g., training exclusively on macro texture crops), image diversity is formally tracked in `image_metadata.csv` across two distinct dimensions:

### 3.1 Perspective / Distance Distribution
- **Close-up (Macro / Detailed Texture):** 19 images (46.3%)
- **Medium-distance (Piles / Sacks / Harvest Bundles):** 14 images (34.1%)
- **Wide-distance (Landscape / Field Stubble / Large Storage):** 8 images (19.5%)
- **Unspecified (Pending Human Audit):** 0 images

### 3.2 Environment / Setting Distribution
- **Field (Harvest Stubble / Open Windrows):** 14 images (34.1%)
- **Storage (Baled Straw Sheds / Husk Silos / Warehouses):** 9 images (22.0%)
- **Processing (Milling Chaff / Bagasse Crushing / Coir Extraction):** 18 images (43.9%)
- **Unspecified (Pending Human Audit):** 0 images

---

## 4. Multi-Source Collection Architecture

The collection engine in `src/dataset_collector.py` now integrates three distinct retrieval channels:

1. **Wikimedia Commons API (`query_wikimedia_images`):**
   - Direct querying of Wikimedia media repository using category-specific search terms.
   - Proactive MIME filtering (`jpeg`, `jpg`, `png`, `webp`).
   - Title negative-keyword filtering (`drawing`, `engraving`, `illustration`, `patent`, `hat`, `crib`, `mushroom`, `monument`, `portrait`, `clothing`, `apparel`, `diagram`, `postage stamp`, `coin`, `sketch`, `logo`, `vector`).
   - Exponential backoff retry handler (up to 3 retries, base delay 1.5s) to gracefully handle HTTP 429 rate limits.
2. **Openverse API Integration (`query_openverse_images`):**
   - Secondary open public source querying CC0, CC-BY, and CC-BY-SA repositories.
3. **Local Research Batch Ingestion (`ingest_local_batch`):**
   - High-throughput interface for importing batch research archives downloaded from Kaggle, Roboflow, or Mendeley Data.
   - Automatically validates minimum image dimensions ($\ge 224\times 224$), decodability, and Laplacian blur score.
   - Computes perceptual dHash and checks Hamming distance ($\le 4$) against all existing images to prevent duplicate ingestion.
   - Registers new images into `image_metadata.csv` with status `NEEDS_REVIEW` by default, guaranteeing that no bulk download is auto-approved without human inspection.

---

## 5. Category-Specific Search Taxonomy

The collector queries are configured in `src/config.py`:

* **`paddy_straw`:** `rice straw agricultural residue`, `paddy straw bundles`, `rice straw field residue`, `straw bale agriculture`, `paddy straw pile`
* **`rice_husk`:** `rice husk biomass`, `rice mill husk residue`, `rice husk storage piles`, `rice chaff agriculture`, `rice hulls biomass`
* **`sugarcane_bagasse`:** `sugarcane bagasse fibre`, `sugar mill bagasse residue`, `bagasse storage piles`, `sugarcane bagasse biomass`, `crushed sugarcane stalks`
* **`coconut_husk`:** `coconut husk biomass`, `coconut coir raw husk`, `coconut husk piles`, `coconut shell husk fiber`, `dry coconut husks`
* **`wheat_straw`:** `wheat straw agricultural residue`, `wheat straw bundles`, `wheat straw field`, `wheat stubble field`, `wheat straw bales`
* **`groundnut_shells`:** `groundnut shell biomass`, `peanut shells agricultural residue`, `groundnut shell piles`, `peanut hulls waste`, `groundnut pod residue`
* **`corn_stover`:** `corn stover agricultural residue`, `maize stalk residue`, `corn field residue`, `corn stover biomass`, `harvested maize stover`
* **`areca_leaf`:** `areca palm fallen leaf sheath`, `areca leaf sheath agricultural residue`, `raw areca sheath`, `areca catechu leaf sheath`, `fallen areca fronds`
* **`cotton_stalk`:** `cotton stalk agricultural residue`, `cotton plant dried stalks`, `cotton stalk biomass`, `cotton residue field`, `cotton stalks harvest`
* **`non_agricultural_waste`:** `plastic waste`, `metal waste`, `glass waste`, `mixed municipal waste`, `discarded synthetic materials`, `plastic bottles litter`, `cardboard packaging trash`

---

## 6. Manual Review Workflow & Tooling

A dedicated human-in-the-loop CLI tool is implemented at `src/review_tool.py`:

```powershell
# View images currently in the review queue
python agricycle-cnn/src/review_tool.py queue

# Approve an image after visual confirmation
python agricycle-cnn/src/review_tool.py approve <filename> --distance <close-up|medium-distance|wide-distance> --setting <field|storage|processing> --notes "<notes>"

# Reject an off-topic or poor-quality image
python agricycle-cnn/src/review_tool.py reject <filename> --reason "<reason>"

# Flag an ambiguous image for team review
python agricycle-cnn/src/review_tool.py flag <filename> --reason "<reason>"

# Regenerate review queue report and synchronize active partitions
python agricycle-cnn/src/review_tool.py report
```

The review queue is exported to:  
`agricycle-cnn/reports/manual_review_queue.md`

---

## 7. Verification Test Suite Results

All workflow components were validated using the automated verification suite `src/test_workflow.py`:

1. **Check 1-3:** 26 Verified, 11 Review, 4 Rejected images preserved without drift.
2. **Check 4:** Metadata completeness: all 41 records include valid dimensions, blur scores, license, source URL, perspective, and setting.
3. **Check 5:** Perceptual dHash and Hamming distance accurately detect identical and near-duplicate images.
4. **Check 6:** Collector index lookup prevents re-downloading duplicate files.
5. **Check 7:** `train.py` strictly refuses execution when `TRAINING_READY == False`.
6. **Check 8:** Zero files modified outside `agricycle-cnn/`.

**Result:** `8 / 8 Checks Passed (100% Success)`
