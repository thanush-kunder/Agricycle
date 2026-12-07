"""
AgriCycle CNN Phase 4A.1 Comprehensive Verification Test Suite.
Tests:
1. Diversity label verification (confirmed vs unconfirmed).
2. Licence provenance & unverified licence gates.
3. Python command verification (from project root with valid imports).
4. Manual review tool operations (with temporary record & clean restore).
5. Dataset integrity & training readiness lock.
6. Clean workspace check (no changes outside agricycle-cnn/).
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import os
import sys
import csv
import shutil
import subprocess
from pathlib import Path

# Add src to sys.path
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

import config
import dataset_loader
import dataset_collector
import review_tool


def test_diversity_labels():
    print("\n[TEST 1] Testing Diversity Label Handling & Verification...")
    auditor = dataset_loader.DatasetAuditor()
    meta = auditor.audit_metadata_and_diversity()

    conf = meta["diversity_confirmed"]
    unconf = meta["diversity_unconfirmed"]

    print(f"   Confirmed Diversity Total   : {conf['total']}")
    print(f"   Unconfirmed Diversity Total : {unconf['total']}")

    assert conf["total"] == 26, f"Expected 26 confirmed diversity images, got {conf['total']}"
    assert unconf["total"] == 15, f"Expected 15 unconfirmed diversity images, got {unconf['total']}"

    assert unconf["distances"].get("unspecified") == 15, "All unverified images must have unspecified distance"
    assert unconf["settings"].get("unspecified") == 15, "All unverified images must have unspecified setting"
    print("   ✓ Test 1 Passed: Confirmed and unconfirmed diversity tracked and reported separately.")


def test_license_provenance_and_security_gate():
    print("\n[TEST 2] Testing Licence Provenance & Security Gates...")
    with open(config.METADATA_FILE, "r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    for r in rows:
        assert r["license_name"], f"Image {r['filename']} missing license_name"
        assert r["license_url"], f"Image {r['filename']} missing license_url"
        assert r["license_status"] in config.VALID_LICENSE_STATUSES, f"Invalid license_status for {r['filename']}"

    # Backup metadata before testing ingestion
    backup_file = config.METADATA_FILE.with_suffix(".csv.ingest_bak")
    shutil.copy2(config.METADATA_FILE, backup_file)

    temp_dir = config.PROJECT_ROOT / "temp_test_ingest"
    temp_dir.mkdir(exist_ok=True)
    test_img = temp_dir / "temp_sample.jpg"

    try:
        from PIL import Image
        Image.new("RGB", (300, 300), color=(120, 180, 240)).save(test_img)

        stats = dataset_collector.ingest_local_batch(
            source_dir=temp_dir,
            category="paddy_straw",
            source_platform="User Upload",
            license_name="User Claimed CC BY 4.0",
            license_url="",
        )

        with open(config.METADATA_FILE, "r", encoding="utf-8") as f:
            updated_rows = list(csv.DictReader(f))

        temp_rec = [r for r in updated_rows if r["source_title"] == "temp_sample.jpg"]
        assert len(temp_rec) == 1, "Temp record should be ingested"
        assert temp_rec[0]["license_status"] == "UNVERIFIED_LICENSE", "User-entered licence MUST default to UNVERIFIED_LICENSE"
        assert temp_rec[0]["diversity_verified"] == "NO", "Diversity must default to NO"
        assert temp_rec[0]["verification_status"] == "NEEDS_REVIEW", "Verification must default to NEEDS_REVIEW"

        # Test that unverified licence image CANNOT enter active splits
        dataset_collector.sync_splits_from_metadata()
        for split_dir in [config.TRAIN_DIR, config.VAL_DIR, config.TEST_DIR]:
            leaked = list(split_dir.rglob("temp_sample.jpg"))
            assert len(leaked) == 0, "Unverified license image must NOT enter active splits!"

        raw_temp_file = config.RAW_DIR / "paddy_straw" / temp_rec[0]["filename"]
        if raw_temp_file.exists():
            raw_temp_file.unlink()

    finally:
        if test_img.exists():
            test_img.unlink()
        if temp_dir.exists():
            shutil.rmtree(temp_dir)
        shutil.copy2(backup_file, config.METADATA_FILE)
        if backup_file.exists():
            backup_file.unlink()
        dataset_collector.sync_splits_from_metadata()

    print("   ✓ Test 2 Passed: Licence provenance tracked; unverified licence gate strictly blocks unverified entries.")


def test_manual_review_tool_operations():
    print("\n[TEST 3] Testing Manual Review Tool Operations...")
    backup_file = config.METADATA_FILE.with_suffix(".csv.review_bak")
    shutil.copy2(config.METADATA_FILE, backup_file)

    try:
        test_fn = "audit_tool_test_001.jpg"
        records = review_tool.load_all_metadata()
        records.append({
            "filename": test_fn,
            "rel_path": f"raw/paddy_straw/{test_fn}",
            "category": "paddy_straw",
            "source_platform": "Test Platform",
            "source_title": "Test Title",
            "source_url": "http://example.com/test",
            "license_name": "CC BY 4.0",
            "license_url": "https://creativecommons.org/licenses/by/4.0/",
            "license_status": "UNVERIFIED_LICENSE",
            "image_width": "800",
            "image_height": "600",
            "blur_score": "150.0",
            "distance_view": "unspecified",
            "setting": "unspecified",
            "diversity_verified": "NO",
            "verification_status": "NEEDS_REVIEW",
            "notes": "Initial test entry",
        })
        review_tool.save_all_metadata(records)

        # Test Flagging
        review_tool.update_image_status(test_fn, status="NEEDS_REVIEW", notes="Flagged during test")
        rec = [r for r in review_tool.load_all_metadata() if r["filename"] == test_fn][0]
        assert rec["verification_status"] == "NEEDS_REVIEW"
        assert rec["notes"] == "Flagged during test"

        # Test Approval with diversity & license update
        review_tool.update_image_status(
            test_fn,
            status="VERIFIED",
            distance_view="medium-distance",
            setting="field",
            license_status="VERIFIED_OPEN_LICENSE",
            notes="Approved during test",
        )
        rec = [r for r in review_tool.load_all_metadata() if r["filename"] == test_fn][0]
        assert rec["verification_status"] == "VERIFIED"
        assert rec["distance_view"] == "medium-distance"
        assert rec["setting"] == "field"
        assert rec["diversity_verified"] == "YES"
        assert rec["license_status"] == "VERIFIED_OPEN_LICENSE"

        # Test Rejection
        review_tool.update_image_status(test_fn, status="REJECTED", notes="Rejected during test")
        rec = [r for r in review_tool.load_all_metadata() if r["filename"] == test_fn][0]
        assert rec["verification_status"] == "REJECTED"
        assert rec["diversity_verified"] == "NO"

        # Test Report Generation
        rep_path = review_tool.generate_review_report()
        assert rep_path.exists(), "Review report was not generated"

    finally:
        shutil.copy2(backup_file, config.METADATA_FILE)
        if backup_file.exists():
            backup_file.unlink()
        dataset_collector.sync_splits_from_metadata()
        review_tool.generate_review_report()

    print("   ✓ Test 3 Passed: Manual review tool approve, reject, flag, diversity assignment, and report generation verified.")


def test_python_command_execution():
    print("\n[TEST 4] Testing Python Command Invocations from Project Root...")
    cmds = [
        ["python", "agricycle-cnn/src/dataset_loader.py"],
        ["python", "agricycle-cnn/src/review_tool.py", "queue"],
        ["python", "agricycle-cnn/src/review_tool.py", "report"],
        ["python", "agricycle-cnn/src/train.py"],
    ]

    for cmd in cmds:
        res = subprocess.run(cmd, capture_output=True, text=True)
        assert res.returncode == 0, f"Command '{' '.join(cmd)}' failed with code {res.returncode}:\n{res.stderr}"
        print(f"   ✓ Command '{' '.join(cmd)}' executed successfully.")

    # Test programmatic import pattern
    test_import_code = (
        "import sys; from pathlib import Path; "
        "sys.path.insert(0, str(Path('agricycle-cnn/src').resolve())); "
        "from dataset_collector import collect_dataset; "
        "from dataset_loader import DatasetAuditor; "
        "from review_tool import generate_review_report; "
        "print('Imports successful')"
    )
    res_import = subprocess.run(["python", "-c", test_import_code], capture_output=True, text=True)
    assert res_import.returncode == 0, f"Programmatic import test failed: {res_import.stderr}"
    print("   ✓ Programmatic sys.path import pattern verified.")


def test_final_data_integrity():
    print("\n[TEST 5] Testing Final Data Integrity & Isolation...")
    auditor = dataset_loader.DatasetAuditor()
    audit = auditor.audit_entire_dataset()

    assert audit["PIPELINE_READY"] is True, "PIPELINE_READY must be True"
    assert audit["TRAINING_READY"] is False, "TRAINING_READY must remain False"
    assert audit["DEPLOYMENT_READY"] is False, "DEPLOYMENT_READY must be False"

    meta = audit["metadata_summary"]
    assert meta["total_registered"] == 41, f"Expected 41 total registered images, found {meta['total_registered']}"
    assert meta["status_counts"]["VERIFIED"] == 26, f"Expected 26 verified, found {meta['status_counts']['VERIFIED']}"
    assert meta["status_counts"]["NEEDS_REVIEW"] == 11, f"Expected 11 review, found {meta['status_counts']['NEEDS_REVIEW']}"
    assert meta["status_counts"]["REJECTED"] == 4, f"Expected 4 rejected, found {meta['status_counts']['REJECTED']}"
    assert meta["license_counts"]["VERIFIED_OPEN_LICENSE"] == 41, "All 41 must have verified open licence"

    # Verify physical file existence in dataset/raw/ for all verified and review images
    for r in meta["records"]:
        if r["verification_status"] in ["VERIFIED", "NEEDS_REVIEW"]:
            raw_path = config.DATASET_DIR / r["rel_path"]
            assert raw_path.exists(), f"Physical file missing for {r['filename']}: {raw_path}"

    # Verify active split counts: 12 train, 7 val, 7 test (all 100% verified)
    assert audit["splits"]["train"]["total_images"] == 12, "Train split must have 12 images"
    assert audit["splits"]["validation"]["total_images"] == 7, "Validation split must have 7 images"
    assert audit["splits"]["test"]["total_images"] == 7, "Test split must have 7 images"
    assert len(audit["unverified_in_splits"]) == 0, "No unverified image may enter active splits"
    assert len(audit["unverified_licenses_in_splits"]) == 0, "No unverified licence may enter active splits"
    assert len(audit["cross_split_duplicates"]) == 0, "Zero cross-split duplicate leakage"

    # Verify git status is clean outside agricycle-cnn/
    git_res = subprocess.run(["git", "status", "--porcelain"], capture_output=True, text=True)
    outside_files = [l for l in git_res.stdout.splitlines() if not "agricycle-cnn" in l]
    assert len(outside_files) == 0, f"Modified files outside agricycle-cnn/ detected: {outside_files}"

    print("   ✓ Test 5 Passed: All 41 images, splits, licences, and git isolation 100% verified.")


def main():
    print("=" * 70)
    print("🚀 AGRICYCLE CNN PHASE 4A.1 VERIFICATION SUITE")
    print("=" * 70)
    test_diversity_labels()
    test_license_provenance_and_security_gate()
    test_manual_review_tool_operations()
    test_python_command_execution()
    test_final_data_integrity()
    print("\n" + "=" * 70)
    print("🎉 ALL PHASE 4A.1 VERIFICATION TESTS PASSED SUCCESSFULLY!")
    print("=" * 70 + "\n")


if __name__ == "__main__":
    main()
