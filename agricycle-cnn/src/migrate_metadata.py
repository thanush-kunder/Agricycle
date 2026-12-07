"""
Migration script for image_metadata.csv:
Adds license_status and diversity_verified columns to all records.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import csv
from pathlib import Path

_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

import config

def migrate():
    csv_path = config.METADATA_FILE
    with open(csv_path, "r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    print(f"Total rows to migrate: {len(rows)}")
    orig_status_counts = {}
    for r in rows:
        st = r.get("verification_status")
        orig_status_counts[st] = orig_status_counts.get(st, 0) + 1

    migrated_rows = []
    for r in rows:
        nr = {k: r.get(k, "") for k in config.METADATA_FIELDNAMES}
        
        # Verify licence status
        lic_name = r.get("license_name", "").upper()
        if any(v in lic_name for v in ["CC0", "PUBLIC DOMAIN", "CC BY", "CC-BY", "GODL"]):
            nr["license_status"] = "VERIFIED_OPEN_LICENSE"
        else:
            nr["license_status"] = "UNVERIFIED_LICENSE"

        # Diversity verification tracking
        if r.get("verification_status") == "VERIFIED":
            nr["diversity_verified"] = "YES"
        else:
            nr["diversity_verified"] = "NO"
            nr["distance_view"] = "unspecified"
            nr["setting"] = "unspecified"

        migrated_rows.append(nr)

    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=config.METADATA_FIELDNAMES)
        writer.writeheader()
        for r in migrated_rows:
            writer.writerow(r)

    # Verification
    with open(csv_path, "r", encoding="utf-8") as f:
        check_rows = list(csv.DictReader(f))

    new_status_counts = {}
    div_verified = 0
    div_unverified = 0
    lic_verified = 0
    lic_unverified = 0

    for r in check_rows:
        st = r.get("verification_status")
        new_status_counts[st] = new_status_counts.get(st, 0) + 1
        if r.get("diversity_verified") == "YES":
            div_verified += 1
        else:
            div_unverified += 1
        if r.get("license_status") == "VERIFIED_OPEN_LICENSE":
            lic_verified += 1
        else:
            lic_unverified += 1

    print("Migration Verification:")
    print(f"  Total records       : {len(check_rows)}")
    print(f"  Status counts       : {new_status_counts}")
    print(f"  Diversity Verified  : {div_verified} (Confirmed)")
    print(f"  Diversity Unverified: {div_unverified} (Pending / Unspecified)")
    print(f"  License Verified    : {lic_verified}")
    print(f"  License Unverified  : {lic_unverified}")

    assert orig_status_counts == new_status_counts, "Status counts mismatch!"
    assert len(check_rows) == len(rows), "Row count mismatch!"
    assert div_verified == 26, f"Expected 26 diversity verified, got {div_verified}"
    assert div_unverified == 15, f"Expected 15 diversity unverified, got {div_unverified}"
    print("✓ image_metadata.csv migrated successfully!")

if __name__ == "__main__":
    migrate()
