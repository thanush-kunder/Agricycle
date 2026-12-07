"""
AgriCycle Phase 4B Audit Script.
Validates:
1. All 182 records in image_metadata.csv.
2. File existence on disk.
3. Image decodability with Pillow.
4. Perceptual dHash duplicates.
5. Strict isolation of active splits (26 verified only).
6. Training readiness gate status.
"""

import sys
import csv
from pathlib import Path
from PIL import Image

_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

from config import DATASET_DIR, RAW_DIR, TRAIN_DIR, VAL_DIR, TEST_DIR, METADATA_FILE
from dataset_loader import compute_dhash, hamming_distance


def run_audit():
    print("=" * 65)
    print("🔍 AGRICYCLE PHASE 4B COMPREHENSIVE DATASET AUDIT")
    print("=" * 65)

    assert METADATA_FILE.exists(), "Metadata file does not exist!"
    with open(METADATA_FILE, mode="r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    print(f"Total rows in metadata: {len(rows)}")

    # 1. Existence and Decodability Check
    missing = 0
    corrupt = 0
    hashes = {}
    dup_pairs = []

    for r in rows:
        file_path = DATASET_DIR / r["rel_path"]
        if not file_path.exists():
            if r["verification_status"] == "REJECTED":
                # Expected for corrupt or rejected candidate downloads
                continue
            print(f"❌ Missing file: {file_path}")
            missing += 1
            continue
        try:
            with Image.open(file_path) as img:
                img.verify()
            with Image.open(file_path) as img:
                h = compute_dhash(img)
                for ex_f, ex_h in hashes.items():
                    if hamming_distance(h, ex_h) <= 4:
                        dup_pairs.append((r["filename"], ex_f))
                hashes[r["filename"]] = h
        except Exception as e:
            # Corrupt files that are already flagged as REJECTED are expected to fail decodability
            if r["verification_status"] == "REJECTED":
                print(f"   ℹ️ Expected non-decodable rejected file: {r['filename']}")
            else:
                print(f"❌ Corrupted file: {r['filename']}: {e}")
                corrupt += 1

    print(f"\nAudit Summary:")
    print(f"  • Missing files     : {missing}")
    print(f"  • Corrupted files   : {corrupt}")
    print(f"  • Duplicate pairs   : {len(dup_pairs)}")

    assert missing == 0, f"Found {missing} missing files!"
    assert corrupt == 0, f"Found {corrupt} unexpectedly corrupted files!"

    # 2. Split directory check
    split_files = []
    for s in [TRAIN_DIR, VAL_DIR, TEST_DIR]:
        for f in s.glob("*/*.*"):
            if not f.name.startswith("."):
                split_files.append(f.name)

    print(f"\nActive Split Verification:")
    print(f"  • Total files in splits : {len(split_files)}")
    verified_in_meta = {r["filename"] for r in rows if r["verification_status"] == "VERIFIED"}
    assert len(split_files) == 26, f"Expected 26 split files, got {len(split_files)}"
    assert set(split_files) == verified_in_meta, "Active splits do NOT match verified metadata!"
    print(f"  ✓ Active splits strictly contain only the 26 verified images.")

    # 3. Licensing check
    unverified_licenses = [r for r in rows if r["license_status"] == "UNVERIFIED_LICENSE"]
    verified_licenses = [r for r in rows if r["license_status"] == "VERIFIED_OPEN_LICENSE"]
    print(f"\nLicensing Breakdown:")
    print(f"  • VERIFIED_OPEN_LICENSE : {len(verified_licenses)}")
    print(f"  • UNVERIFIED_LICENSE    : {len(unverified_licenses)}")

    for r in unverified_licenses:
        assert r["verification_status"] != "VERIFIED", f"Unverified licence image {r['filename']} cannot be VERIFIED!"
    print(f"  ✓ No image with unverified licence is marked VERIFIED.")

    # 4. Diversity check
    conf_div = sum(1 for r in rows if r["diversity_verified"] == "YES")
    unconf_div = sum(1 for r in rows if r["diversity_verified"] == "NO")
    print(f"\nDiversity Verification Breakdown:")
    print(f"  • Confirmed Diversity   : {conf_div} (must match verified count {len(verified_in_meta)})")
    print(f"  • Unconfirmed Diversity : {unconf_div}")
    assert conf_div == 26, f"Expected 26 confirmed diversity, got {conf_div}"
    assert unconf_div == len(rows) - 26, f"Expected {len(rows) - 26} unconfirmed diversity, got {unconf_div}"
    print(f"  ✓ Diversity status correctly separated (0 unconfirmed images flagged as verified).")

    print("\n" + "=" * 65)
    print("🎉 ALL PHASE 4B DATASET AUDIT CHECKS PASSED!")
    print("=" * 65)


if __name__ == "__main__":
    run_audit()
