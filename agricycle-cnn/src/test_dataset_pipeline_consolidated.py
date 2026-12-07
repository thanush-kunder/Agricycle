"""
Consolidated 11-Point Dataset Pipeline Test Suite for AgriCycle CNN.
Tests:
1. Collection from available sources (Wikimedia Commons & Openverse response parsing & pipeline wiring)
2. Metadata completeness (all METADATA_FIELDNAMES present on real CSV & newly collected records)
3. Licence validation (strict open-licence enforcement, unknown/NC/ND/URL-less rejection before download)
4. Image decoding (valid vs corrupted byte streams)
5. Quality filtering (undersized, blurry, illustration/screenshot, machinery/manufactured, living green crops)
6. Duplicate detection (exact SHA-256 & perceptual dHash <= 4 within and across categories)
7. Category verification (heuristics never auto-approve; ambiguous materials -> NEEDS_REVIEW; corroborated high-quality -> HIGH)
8. Human-review preservation (26 VERIFIED & 17 REJECTED historical decisions preserved untouched)
9. Split integrity (cluster_images_by_provenance, zero cross-split leakage, zero cross-category active duplicates)
10. Dataset loader readiness (DatasetAuditor reconciliation & strict thresholds)
11. Training lock (TRAINING_READY == False and train.py aborts cleanly without starting training)

Note: Uses controlled synthetic/mocked fixtures in temporary directories for mutating tests;
never mutates real human review decisions.
"""

import io
import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
from PIL import Image

_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

import config
import preprocessing
import automated_filter
import category_verifier
import dataset_collector
import dataset_loader
import train


def _make_textured_image(width: int = 320, height: int = 320, base_rgb=(175, 138, 72), seed: int = 42) -> Image.Image:
    """Creates a natural-looking high-texture photographic test image."""
    rng = np.random.default_rng(seed)
    arr = np.zeros((height, width, 3), dtype=np.uint8)
    for c in range(3):
        noise = rng.normal(0, 26, (height, width))
        # Add linear fiber streaks for realistic straw/biomass texture
        streaks = np.sin(np.linspace(0, 24 * np.pi, width))[None, :] * 18.0
        vals = np.clip(base_rgb[c] + noise + streaks, 0, 255).astype(np.uint8)
        arr[:, :, c] = vals
    return Image.fromarray(arr, mode="RGB")


class _MockHTTPResponse:
    def __init__(self, payload_bytes: bytes):
        self._data = payload_bytes

    def read(self, n: int = -1) -> bytes:
        if n is None or n < 0:
            return self._data
        return self._data[:n]

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        return False


class ConsolidatedDatasetPipelineTests(unittest.TestCase):
    """Comprehensive 11-point verification of dataset collection, screening, review, and auditing."""

    def test_01_collection_from_available_sources(self):
        """1. Collection from Wikimedia Commons & Openverse API parsers + isolated pipeline run."""
        wiki_payload = {
            "query": {
                "pages": {
                    "101": {
                        "title": "File:Groundnut_shells_pile_India.jpg",
                        "imageinfo": [{
                            "mime": "image/jpeg",
                            "url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Groundnut_shells_pile_India.jpg",
                            "size": 52000,
                            "width": 800,
                            "height": 600,
                            "extmetadata": {
                                "LicenseShortName": {"value": "CC BY-SA 4.0"},
                                "LicenseUrl": {"value": "https://creativecommons.org/licenses/by-sa/4.0"},
                                "Artist": {"value": "<span>Rajesh Kumar</span>"},
                            },
                        }],
                    },
                    "102": {
                        "title": "File:Unknown_license_groundnut.jpg",
                        "imageinfo": [{
                            "mime": "image/jpeg",
                            "url": "https://upload.wikimedia.org/wikipedia/commons/b/bc/Unknown_license_groundnut.jpg",
                            "size": 42000,
                            "width": 800,
                            "height": 600,
                            "extmetadata": {},
                        }],
                    },
                }
            }
        }
        ov_payload = {
            "results": [
                {
                    "id": "ov-uuid-999",
                    "title": "Cotton stalk residue field heap",
                    "url": "https://example.org/cotton_stalk_field.jpg",
                    "filesize": 64000,
                    "width": 1024,
                    "height": 768,
                    "license": "by",
                    "license_url": "https://creativecommons.org/licenses/by/4.0/",
                    "creator": "Agri Research Group",
                },
                {
                    "id": "ov-uuid-nc",
                    "title": "Cotton stalk non-commercial photo",
                    "url": "https://example.org/cotton_nc.jpg",
                    "filesize": 64000,
                    "width": 1024,
                    "height": 768,
                    "license": "by-nc",
                    "license_url": "https://creativecommons.org/licenses/by-nc/4.0/",
                    "creator": "Blocked Author",
                },
            ]
        }

        with patch("urllib.request.urlopen", return_value=_MockHTTPResponse(json.dumps(wiki_payload).encode("utf-8"))):
            wiki_res = dataset_collector.query_wikimedia_images("groundnut shells", limit=5)
        self.assertEqual(len(wiki_res), 1)
        self.assertEqual(wiki_res[0]["source_id"], "wikimedia:101")
        self.assertEqual(wiki_res[0]["artist"], "Rajesh Kumar")

        with patch("urllib.request.urlopen", return_value=_MockHTTPResponse(json.dumps(ov_payload).encode("utf-8"))):
            ov_res = dataset_collector.query_openverse_images("cotton stalk", limit=5)
        self.assertEqual(len(ov_res), 1)
        self.assertEqual(ov_res[0]["source_id"], "openverse:ov-uuid-999")
        self.assertEqual(ov_res[0]["license"], "BY")

    def test_02_metadata_completeness(self):
        """2. Metadata completeness check on live dataset/image_metadata.csv schema & provenance."""
        self.assertTrue(config.METADATA_FILE.exists(), "image_metadata.csv missing")
        with open(config.METADATA_FILE, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            headers = reader.fieldnames or []
            rows = list(reader)

        for required_col in config.METADATA_FIELDNAMES:
            self.assertIn(required_col, headers, f"Missing schema column: {required_col}")

        self.assertGreaterEqual(len(rows), 182)
        for row in rows:
            self.assertTrue(row.get("filename"))
            self.assertIn(row.get("category"), config.CATEGORIES)
            self.assertIn(row.get("verification_status"), {"VERIFIED", "NEEDS_REVIEW", "REJECTED"})
            self.assertIn(row.get("license_status"), config.VALID_LICENSE_STATUSES)
            # Non-missing images must have sha256 & dhash backfilled
            img_path = config.DATASET_DIR / row["rel_path"]
            if img_path.exists():
                self.assertEqual(len(row.get("sha256", "")), 64, f"Missing sha256 for {row['filename']}")
                self.assertEqual(len(row.get("dhash", "")), 16, f"Missing dhash for {row['filename']}")

    def test_03_licence_validation(self):
        """3. Unknown, empty, URL-less, NC, and ND licences must never pass as VERIFIED_OPEN_LICENSE."""
        eval_lic = dataset_collector.evaluate_license_status
        self.assertEqual(eval_lic("", ""), "UNVERIFIED_LICENSE")
        self.assertEqual(eval_lic("Unknown", "https://creativecommons.org/licenses/by/4.0/"), "UNVERIFIED_LICENSE")
        self.assertEqual(eval_lic("CC-BY-SA-4.0", ""), "UNVERIFIED_LICENSE")
        self.assertEqual(eval_lic("CC-BY-SA-4.0", "https://creativecommons.org/licenses/"), "UNVERIFIED_LICENSE")
        self.assertEqual(eval_lic("BY", "https://malicious.example.com/fake"), "UNVERIFIED_LICENSE")
        self.assertEqual(eval_lic("CC-BY-NC-4.0", "https://creativecommons.org/licenses/by-nc/4.0/"), "REJECTED_LICENSE")
        self.assertEqual(eval_lic("CC-BY-ND-4.0", "https://creativecommons.org/licenses/by-nd/4.0/"), "REJECTED_LICENSE")
        self.assertEqual(eval_lic("All Rights Reserved", "https://example.com"), "REJECTED_LICENSE")

        self.assertEqual(eval_lic("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0"), "VERIFIED_OPEN_LICENSE")
        self.assertEqual(eval_lic("BY", "https://creativecommons.org/licenses/by/4.0/"), "VERIFIED_OPEN_LICENSE")
        self.assertEqual(eval_lic("CC0", "https://creativecommons.org/publicdomain/zero/1.0/"), "VERIFIED_OPEN_LICENSE")

    def test_04_image_decoding(self):
        """4. Corrupt files fail decoding cleanly and trigger CORRUPT_OR_UNDERSIZED."""
        with tempfile.TemporaryDirectory() as tmp:
            bad_path = Path(tmp) / "corrupt.jpg"
            bad_path.write_bytes(b"NOT_A_VALID_JPEG_DATA_STREAM")
            im, err = preprocessing.load_and_validate_image(bad_path)
            self.assertIsNone(im)
            self.assertIsNotNone(err)

            verdict = category_verifier.verify_image_candidate(
                bad_path,
                "groundnut_shells",
                {"filename": "corrupt.jpg", "license_status": "VERIFIED_OPEN_LICENSE"},
            )
            self.assertEqual(verdict["confidence_level"], "LOW")
            self.assertIn("CORRUPT_OR_UNDERSIZED", verdict["flags"])

    def test_05_quality_and_offtopic_filtering(self):
        """5. Undersized, blurry, screenshot/illustration, machinery, manufactured, and living green crops are rejected."""
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)

            # Undersized image
            small_path = tdir / "small.jpg"
            _make_textured_image(120, 120).save(small_path)
            v_small = category_verifier.verify_image_candidate(
                small_path, "cotton_stalk", {"filename": "small.jpg", "license_status": "VERIFIED_OPEN_LICENSE"}
            )
            self.assertEqual(v_small["confidence_level"], "LOW")

            # Blurry flat image
            blur_path = tdir / "blurry.jpg"
            Image.new("RGB", (260, 260), (140, 130, 110)).save(blur_path)
            v_blur = category_verifier.verify_image_candidate(
                blur_path, "paddy_straw", {"filename": "blurry.jpg", "license_status": "VERIFIED_OPEN_LICENSE"}
            )
            self.assertEqual(v_blur["confidence_level"], "LOW")

            # Screenshot / UI chart (uniform header rows + saturated UI blocks)
            ui_path = tdir / "screenshot.png"
            ui_arr = np.full((320, 320, 3), 245, dtype=np.uint8)
            ui_arr[0:36, :, :] = [30, 60, 180]  # Solid title bar
            ui_arr[60:260, 40:280, :] = [20, 160, 220]
            Image.fromarray(ui_arr).save(ui_path)
            v_ui = category_verifier.verify_image_candidate(
                ui_path,
                "corn_stover",
                {"filename": "screenshot.png", "source_title": "Dashboard UI screenshot", "license_status": "VERIFIED_OPEN_LICENSE"},
            )
            self.assertEqual(v_ui["confidence_level"], "LOW")
            self.assertIn("ILLUSTRATION_OR_DIAGRAM", v_ui["flags"])

            # Machinery / manufactured product
            plate_path = tdir / "areca_plate.jpg"
            _make_textured_image(300, 300).save(plate_path)
            v_plate = category_verifier.verify_image_candidate(
                plate_path,
                "areca_leaf",
                {"filename": "areca_plate.jpg", "source_title": "Eco friendly disposable areca dinner plate", "license_status": "VERIFIED_OPEN_LICENSE"},
            )
            self.assertEqual(v_plate["confidence_level"], "LOW")
            self.assertIn("MACHINERY_OR_MANUFACTURED", v_plate["flags"])

            # Living green crop
            green_path = tdir / "green_field.jpg"
            _make_textured_image(300, 300, base_rgb=(45, 165, 50)).save(green_path)
            v_green = category_verifier.verify_image_candidate(
                green_path,
                "paddy_straw",
                {"filename": "green_field.jpg", "source_title": "Standing green rice paddy field", "license_status": "VERIFIED_OPEN_LICENSE"},
            )
            self.assertEqual(v_green["confidence_level"], "LOW")
            self.assertIn("LIVING_GREEN_CROP", v_green["flags"])

    def test_06_duplicate_detection(self):
        """6. Exact SHA-256 and perceptual near-duplicate (dHash <= 4) detection across categories."""
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            img = _make_textured_image(320, 320, base_rgb=(170, 130, 80), seed=77)
            p1 = tdir / "orig.jpg"
            p2 = tdir / "exact_copy.jpg"
            p3 = tdir / "resized_reencoded.jpg"
            img.save(p1, quality=92)
            p2.write_bytes(p1.read_bytes())
            img.resize((280, 280)).save(p3, quality=85)

            sha1 = automated_filter.compute_sha256(p1)
            dh1 = dataset_loader.compute_dhash(img)

            # Exact SHA-256 duplicate
            v_exact = category_verifier.verify_image_candidate(
                p2,
                "wheat_straw",
                {"filename": "exact_copy.jpg", "source_title": "wheat straw pile", "license_status": "VERIFIED_OPEN_LICENSE"},
                registered_hashes={"orig.jpg": dh1},
                registered_sha256={"orig.jpg": sha1},
            )
            self.assertEqual(v_exact["confidence_level"], "LOW")
            self.assertIn("EXACT_DUPLICATE", v_exact["flags"])

            # Perceptual near-duplicate (different file bytes, same dHash <= 4)
            v_near = category_verifier.verify_image_candidate(
                p3,
                "wheat_straw",
                {"filename": "resized_reencoded.jpg", "source_title": "wheat straw pile", "license_status": "VERIFIED_OPEN_LICENSE"},
                registered_hashes={"orig.jpg": dh1},
                registered_sha256={"orig.jpg": "different_sha_prefix_000"},
            )
            self.assertEqual(v_near["confidence_level"], "LOW")
            self.assertIn("DUPLICATE", v_near["flags"])

    def test_07_category_verification_never_trusts_heuristics_alone(self):
        """7. Visual heuristics alone & ambiguous pairs classify as MEDIUM (NEEDS_REVIEW), never HIGH."""
        with tempfile.TemporaryDirectory() as tmp:
            img_path = Path(tmp) / "straw_ambiguous.jpg"
            _make_textured_image(320, 320, base_rgb=(185, 145, 78), seed=19).save(img_path)

            # Case A: Uncorroborated generic title -> heuristics alone MUST NOT yield HIGH
            v_uncorr = category_verifier.verify_image_candidate(
                img_path,
                "paddy_straw",
                {
                    "filename": "straw_ambiguous.jpg",
                    "source_title": "Dry field sample IMG_4021",
                    "license_status": "VERIFIED_OPEN_LICENSE",
                },
            )
            self.assertEqual(v_uncorr["confidence_level"], "MEDIUM")
            self.assertEqual(v_uncorr["decision"], "NEEDS_HUMAN_REVIEW")

            # Case B: Confusing pair (both paddy and wheat terms in wheat_straw) -> NEEDS_HUMAN_REVIEW
            v_ambig = category_verifier.verify_image_candidate(
                img_path,
                "wheat_straw",
                {
                    "filename": "straw_ambiguous.jpg",
                    "source_title": "Rice paddy and wheat straw pile",
                    "license_status": "VERIFIED_OPEN_LICENSE",
                },
            )
            self.assertEqual(v_ambig["confidence_level"], "MEDIUM")
            self.assertIn("AMBIGUOUS_CATEGORY", v_ambig["flags"])

            # Case C: Same high-quality straw image + explicit provenance corroboration + open licence -> HIGH shortlist
            v_corr = category_verifier.verify_image_candidate(
                img_path,
                "paddy_straw",
                {
                    "filename": "straw_ambiguous.jpg",
                    "source_title": "Rice paddy straw threshing stack in harvest field",
                    "license_status": "VERIFIED_OPEN_LICENSE",
                },
            )
            self.assertEqual(v_corr["confidence_level"], "HIGH")
            self.assertEqual(v_corr["decision"], "SHORTLISTED_FOR_APPROVAL")

    def test_08_human_review_preservation(self):
        """8. All historical human VERIFIED (26) and REJECTED (17) decisions remain intact."""
        records = dataset_collector.load_existing_metadata()
        verified = [r for r in records.values() if r.get("verification_status") == "VERIFIED"]
        rejected = [r for r in records.values() if r.get("verification_status") == "REJECTED"]
        self.assertGreaterEqual(len(verified), 26, "Baseline 26 human VERIFIED images must never shrink")
        self.assertGreaterEqual(len(rejected), 17, "Baseline 17 REJECTED records must remain preserved")

        # Historical truncated corrupt entry must remain in metadata
        self.assertIn("coconut_husk_002_corrupt.jpg", records)
        self.assertEqual(records["coconut_husk_002_corrupt.jpg"]["verification_status"], "REJECTED")

    def test_09_split_integrity_and_clustering(self):
        """9. Provenance clustering groups near-dups/author bursts; real splits have zero leakage."""
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            base_im = _make_textured_image(260, 260, seed=5)
            f1 = tdir / "shot_1.jpg"
            f2 = tdir / "shot_2.jpg"
            f3 = tdir / "distinct.jpg"
            base_im.save(f1)
            base_im.resize((250, 250)).save(f2)
            _make_textured_image(260, 260, base_rgb=(90, 80, 70), seed=99).save(f3)

            meta = {
                "shot_1.jpg": {"source_url": "https://commons.wikimedia.org/wiki/File:A.jpg", "author": "Alice", "source_title": "Groundnut shell heap angle 1"},
                "shot_2.jpg": {"source_url": "https://commons.wikimedia.org/wiki/File:B.jpg", "author": "Alice", "source_title": "Groundnut shell heap angle 2"},
                "distinct.jpg": {"source_url": "https://commons.wikimedia.org/wiki/File:C.jpg", "author": "Bob", "source_title": "Separate pile"},
            }
            clusters = dataset_collector.cluster_images_by_provenance([f1, f2, f3], meta)
            self.assertEqual(len(clusters), 2, f"Expected near-dups in one cluster, got {clusters}")

        auditor = dataset_loader.DatasetAuditor()
        audit = auditor.audit_entire_dataset()
        self.assertEqual(len(audit["cross_split_duplicates"]), 0)
        self.assertEqual(len(audit["cross_category_duplicates"]), 0)
        self.assertEqual(len(audit["unverified_in_splits"]), 0)
        self.assertEqual(len(audit["unverified_licenses_in_splits"]), 0)

    def test_10_dataset_loader_readiness(self):
        """10. DatasetAuditor accurately reports split counts, metadata reconciliation, and shortages."""
        auditor = dataset_loader.DatasetAuditor()
        audit = auditor.audit_entire_dataset()
        recon = audit["metadata_reconciliation"]
        self.assertEqual(len(recon["missing_active_files"]), 0)
        self.assertEqual(len(recon["unregistered_raw_files"]), 0)
        self.assertEqual(audit["splits"]["train"]["total_images"] + audit["splits"]["validation"]["total_images"] + audit["splits"]["test"]["total_images"], audit["total_active_images"])

    def test_11_training_lock_enforced(self):
        """11. Training remains strictly locked while any class is below 200 verified train / 30 val / 30 test."""
        auditor = dataset_loader.DatasetAuditor()
        audit = auditor.audit_entire_dataset()
        self.assertFalse(audit["TRAINING_READY"])
        self.assertFalse(audit["is_dataset_ready_for_training"])
        # Calling run_training_pipeline must return immediately cleanly without training
        train.run_training_pipeline()

    def test_12_high_shortlist_queue_and_approval_gates(self):
        """12. Eligible HIGH NEEDS_REVIEW shortlist, contact sheet, queue, and licence/image approval gates."""
        import contact_sheet_generator
        import review_tool

        shortlist = category_verifier.get_eligible_high_review_candidates()
        self.assertEqual(
            shortlist["eligible_count"] + shortlist["already_verified_high"] + shortlist["already_rejected_high"] + len(shortlist["ineligible_high_needs_review"]),
            shortlist["total_high_all"],
        )
        self.assertEqual(shortlist["ineligible_high_needs_review"], [])

        for c in shortlist["candidates"]:
            self.assertEqual(c["verification_status"], "NEEDS_REVIEW")
            self.assertEqual(c["confidence_level"], "HIGH")
            self.assertEqual(c["license_status"], "VERIFIED_OPEN_LICENSE")
            self.assertTrue((config.DATASET_DIR / c["rel_path"]).exists())

        sheet_path = contact_sheet_generator.SHEETS_OUTPUT_DIR / "high_confidence_shortlist.html"
        queue_path = review_tool.HIGH_REVIEW_QUEUE_PATH
        self.assertTrue(sheet_path.exists())
        self.assertTrue(queue_path.exists())

        sheet_html = sheet_path.read_text(encoding="utf-8")
        queue_md = queue_path.read_text(encoding="utf-8")

        # Must contain every eligible HIGH NEEDS_REVIEW filename and NO VERIFIED/REJECTED filenames
        records = dataset_collector.load_existing_metadata()
        eligible_names = {c["filename"] for c in shortlist["candidates"]}
        for fn in eligible_names:
            self.assertIn(fn, sheet_html)
            self.assertIn(fn, queue_md)
        for fn, rec in records.items():
            if rec.get("verification_status") in {"VERIFIED", "REJECTED"}:
                self.assertNotIn(fn, eligible_names)
                self.assertNotIn(fn, sheet_html)
                self.assertNotIn(fn, queue_md)

        # CLI approval gate must reject UNVERIFIED_LICENSE and missing/corrupt images cleanly
        with tempfile.TemporaryDirectory() as tmp:
            fake_rows = [
                {
                    "filename": "fake_unver.jpg",
                    "rel_path": "raw/paddy_straw/fake_unver.jpg",
                    "category": "paddy_straw",
                    "license_status": "UNVERIFIED_LICENSE",
                    "verification_status": "NEEDS_REVIEW",
                },
                {
                    "filename": "fake_missing.jpg",
                    "rel_path": "raw/paddy_straw/does_not_exist_12345.jpg",
                    "category": "paddy_straw",
                    "license_status": "VERIFIED_OPEN_LICENSE",
                    "verification_status": "NEEDS_REVIEW",
                },
            ]
            with patch.object(review_tool, "load_all_metadata", return_value=fake_rows), \
                 patch.object(review_tool, "save_all_metadata") as mock_save:
                self.assertFalse(review_tool.update_image_status("fake_unver.jpg", "VERIFIED"))
                self.assertFalse(review_tool.update_image_status("fake_missing.jpg", "VERIFIED"))
                mock_save.assert_not_called()

    def test_13_ai_service_cnn_bridge_integration(self):
        """13. ai-service /api/ai/verify-image bridges into agricycle-cnn when weights exist and falls back cleanly otherwise."""
        ai_dir = str((config.PROJECT_ROOT.parent / "ai-service").resolve())
        if ai_dir not in sys.path:
            sys.path.insert(0, ai_dir)
        import main as ai_main

        img = _make_textured_image(240, 240, base_rgb=(210, 180, 50), seed=11)
        buf = io.BytesIO()
        img.save(buf, format="JPEG")
        raw_bytes = buf.getvalue()

        # Without trained weights, Gemini Vision handles primary verification (and heuristics engage offline)
        gem_primary = {
            "waste_type": "Rice Straw",
            "identification_confidence": 0.92,
            "visual_observations": {"colour": "golden dry straw"},
            "visual_quality": {"preliminary_grade": "A"},
            "warnings": [],
            "analysis_source": "Gemini_Vision_gemini-3-flash-preview",
        }
        with patch.object(ai_main, "get_cnn_classifier", return_value=None), \
             patch.object(ai_main, "analyze_with_gemini_vision", return_value=gem_primary):
            gv_resp = ai_main.process_image_bytes(raw_bytes, "straw_test.jpg")
            self.assertTrue(gv_resp.success)
            self.assertTrue(gv_resp.verified)
            self.assertEqual(gv_resp.verified_by, "AgriCycle_GeminiVision")
            self.assertEqual(gv_resp.details.get("engine"), "Gemini_Vision_Primary")

        offline_stub = {
            "waste_type": "Rice Straw",
            "identification_confidence": 0.70,
            "visual_quality": {"preliminary_grade": "B"},
            "warnings": ["Offline"],
            "analysis_source": "Local_Computer_Vision_Heuristic",
        }
        with patch.object(ai_main, "get_cnn_classifier", return_value=None), \
             patch.object(ai_main, "analyze_with_gemini_vision", return_value=offline_stub):
            fallback_resp = ai_main.process_image_bytes(raw_bytes, "straw_test.jpg")
            self.assertTrue(fallback_resp.success)
            self.assertEqual(fallback_resp.verified_by, "AI_CNN")
            self.assertEqual(fallback_resp.details.get("engine"), "Heuristic_Fallback_Gemini_Offline")

        # With mocked loaded CNN classifier, MobileNetV2 predictions are surfaced
        class _DummyCNN:
            model = object()
            def predict(self, contents, filename="x.jpg"):
                return {
                    "outcome": "ACCEPTED",
                    "verified": True,
                    "reason": "High-confidence match (94.0%) for Paddy Straw.",
                    "detected_class": "paddy_straw",
                    "display_name": "Paddy Straw / Rice Straw",
                    "platform_waste_type": "Paddy Straw",
                    "confidence_score": 0.94,
                    "top_candidates": [{"category": "paddy_straw", "confidence": 0.94}],
                }

        with patch.object(ai_main, "get_cnn_classifier", return_value=_DummyCNN()):
            cnn_resp = ai_main.process_image_bytes(raw_bytes, "straw_test.jpg")
            self.assertTrue(cnn_resp.success)
            self.assertTrue(cnn_resp.verified)
            self.assertEqual(cnn_resp.verified_by, "AgriCycle_MobileNetV2")
            self.assertEqual(cnn_resp.crop_detected, "Paddy Straw")
            self.assertEqual(cnn_resp.details.get("engine"), "MobileNetV2_CNN")

        # When CNN returns UNCERTAIN on a tricky/random upload, Gemini Vision hybrid fallback engages cleanly
        class _UncertainCNN:
            model = object()
            def predict(self, contents, filename="x.jpg"):
                return {
                    "outcome": "UNCERTAIN",
                    "verified": False,
                    "reason": "Ambiguous match (58.0% vs 36.0%).",
                    "detected_class": "paddy_straw",
                    "display_name": "Paddy Straw / Rice Straw",
                    "platform_waste_type": "Paddy Straw",
                    "confidence_score": 0.58,
                    "top_candidates": [{"category": "paddy_straw", "confidence": 0.58}],
                }

        mock_gemini_live = {
            "waste_type": "Cotton Stalks",
            "identification_confidence": 0.89,
            "visual_observations": {"color_consistency": "dry brown woody stalks"},
            "visual_quality": {"preliminary_grade": "A"},
            "warnings": [],
            "analysis_source": "Gemini_Vision_gemini-1.5-flash",
        }
        with patch.object(ai_main, "get_cnn_classifier", return_value=_UncertainCNN()), \
             patch.object(ai_main, "analyze_with_gemini_vision", return_value=mock_gemini_live):
            gem_resp = ai_main.process_image_bytes(raw_bytes, "ambiguous_stalk.jpg")
            self.assertTrue(gem_resp.success)
            self.assertTrue(gem_resp.verified)
            self.assertEqual(gem_resp.verified_by, "AgriCycle_MobileNetV2+GeminiVision")
            self.assertEqual(gem_resp.crop_detected, "Cotton Stalk")
            self.assertEqual(gem_resp.quality_grade, "Grade A (High)")
            self.assertEqual(gem_resp.details.get("engine"), "MobileNetV2_CNN_Uncertain_Gemini_Fallback")

        # When CNN is UNCERTAIN and Gemini is offline (heuristic fallback string), keep verified=False cleanly
        mock_gemini_offline = {
            "waste_type": "Paddy Straw",
            "identification_confidence": 0.45,
            "visual_quality": {"preliminary_grade": "B"},
            "warnings": ["Offline"],
            "analysis_source": "Local_Computer_Vision_Heuristic",
        }
        with patch.object(ai_main, "get_cnn_classifier", return_value=_UncertainCNN()), \
             patch.object(ai_main, "analyze_with_gemini_vision", return_value=mock_gemini_offline):
            off_resp = ai_main.process_image_bytes(raw_bytes, "ambiguous_offline.jpg")
            self.assertTrue(off_resp.success)
            self.assertFalse(off_resp.verified)
            self.assertEqual(off_resp.verified_by, "AgriCycle_MobileNetV2")
            self.assertEqual(off_resp.details.get("engine"), "MobileNetV2_CNN_Uncertain_Offline")

    def test_14_bulk_ingest_and_colab_notebook(self):
        """14. Bulk archive ingestion validates licences, aliases, duplicates, and Colab notebook is valid nbformat JSON."""
        import zipfile
        import bulk_dataset_ingest

        self.assertEqual(bulk_dataset_ingest.resolve_subdir_category("peanut-shells"), "groundnut_shells")
        self.assertEqual(bulk_dataset_ingest.resolve_subdir_category("cotton_stalks"), "cotton_stalk")
        self.assertIsNone(bulk_dataset_ingest.resolve_subdir_category("unknown_random_folder"))

        nb_path = config.PROJECT_ROOT / "AgriCycle_CNN_Colab_Training.ipynb"
        self.assertTrue(nb_path.exists(), "Colab training notebook should exist")
        nb_data = json.loads(nb_path.read_text(encoding="utf-8"))
        self.assertEqual(nb_data.get("nbformat"), 4)
        self.assertGreaterEqual(len(nb_data.get("cells", [])), 5)

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            fake_ds = tmp_path / "dataset"
            fake_raw = fake_ds / "raw"
            fake_meta = tmp_path / "image_metadata.csv"
            zip_path = tmp_path / "sample_kaggle.zip"

            img_good = _make_textured_image(300, 300, base_rgb=(175, 145, 95), seed=99)
            buf1 = io.BytesIO()
            img_good.save(buf1, format="JPEG")
            good_bytes = buf1.getvalue()

            with zipfile.ZipFile(zip_path, "w") as zf:
                zf.writestr("peanut_shells/groundnut_sample_1.jpg", good_bytes)
                zf.writestr("peanut_shells/groundnut_sample_dup.jpg", good_bytes)
                zf.writestr("cotton_stalks/bad_corrupt.jpg", b"not-an-image")

            # Strict open-license guard rejects invalid --confirm-open-license credentials
            with self.assertRaises(ValueError):
                bulk_dataset_ingest.ingest_bulk_source(
                    source_path=zip_path,
                    auto_subdirs=True,
                    license_name="Unspecified",
                    confirm_open_license=True,
                    refresh_reports=False,
                    dry_run=True,
                )

            # Isolated dry-run with confirmed open licence processes folders, catches duplicate & corrupt
            with patch.object(bulk_dataset_ingest, "RAW_DIR", fake_raw), \
                 patch.object(bulk_dataset_ingest, "load_existing_metadata", return_value={}):
                summary = bulk_dataset_ingest.ingest_bulk_source(
                    source_path=zip_path,
                    auto_subdirs=True,
                    license_name="CC BY 4.0",
                    license_url="https://creativecommons.org/licenses/by/4.0/",
                    confirm_open_license=True,
                    refresh_reports=False,
                    dry_run=True,
                )
                self.assertEqual(summary["license_status_assigned"], "VERIFIED_OPEN_LICENSE")
                self.assertEqual(summary["ingested"], 1)
                self.assertEqual(summary["duplicates_skipped"], 1)
                self.assertEqual(summary["rejection_flags"].get("CORRUPT"), 1)
                self.assertEqual(summary["by_category"]["groundnut_shells"]["ingested"], 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
