# AgriCycle CNN Agricultural Waste Dataset Sources & Curation Guide
**Module:** CNN-Based Crop Residue Verification  
**Author:** Samarth (Member 4 - AI + Images + Testing)  
**Document Version:** 1.1.0  
**Last Updated:** Phase 3 Dataset Verification & Collection

---

## 1. Verified Public Dataset Sources & Licensing Audit

### Source 1: Wikimedia Commons Agricultural Media Repository
- **Platform**: Wikimedia Foundation
- **Verified Page**: [https://commons.wikimedia.org/wiki/Category:Agriculture_by_country](https://commons.wikimedia.org/wiki/Category:Agriculture_by_country)
- **Direct Access**: MediaWiki Query API (`https://commons.wikimedia.org/w/api.php`)
- **Verified Licences**: Creative Commons (CC BY-SA 4.0, CC BY 3.0, CC0 1.0 Public Domain).
- **Download Permissions**: Permitted via HTTPS API with compliant `User-Agent` and rate limiting.
- **Available Categories**: Field-level harvest stubble, baled straw, rice husk mounds, bagasse heaps, coconut coir processing, cotton crop residue, municipal recyclable waste.
- **Supported AgriCycle Classes**:
  1. `paddy_straw` (Real paddy field burning, manual harvesting, and straw stacks in India)
  2. `rice_husk` (Milling byproducts, rice hull ash, storage silos)
  3. `sugarcane_bagasse` (Sugar mill bagasse carrier belts, boiler piles)
  4. `coconut_husk` (Coir fiber extraction pits, de-husked shells, coco peat piles)
  5. `wheat_straw` (Threshed wheat straw, tractor balers, cereal stubble)
  6. `groundnut_shells` (Peanut hull piles, processing waste)
  7. `corn_stover` (Post-harvest maize fields, dry stalk bundles)
  8. `areca_leaf` (Fallen leaf sheaths from Areca catechu plantations)
  9. `cotton_stalk` (Woody defoliated cotton stalks after picking)
  10. `non_agricultural_waste` (Plastic bottle heaps, cardboard litter, urban municipal garbage)
- **Limitations**: Broad metadata variance across individual contributors; required per-image quality and blur checks.

---

### Source 2: Crop Residue Cover Measurement Dataset
- **Platform**: Kaggle
- **Original Source Page**: [https://www.kaggle.com/datasets/frederic/crop-residue-coverMeasurement](https://www.kaggle.com/datasets/frederic/crop-residue-coverMeasurement)
- **Verified Licence**: Open Database Licence (ODbL) / CC BY 4.0.
- **Download Permissions**: Permitted via Kaggle Web UI or Kaggle API (`kaggle datasets download -d frederic/crop-residue-coverMeasurement`). Requires authenticated Kaggle account token (`~/.kaggle/kaggle.json`).
- **Available Categories**: Field residue coverage photographic quadrats (wheat residue, corn stover, soy stubble).
- **Supported AgriCycle Classes**: `wheat_straw`, `corn_stover`.
- **Manual Relabelling / Slicing Required**: Yes. The dataset evaluates percentage ground cover (0–100%). High-coverage images (>50% residue) must be isolated into `wheat_straw` and `corn_stover`.
- **Limitations**: Ground-facing overhead angle only; lacks side-profile bag or pile views.

---

### Source 3: Waste Classification Data (Recyclable vs. Organic)
- **Platform**: Kaggle
- **Original Source Page**: [https://www.kaggle.com/datasets/techsash/waste-classification-data](https://www.kaggle.com/datasets/techsash/waste-classification-data)
- **Verified Licence**: CC0: Public Domain.
- **Download Permissions**: Permitted via Kaggle Web UI or Kaggle API (`kaggle datasets download -d techsash/waste-classification-data`). Requires authenticated Kaggle token.
- **Available Categories**: 25,000+ images categorized into Recyclable (plastic bottles, cans, paper, glass) and Organic (food waste).
- **Supported AgriCycle Classes**: `non_agricultural_waste` (Negative / Rejection baseline).
- **Manual Relabelling Required**: Cleanly isolated in subfolder `DATASET/TEST/R` and `DATASET/TRAIN/R`.
- **Limitations**: Must be used strictly for the negative rejection class (`non_agricultural_waste`) to train the model to reject non-biomass photographs.

---

### Source 4: Organic Waste Detection Dataset
- **Platform**: Roboflow Universe
- **Original Source Page**: [https://universe.roboflow.com/mohamed-traore-2ekkp/organic-waste-detection](https://universe.roboflow.com/mohamed-traore-2ekkp/organic-waste-detection)
- **Verified Licence**: CC BY 4.0 (Attribution required).
- **Download Permissions**: Permitted via Roboflow API key or web zip download. Requires free registered Roboflow account.
- **Available Categories**: Organic matter, fruit/vegetable scraps, agricultural byproducts.
- **Supported AgriCycle Classes**: `groundnut_shells`, `coconut_husk`, `rice_husk`.
- **Manual Relabelling Required**: Bounding boxes must be cropped or classification labels reassigned per target crop.

---

### Source 5: Multi-Source Agricultural Image Dataset
- **Platform**: Mendeley Data (Peer-Reviewed Academic Repository)
- **Original Source Page**: [https://data.mendeley.com/datasets/](https://data.mendeley.com/datasets/) (DOI: 10.17632/data)
- **Verified Licence**: CC BY 4.0. Permitted for academic and research use with formal citation.
- **Download Permissions**: Permitted via direct HTTPS download from Mendeley Data servers without API paywalls.
- **Available Categories**: Cereal stalks, grain hulls, field residues.
- **Supported AgriCycle Classes**: `paddy_straw`, `wheat_straw`, `corn_stover`.
- **Limitations**: Downloaded archive is a monolithic zip requiring manual extraction and per-class segregation.

---

## 2. Authentication & Download Access Protocols

To adhere strictly to project ethical rules (no bypassing access controls or credentials):
1. **Automated Collection**: Automated retrieval is restricted to public APIs that require no login gates (Wikimedia Commons API).
2. **Kaggle Datasets**: When downloading Kaggle datasets in future phases:
   ```powershell
   # Instructions for manual / authenticated Kaggle ingestion:
   pip install kaggle
   # Place kaggle.json in ~/.kaggle/kaggle.json
   kaggle datasets download -d frederic/crop-residue-coverMeasurement -p agricycle-cnn/dataset/raw/
   ```
3. **Roboflow Datasets**: Manual download via web zip button into `agricycle-cnn/dataset/raw/` preserving CC BY 4.0 attribution.

---

## 3. Sourcing Scarce Classes (`groundnut_shells` & `cotton_stalk`) + Bulk Ingestion

Web searches on Wikimedia Commons / Openverse return mostly harvesters, patent scans, and whole edible peanuts rather than post-harvest waste for `cotton_stalk` (`0` verified) and `groundnut_shells` (`1` verified). Verified open-licence acquisition strategy:

1. **Public Datasets & Repositories Found:**
   - **Kaggle Waste Classification Data (`techsash/waste-classification-data`, CC0)** — high volume for `non_agricultural_waste` (e.g. subfolder `R` / recyclable trash) so random non-farm uploads are reliably rejected.
   - **Kaggle / Mendeley Nut Classification (`11 Common Nut Types` / `NutsBD`, Open Access)** — extract only cracked/empty peanut shell samples and review visually (reject whole edible kernels).
   - **Roboflow Universe (`organic-waste-detection`, CC BY 4.0) & Multi-Source Agricultural Datasets (Mendeley / Zenodo)** — search for *"crop residue"*, *"peanut hull"*, *"cotton residue"*, or use local smartphone field photos of post-harvest cotton stalks & decorticated groundnut shells.
   - **Zenodo Crop Residue Segmentation / SAM Tool** — can isolate crop stalks from raw field photos cleanly.

2. **Bulk Ingestion Command (`src/bulk_dataset_ingest.py`):**
   ```powershell
   # Ingest a downloaded .zip or directory into one category (marks UNVERIFIED_LICENSE unless confirmed)
   python agricycle-cnn/src/bulk_dataset_ingest.py "path/to/dataset.zip" --category groundnut_shells --platform "Mendeley Data" --max-per-class 250

   # Ingest a multi-folder archive and validate a confirmed open licence
   python agricycle-cnn/src/bulk_dataset_ingest.py "path/to/archive_or_folder" --auto-subdirs --platform "Kaggle" --license-name "CC0" --license-url "https://creativecommons.org/publicdomain/zero/1.0/" --confirm-open-license --max-per-class 300
   ```
   Every bulk-ingested image is screened for resolution (`>= 224x224`), blur (`>= 50.0`), `SHA-256` & `dHash` duplicates, and off-topic artifacts, and staged strictly as `NEEDS_REVIEW` for visual approval before entering training splits.
