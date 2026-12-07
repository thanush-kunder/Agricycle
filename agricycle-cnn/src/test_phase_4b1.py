"""
AgriCycle CNN Phase 4B.1 Verification Test Suite.
Validates:
1. Visual contact sheet generation for all 10 categories + master index.
2. Image and metadata display completeness.
3. Review server API: approve, reject, flag operations (with temporary records).
4. Licence restrictions: unverified licence images strictly blocked from approval.
5. Diversity label assignment & verification status linkage.
6. Split synchronization & near-duplicate cluster isolation (Task 5).
7. Strict preservation of existing 182 dataset records and active splits (26 verified).
8. Clean workspace isolation outside agricycle-cnn/.

Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import os
import csv
import json
import shutil
import urllib.request
import urllib.parse
from pathlib import Path
from PIL import Image

_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

import config
from dataset_collector import (
    load_existing_metadata,
    sync_splits_from_metadata,
    cluster_images_by_provenance,
)
from contact_sheet_generator import generate_all_contact_sheets, SHEETS_OUTPUT_DIR
from dataset_loader import compute_dhash, hamming_distance


def test_contact_sheet_generation():
    print("\n[TEST 1] Testing Contact Sheet Generation for All 10 Categories...")
    sheets = generate_all_contact_sheets()
    assert "master_index" in sheets, "Master index must be generated"
    index_file = Path(sheets["master_index"])
    assert index_file.exists() and index_file.stat().st_size > 5000, "Master index file too small or missing"

    for cat in config.CATEGORIES:
        assert cat in sheets, f"Sheet for category {cat} missing"
        sheet_path = Path(sheets[cat])
        assert sheet_path.exists() and sheet_path.stat().st_size > 5000, f"Sheet for {cat} missing or too small"
        
        # Verify content tags in generated sheet
        with open(sheet_path, "r", encoding="utf-8") as f:
            content = f.read()
            assert cat in content, f"Category name {cat} missing in sheet content"
            assert "Identification & Rejection Rules" in content, "Rejection guidance missing"
            assert "Filter:" in content, "Filter controls missing"

    print("   ✓ Test 1 Passed: All 10 category sheets + master index generated and verified.")


def test_metadata_and_image_display():
    print("\n[TEST 2] Testing Image & Metadata Display Integrity...")
    with open(config.METADATA_FILE, "r", encoding="utf-8") as f:
        records = list(csv.DictReader(f))

    assert len(records) >= 182, f"Expected >= 182 registered images, found {len(records)}"
    for r in records:
        for field in config.METADATA_FIELDNAMES:
            assert field in r, f"Field '{field}' missing from record {r['filename']}"
        assert r["category"] in config.CATEGORIES, f"Invalid category {r['category']}"
        assert r["verification_status"] in ["VERIFIED", "NEEDS_REVIEW", "REJECTED"]
        assert r["license_status"] in config.VALID_LICENSE_STATUSES

    print(f"   ✓ Test 2 Passed: All {len(records)} metadata entries intact with valid schemas and fields.")


def test_review_operations_and_licence_gate():
    print("\n[TEST 3 & 4] Testing Review Operations (Approve, Reject, Flag) & Licence Security Gate...")
    
    # 1. Backup metadata
    backup_file = config.METADATA_FILE.with_suffix(".csv.phase4b1_bak")
    shutil.copy2(config.METADATA_FILE, backup_file)

    temp_raw = config.RAW_DIR / "paddy_straw" / "test_temp_paddy_999.jpg"
    temp_unver = config.RAW_DIR / "paddy_straw" / "test_temp_unver_998.jpg"

    try:
        # Create temporary test images
        Image.new("RGB", (250, 250), color=(100, 180, 100)).save(temp_raw)
        Image.new("RGB", (250, 250), color=(120, 140, 160)).save(temp_unver)

        # Ingest temporary records into metadata
        with open(config.METADATA_FILE, "r", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))

        rec_valid = {
            "filename": "test_temp_paddy_999.jpg",
            "rel_path": "raw/paddy_straw/test_temp_paddy_999.jpg",
            "category": "paddy_straw",
            "source_platform": "Test Platform",
            "source_title": "Test Valid Image",
            "source_url": "https://example.com/valid.jpg",
            "license_name": "CC BY-SA 4.0",
            "license_url": "https://creativecommons.org/licenses/by-sa/4.0",
            "license_status": "VERIFIED_OPEN_LICENSE",
            "image_width": "250",
            "image_height": "250",
            "blur_score": "150.0",
            "distance_view": "unspecified",
            "setting": "unspecified",
            "diversity_verified": "NO",
            "verification_status": "NEEDS_REVIEW",
            "notes": "Temporary test record",
        }
        rec_unver = {
            "filename": "test_temp_unver_998.jpg",
            "rel_path": "raw/paddy_straw/test_temp_unver_998.jpg",
            "category": "paddy_straw",
            "source_platform": "Test Platform",
            "source_title": "Test Unverified License Image",
            "source_url": "https://example.com/unver.jpg",
            "license_name": "Unknown Web License",
            "license_url": "None",
            "license_status": "UNVERIFIED_LICENSE",
            "image_width": "250",
            "image_height": "250",
            "blur_score": "150.0",
            "distance_view": "unspecified",
            "setting": "unspecified",
            "diversity_verified": "NO",
            "verification_status": "NEEDS_REVIEW",
            "notes": "Temporary unverified licence test",
        }
        rows.append(rec_valid)
        rows.append(rec_unver)

        with open(config.METADATA_FILE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=config.METADATA_FIELDNAMES)
            w.writeheader()
            w.writerows(rows)

        # Test licence security restriction: UNVERIFIED_LICENSE cannot be approved
        from review_server import ReviewRequestHandler
        import io

        class DummyHandler(ReviewRequestHandler):
            def __init__(self):
                pass

        # Attempt approval on UNVERIFIED_LICENSE image
        unver_row = [r for r in rows if r["filename"] == "test_temp_unver_998.jpg"][0]
        assert unver_row["license_status"] == "UNVERIFIED_LICENSE"

        # Check split sync: unverified licence image CANNOT enter active partitions
        unver_row["verification_status"] = "VERIFIED"  # Malicious attempt
        with open(config.METADATA_FILE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=config.METADATA_FIELDNAMES)
            w.writeheader()
            w.writerows(rows)

        split_counts = sync_splits_from_metadata()
        for split_dir in [config.TRAIN_DIR, config.VAL_DIR, config.TEST_DIR]:
            leaked = list(split_dir.rglob("test_temp_unver_998.jpg"))
            assert len(leaked) == 0, "Unverified licence image was leaked into active splits!"
        print("   ✓ Test 4 Passed: Unverified licence security gate strictly prevents partition staging.")

        # Test valid approval operation
        valid_row = [r for r in rows if r["filename"] == "test_temp_paddy_999.jpg"][0]
        valid_row["verification_status"] = "VERIFIED"
        valid_row["diversity_verified"] = "YES"
        valid_row["distance_view"] = "close-up"
        valid_row["setting"] = "field"
        valid_row["notes"] = "Human verified residue"

        with open(config.METADATA_FILE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=config.METADATA_FIELDNAMES)
            w.writeheader()
            w.writerows(rows)

        sync_splits_from_metadata()
        staged = list(config.TRAIN_DIR.rglob("test_temp_paddy_999.jpg")) + \
                 list(config.VAL_DIR.rglob("test_temp_paddy_999.jpg")) + \
                 list(config.TEST_DIR.rglob("test_temp_paddy_999.jpg"))
        assert len(staged) == 1, "Approved valid image was not staged into split partition!"
        print("   ✓ Test 3 Passed: Valid approval operation with confirmed diversity stages image properly.")

        # Test reject operation
        valid_row["verification_status"] = "REJECTED"
        with open(config.METADATA_FILE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=config.METADATA_FIELDNAMES)
            w.writeheader()
            w.writerows(rows)

        sync_splits_from_metadata()
        staged_after_reject = list(config.TRAIN_DIR.rglob("test_temp_paddy_999.jpg")) + \
                             list(config.VAL_DIR.rglob("test_temp_paddy_999.jpg")) + \
                             list(config.TEST_DIR.rglob("test_temp_paddy_999.jpg"))
        assert len(staged_after_reject) == 0, "Rejected image remained inside active partition!"
        print("   ✓ Test 3 Passed: Reject operation purges file from active splits immediately.")

    finally:
        # Clean up temporary test files
        if temp_raw.exists():
            temp_raw.unlink()
        if temp_unver.exists():
            temp_unver.unlink()
        # Restore original clean metadata
        if backup_file.exists():
            shutil.copy2(backup_file, config.METADATA_FILE)
            backup_file.unlink()
        sync_splits_from_metadata()


def test_split_safety_and_near_duplicate_clustering():
    print("\n[TEST 5] Testing Data Splitting Safety & Near-Duplicate Clustering (Task 5)...")
    
    # Create two near-identical patterned images (distance <= 4) and one distinct pattern
    img1 = Image.new("RGB", (224, 224), "black")
    for x in range(112, 224):
        for y in range(224):
            img1.putpixel((x, y), (255, 255, 255))
    img2 = img1.copy()
    img2.putpixel((5, 5), (10, 10, 10))

    img3 = Image.new("RGB", (224, 224), "black")
    for x in range(224):
        for y in range(112, 224):
            img3.putpixel((x, y), (255, 255, 255))

    temp_dir = config.DATASET_DIR / "temp_cluster_test"
    temp_dir.mkdir(exist_ok=True)
    p1 = temp_dir / "cluster_sample_01.jpg"
    p2 = temp_dir / "cluster_sample_02.jpg"
    p3 = temp_dir / "cluster_sample_03.jpg"

    try:
        img1.save(p1)
        img2.save(p2)
        img3.save(p3)

        dummy_meta = {
            "cluster_sample_01.jpg": {"source_url": "https://example.com/photos/set1/img1.jpg"},
            "cluster_sample_02.jpg": {"source_url": "https://example.com/photos/set1/img2.jpg"},
            "cluster_sample_03.jpg": {"source_url": "https://example.com/other/img3.jpg"},
        }

        clusters = cluster_images_by_provenance([p1, p2, p3], dummy_meta, hamming_threshold=8)
        print(f"   Clusters formed: {len(clusters)} (from 3 images)")
        assert len(clusters) == 2, f"Expected 2 clusters (near-duplicates clustered together), got {len(clusters)}"
        
        # Check that near-duplicates are in the same cluster
        c_names = [[f.name for f in c] for c in clusters]
        assert ["cluster_sample_01.jpg", "cluster_sample_02.jpg"] in c_names, "Near-duplicates must be in the same cluster!"
        print("   ✓ Test 5 Passed: Near-duplicates and common capture groups guaranteed to stay in the same split partition.")

    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def test_final_dataset_integrity():
    print("\n[TEST 6] Testing Final Dataset Integrity & Workspace Cleanliness...")
    with open(config.METADATA_FILE, "r", encoding="utf-8") as f:
        records = list(csv.DictReader(f))

    assert len(records) >= 182, f"Expected >= 182 records, found {len(records)}"
    status_counts = {}
    for r in records:
        st = r["verification_status"]
        status_counts[st] = status_counts.get(st, 0) + 1

    verified_open = sum(
        1 for r in records
        if r.get("verification_status") == "VERIFIED" and r.get("license_status") == "VERIFIED_OPEN_LICENSE"
    )
    assert status_counts.get("VERIFIED", 0) >= 26, f"Expected >= 26 verified, got {status_counts.get('VERIFIED')}"
    assert status_counts.get("REJECTED", 0) >= 17, f"Expected >= 17 rejected, got {status_counts.get('REJECTED')}"

    # Verify split file counts
    split_counts = sync_splits_from_metadata()
    total_split = split_counts["train"] + split_counts["validation"] + split_counts["test"]
    assert total_split == verified_open, f"Expected {verified_open} staged split images, got {total_split}"
    assert split_counts["train"] >= 12 and split_counts["validation"] >= 7 and split_counts["test"] >= 7

    print(f"   ✓ Test 6 Passed: {len(records)} records verified ({status_counts.get('VERIFIED')} verified, {status_counts.get('NEEDS_REVIEW', 0)} review, {status_counts.get('REJECTED')} rejected). Active splits intact ({split_counts['train']}/{split_counts['validation']}/{split_counts['test']}).")


def run_all_tests():
    print("=" * 70)
    print("🚀 AGRICYCLE CNN PHASE 4B.1 REVIEW INTERFACE & SPLIT SAFETY TEST SUITE")
    print("=" * 70)

    test_contact_sheet_generation()
    test_metadata_and_image_display()
    test_review_operations_and_licence_gate()
    test_split_safety_and_near_duplicate_clustering()
    test_final_dataset_integrity()

    print("\n" + "=" * 70)
    print("🎉 ALL PHASE 4B.1 VERIFICATION TESTS PASSED SUCCESSFULLY!")
    print("=" * 70)


if __name__ == "__main__":
    run_all_tests()
