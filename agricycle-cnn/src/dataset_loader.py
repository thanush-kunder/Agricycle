"""
AgriCycle Dataset Loader & Integrity Auditor.
Scans dataset partitions, validates category directories, checks image integrity,
computes perceptual hashes to detect near-duplicates, audits confirmed vs unconfirmed diversity,
cross-references manual review metadata, verifies licence provenance, and outputs a comprehensive audit report.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import csv
import hashlib
from pathlib import Path
from typing import Dict, List, Tuple, Any, Optional
from collections import defaultdict
import numpy as np
from PIL import Image

# Ensure directory is on path for both direct execution and package imports
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        CATEGORIES,
        DATASET_DIR,
        TRAIN_DIR,
        VAL_DIR,
        TEST_DIR,
        RAW_DIR,
        ALLOWED_EXTENSIONS,
        CLASS_TO_INDEX,
        TARGET_CLASS_IMAGES,
        MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING,
        MIN_VAL_IMAGES_PER_CLASS,
        MIN_TEST_IMAGES_PER_CLASS,
        DIVERSITY_DISTANCES,
        DIVERSITY_SETTINGS,
        METADATA_FILE,
        PRODUCTION_MODEL_PATH,
        REPORTS_DIR,
        VALID_LICENSE_STATUSES,
    )
    from .preprocessing import load_and_validate_image
except ImportError:
    from config import (
        CATEGORIES,
        DATASET_DIR,
        TRAIN_DIR,
        VAL_DIR,
        TEST_DIR,
        RAW_DIR,
        ALLOWED_EXTENSIONS,
        CLASS_TO_INDEX,
        TARGET_CLASS_IMAGES,
        MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING,
        MIN_VAL_IMAGES_PER_CLASS,
        MIN_TEST_IMAGES_PER_CLASS,
        DIVERSITY_DISTANCES,
        DIVERSITY_SETTINGS,
        METADATA_FILE,
        PRODUCTION_MODEL_PATH,
        REPORTS_DIR,
        VALID_LICENSE_STATUSES,
    )
    from preprocessing import load_and_validate_image


def compute_dhash(img: Image.Image, hash_size: int = 8) -> str:
    """
    Computes a 64-bit difference hash (dHash) for perceptual similarity detection.
    Resizes image to (hash_size + 1, hash_size), computes horizontal gradient differences,
    and returns a hexadecimal string.
    """
    resized = img.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    arr = np.asarray(resized, dtype=np.int32)
    diff = arr[:, 1:] > arr[:, :-1]
    bits = "".join(["1" if b else "0" for b in diff.flatten()])
    return f"{int(bits, 2):016x}"


def hamming_distance(hex1: str, hex2: str) -> int:
    """Calculates Hamming distance between two hex hashes (0 to 64)."""
    val1 = int(hex1, 16)
    val2 = int(hex2, 16)
    xor = val1 ^ val2
    return bin(xor).count("1")


def compute_sha256_file(filepath: Path) -> str:
    """Computes SHA-256 hex digest of a file cleanly."""
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


class DatasetAuditor:
    """Audits the AgriCycle dataset partitions for cleanliness, duplicates, diversity, and balance."""

    def __init__(self, base_dir: Optional[Path] = None):
        self.base_dir = Path(base_dir) if base_dir else DATASET_DIR
        self.raw_dir = self.base_dir / "raw"
        self.splits = {
            "train": self.base_dir / "train",
            "validation": self.base_dir / "validation",
            "test": self.base_dir / "test",
        }
        self.metadata_file = (self.base_dir / "image_metadata.csv") if base_dir else METADATA_FILE

    def audit_split(self, split_name: str, split_path: Path) -> Dict[str, Any]:
        """Audits a single split (train, validation, or test)."""
        result: Dict[str, Any] = {
            "split_name": split_name,
            "split_path": str(split_path),
            "exists": split_path.exists(),
            "class_counts": {cat: 0 for cat in CATEGORIES},
            "unrecognized_folders": [],
            "corrupt_files": [],
            "empty_classes": [],
            "total_images": 0,
            "hash_map": {},  # dhash -> list of (category, filepath)
            "sha256_map": {},  # sha256 -> list of (category, filepath)
            "duplicate_pairs": [],
        }

        if not split_path.exists():
            result["empty_classes"] = list(CATEGORIES)
            return result

        found_folders = [f.name for f in split_path.iterdir() if f.is_dir() and not f.name.startswith(".")]
        for folder in found_folders:
            if folder not in CATEGORIES:
                result["unrecognized_folders"].append(folder)

        for cat in CATEGORIES:
            cat_dir = split_path / cat
            if not cat_dir.exists():
                result["empty_classes"].append(cat)
                continue

            files = [
                f for f in cat_dir.iterdir()
                if f.is_file() and not f.name.startswith(".") and f.name != ".gitkeep"
            ]

            valid_count = 0
            for filepath in files:
                img, err = load_and_validate_image(filepath)
                if err:
                    result["corrupt_files"].append({
                        "category": cat,
                        "file": str(filepath.name),
                        "path": str(filepath),
                        "error": err,
                    })
                    continue

                valid_count += 1
                result["total_images"] += 1

                sha_val = compute_sha256_file(filepath)
                if sha_val in result["sha256_map"]:
                    existing_sha = result["sha256_map"][sha_val][0]
                    result["duplicate_pairs"].append({
                        "file_a": existing_sha["path"],
                        "file_b": str(filepath),
                        "distance": 0,
                        "type": "exact_sha256",
                        "category_a": existing_sha["category"],
                        "category_b": cat,
                    })
                    result["sha256_map"][sha_val].append({"category": cat, "path": str(filepath)})
                else:
                    result["sha256_map"][sha_val] = [{"category": cat, "path": str(filepath)}]

                h = compute_dhash(img)
                if h in result["hash_map"]:
                    existing = result["hash_map"][h]
                    result["duplicate_pairs"].append({
                        "file_a": existing[0]["path"],
                        "file_b": str(filepath),
                        "distance": 0,
                        "type": "exact_dhash",
                        "category_a": existing[0]["category"],
                        "category_b": cat,
                    })
                    result["hash_map"][h].append({"category": cat, "path": str(filepath)})
                else:
                    # Also flag near-duplicates (Hamming <= 4) inside the split
                    for ex_h, ex_entries in result["hash_map"].items():
                        dist = hamming_distance(h, ex_h)
                        if dist <= 4:
                            result["duplicate_pairs"].append({
                                "file_a": ex_entries[0]["path"],
                                "file_b": str(filepath),
                                "distance": dist,
                                "type": "perceptual_dhash",
                                "category_a": ex_entries[0]["category"],
                                "category_b": cat,
                            })
                            break
                    result["hash_map"][h] = [{"category": cat, "path": str(filepath)}]

            result["class_counts"][cat] = valid_count
            if valid_count == 0:
                result["empty_classes"].append(cat)

        return result

    def audit_metadata_and_diversity(self) -> Dict[str, Any]:
        """
        Audits image_metadata.csv for review statuses, category counts, licence provenance,
        and separately tracks confirmed vs unconfirmed diversity.
        """
        meta_summary = {
            "exists": self.metadata_file.exists(),
            "total_registered": 0,
            "status_counts": {"VERIFIED": 0, "NEEDS_REVIEW": 0, "REJECTED": 0},
            "license_counts": {"VERIFIED_OPEN_LICENSE": 0, "UNVERIFIED_LICENSE": 0, "REJECTED_LICENSE": 0},
            "category_status": {
                cat: {"VERIFIED": 0, "NEEDS_REVIEW": 0, "REJECTED": 0, "TOTAL": 0}
                for cat in CATEGORIES
            },
            "diversity_confirmed": {
                "distances": {k: 0 for k in DIVERSITY_DISTANCES},
                "settings": {k: 0 for k in DIVERSITY_SETTINGS},
                "total": 0,
            },
            "diversity_unconfirmed": {
                "distances": {k: 0 for k in DIVERSITY_DISTANCES},
                "settings": {k: 0 for k in DIVERSITY_SETTINGS},
                "total": 0,
            },
            "records": [],
        }

        if not self.metadata_file.exists():
            return meta_summary

        try:
            with open(self.metadata_file, "r", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                rows = list(reader)
                meta_summary["records"] = rows
                meta_summary["total_registered"] = len(rows)

                for r in rows:
                    st = r.get("verification_status", "NEEDS_REVIEW")
                    meta_summary["status_counts"][st] = meta_summary["status_counts"].get(st, 0) + 1

                    # Licence status
                    lic_st = r.get("license_status", "UNVERIFIED_LICENSE")
                    meta_summary["license_counts"][lic_st] = meta_summary["license_counts"].get(lic_st, 0) + 1

                    # Category status
                    cat = r.get("category", "")
                    if cat in meta_summary["category_status"]:
                        meta_summary["category_status"][cat][st] = (
                            meta_summary["category_status"][cat].get(st, 0) + 1
                        )
                        meta_summary["category_status"][cat]["TOTAL"] += 1

                    # Separate Confirmed vs Unconfirmed Diversity
                    is_div_verified = r.get("diversity_verified", "NO").upper() == "YES"
                    dist = r.get("distance_view", "unspecified")
                    if dist not in DIVERSITY_DISTANCES:
                        dist = "unspecified"

                    sett = r.get("setting", "unspecified")
                    if sett not in DIVERSITY_SETTINGS:
                        sett = "unspecified"

                    if is_div_verified:
                        meta_summary["diversity_confirmed"]["distances"][dist] += 1
                        meta_summary["diversity_confirmed"]["settings"][sett] += 1
                        meta_summary["diversity_confirmed"]["total"] += 1
                    else:
                        meta_summary["diversity_unconfirmed"]["distances"][dist] += 1
                        meta_summary["diversity_unconfirmed"]["settings"][sett] += 1
                        meta_summary["diversity_unconfirmed"]["total"] += 1

        except Exception as e:
            print(f"⚠️ Error reading metadata file: {e}")

        return meta_summary

    def audit_entire_dataset(self) -> Dict[str, Any]:
        """Performs a full audit across all dataset partitions, metadata, licence validity, and cross-split/cross-category leakage."""
        meta_summary = self.audit_metadata_and_diversity()
        summary: Dict[str, Any] = {
            "splits": {},
            "total_active_images": 0,
            "total_dataset_images": 0,
            "metadata_summary": meta_summary,
            "cross_split_duplicates": [],
            "cross_category_duplicates": [],
            "metadata_reconciliation": {
                "missing_active_files": [],
                "historical_rejected_missing": [],
                "unregistered_raw_files": [],
                "physical_raw_count": 0,
            },
            "unverified_in_splits": [],
            "unverified_licenses_in_splits": [],
            "PIPELINE_READY": False,
            "TRAINING_READY": False,
            "DEPLOYMENT_READY": False,
            "is_dataset_ready_for_training": False,
        }

        all_split_hashes: Dict[str, str] = {}
        all_split_sha256: Dict[str, str] = {}

        for split_name, split_path in self.splits.items():
            audit_res = self.audit_split(split_name, split_path)
            summary["splits"][split_name] = audit_res
            summary["total_active_images"] += audit_res["total_images"]

            for sha_val, entries in audit_res.get("sha256_map", {}).items():
                if sha_val in all_split_sha256:
                    summary["cross_split_duplicates"].append({
                        "type": "exact_sha256",
                        "distance": 0,
                        "first_seen": all_split_sha256[sha_val],
                        "leaked_into": f"{split_name}:{entries[0]['path']}",
                    })
                else:
                    all_split_sha256[sha_val] = f"{split_name}:{entries[0]['path']}"

            for h, entries in audit_res["hash_map"].items():
                matched_prev = None
                matched_dist = 0
                if h in all_split_hashes:
                    matched_prev = all_split_hashes[h]
                    matched_dist = 0
                else:
                    for ex_h, prev_info in all_split_hashes.items():
                        d = hamming_distance(h, ex_h)
                        if d <= 4:
                            matched_prev = prev_info
                            matched_dist = d
                            break
                if matched_prev is not None:
                    summary["cross_split_duplicates"].append({
                        "type": "perceptual_dhash",
                        "distance": matched_dist,
                        "first_seen": matched_prev,
                        "leaked_into": f"{split_name}:{entries[0]['path']}",
                    })
                else:
                    all_split_hashes[h] = f"{split_name}:{entries[0]['path']}"

        summary["total_dataset_images"] = summary["total_active_images"]

        # Check for unverified or unapproved licences in active splits + cross-category duplicates + CSV/disk reconciliation
        records = meta_summary.get("records", [])
        status_map = {
            r["filename"]: r.get("verification_status", "UNKNOWN")
            for r in records
        }
        lic_map = {
            r["filename"]: r.get("license_status", "UNVERIFIED_LICENSE")
            for r in records
        }
        registered_names = {r["filename"] for r in records if r.get("filename")}

        for r in records:
            fn = r.get("filename", "")
            rel_p = r.get("rel_path") or f"raw/{r.get('category', '')}/{fn}"
            img_p = self.base_dir / rel_p
            if not img_p.exists():
                if r.get("verification_status") == "REJECTED":
                    summary["metadata_reconciliation"]["historical_rejected_missing"].append({
                        "filename": fn,
                        "category": r.get("category", ""),
                        "rel_path": rel_p,
                    })
                else:
                    summary["metadata_reconciliation"]["missing_active_files"].append({
                        "filename": fn,
                        "category": r.get("category", ""),
                        "verification_status": r.get("verification_status", ""),
                        "rel_path": rel_p,
                    })

        # Scan raw directory for unregistered files & cross-category duplicates
        raw_sha_seen: Dict[str, Tuple[str, str]] = {}
        raw_dhash_seen: Dict[str, Tuple[str, str]] = {}
        for cat in CATEGORIES:
            cat_raw = self.raw_dir / cat
            if not cat_raw.exists():
                continue
            for img_file in sorted(cat_raw.iterdir()):
                if not img_file.is_file() or img_file.name.startswith("."):
                    continue
                summary["metadata_reconciliation"]["physical_raw_count"] += 1
                if img_file.name not in registered_names:
                    summary["metadata_reconciliation"]["unregistered_raw_files"].append(f"{cat}/{img_file.name}")

                # Only check non-rejected images for active cross-category collision
                if status_map.get(img_file.name) == "REJECTED":
                    continue

                sha_v = compute_sha256_file(img_file)
                if sha_v in raw_sha_seen and raw_sha_seen[sha_v][0] != cat:
                    summary["cross_category_duplicates"].append({
                        "type": "exact_sha256",
                        "cat_a": raw_sha_seen[sha_v][0],
                        "file_a": raw_sha_seen[sha_v][1],
                        "cat_b": cat,
                        "file_b": img_file.name,
                    })
                elif sha_v not in raw_sha_seen:
                    raw_sha_seen[sha_v] = (cat, img_file.name)

                im, err = load_and_validate_image(img_file)
                if not err and im is not None:
                    dh = compute_dhash(im)
                    for ex_dh, (ex_cat, ex_fn) in raw_dhash_seen.items():
                        if ex_cat != cat and hamming_distance(dh, ex_dh) <= 4:
                            summary["cross_category_duplicates"].append({
                                "type": "perceptual_dhash",
                                "cat_a": ex_cat,
                                "file_a": ex_fn,
                                "cat_b": cat,
                                "file_b": img_file.name,
                            })
                            break
                    if dh not in raw_dhash_seen:
                        raw_dhash_seen[dh] = (cat, img_file.name)

        for split_name, split_path in self.splits.items():
            for cat in CATEGORIES:
                cat_dir = split_path / cat
                if not cat_dir.exists():
                    continue
                for img_file in cat_dir.iterdir():
                    if img_file.is_file() and not img_file.name.startswith("."):
                        st = status_map.get(img_file.name, "UNKNOWN")
                        if st != "VERIFIED":
                            summary["unverified_in_splits"].append({
                                "file": img_file.name,
                                "split": split_name,
                                "category": cat,
                                "status": st,
                            })

                        lic_st = lic_map.get(img_file.name, "UNVERIFIED_LICENSE")
                        if lic_st != "VERIFIED_OPEN_LICENSE":
                            summary["unverified_licenses_in_splits"].append({
                                "file": img_file.name,
                                "split": split_name,
                                "category": cat,
                                "license_status": lic_st,
                            })

        # ── THREE FORMAL READINESS GATES ──
        # Gate 1: PIPELINE_READY
        all_split_dirs_exist = all(self.splits[s].exists() for s in self.splits)
        has_images = summary["total_active_images"] > 0
        pipeline_ready = all_split_dirs_exist and has_images

        # Gate 2: TRAINING_READY
        train_counts = summary["splits"].get("train", {}).get("class_counts", {})
        val_counts = summary["splits"].get("validation", {}).get("class_counts", {})
        test_counts = summary["splits"].get("test", {}).get("class_counts", {})
        corrupt_total = sum(len(d.get("corrupt_files", [])) for d in summary["splits"].values())

        min_train_met = (
            len(train_counts) == len(CATEGORIES)
            and all(train_counts.get(cat, 0) >= MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING for cat in CATEGORIES)
        )
        min_val_met = (
            len(val_counts) == len(CATEGORIES)
            and all(val_counts.get(cat, 0) >= MIN_VAL_IMAGES_PER_CLASS for cat in CATEGORIES)
        )
        min_test_met = (
            len(test_counts) == len(CATEGORIES)
            and all(test_counts.get(cat, 0) >= MIN_TEST_IMAGES_PER_CLASS for cat in CATEGORIES)
        )
        no_leakage = len(summary["cross_split_duplicates"]) == 0
        zero_cross_cat_dups = len(summary["cross_category_duplicates"]) == 0
        zero_unverified = len(summary["unverified_in_splits"]) == 0
        zero_unverified_lic = len(summary["unverified_licenses_in_splits"]) == 0
        metadata_consistent = (
            len(summary["metadata_reconciliation"]["missing_active_files"]) == 0
            and len(summary["metadata_reconciliation"]["unregistered_raw_files"]) == 0
        )

        training_ready = (
            pipeline_ready
            and min_train_met
            and min_val_met
            and min_test_met
            and corrupt_total == 0
            and no_leakage
            and zero_cross_cat_dups
            and zero_unverified
            and zero_unverified_lic
            and metadata_consistent
        )

        # Gate 3: DEPLOYMENT_READY
        eval_report_file = REPORTS_DIR / "evaluation_report.json"
        has_model = PRODUCTION_MODEL_PATH.exists() and PRODUCTION_MODEL_PATH.stat().st_size > 0
        has_eval = eval_report_file.exists()
        deployment_ready = False
        if has_model and has_eval:
            try:
                import json
                with open(eval_report_file, "r") as ef:
                    rep = json.load(ef)
                    if rep.get("overall_accuracy", 0) >= 0.90 and rep.get("macro_f1", 0) >= 0.85:
                        deployment_ready = True
            except Exception:
                deployment_ready = False

        summary["PIPELINE_READY"] = pipeline_ready
        summary["TRAINING_READY"] = training_ready
        summary["DEPLOYMENT_READY"] = deployment_ready
        summary["is_dataset_ready_for_training"] = training_ready
        return summary

    def print_audit_report(self) -> Dict[str, Any]:
        """Prints a comprehensive diagnostic report to stdout covering all required reporting elements."""
        audit = self.audit_entire_dataset()
        meta = audit["metadata_summary"]

        print("\n" + "=" * 70)
        print("🌾 AGRICYCLE CNN DATASET AUDIT & INTEGRITY REPORT")
        print("=" * 70)
        print(f"Dataset Root Directory       : {self.base_dir}")
        print(f"Total Registered Images (Raw): {meta['total_registered']}")
        print(f"Active Split Images          : {audit['total_active_images']} (Train: {audit['splits'].get('train', {}).get('total_images', 0)}, Val: {audit['splits'].get('validation', {}).get('total_images', 0)}, Test: {audit['splits'].get('test', {}).get('total_images', 0)})")
        print("-" * 70)
        print("🚦 STRICT OPERATIONAL READINESS GATES:")
        print(f"   • PIPELINE_READY   : {'YES' if audit['PIPELINE_READY'] else 'NO'}")
        
        train_counts = audit["splits"].get("train", {}).get("class_counts", {})
        min_train_count = min(train_counts.values()) if train_counts else 0
        train_status_str = "YES" if audit["TRAINING_READY"] else f"NO (Requires >= {MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING} verified images/class in train, currently min={min_train_count})"
        print(f"   • TRAINING_READY   : {train_status_str}")
        print(f"   • DEPLOYMENT_READY : {'YES' if audit['DEPLOYMENT_READY'] else 'NO (Requires trained production model & test evaluation metrics)'}")
        print("-" * 70)

        # 1. Global Review Status Counts
        st_counts = meta["status_counts"]
        print("📋 GLOBAL VERIFICATION STATUS:")
        print(f"   • ✅ Verified Clean (Staged in Splits) : {st_counts.get('VERIFIED', 0):>3} images")
        print(f"   • ⚠️  Awaiting Review (Held in Raw)    : {st_counts.get('NEEDS_REVIEW', 0):>3} images")
        print(f"   • ❌ Rejected (Excluded)              : {st_counts.get('REJECTED', 0):>3} images")
        print("-" * 70)

        # 2. Licence Verification Provenance
        lic_counts = meta["license_counts"]
        print("📜 LICENCE PROVENANCE AUDIT:")
        print(f"   • 🛡️  Verified Open Licence (Permitted) : {lic_counts.get('VERIFIED_OPEN_LICENSE', 0):>3} images")
        print(f"   • ⚠️  Unverified Licence (Restricted)  : {lic_counts.get('UNVERIFIED_LICENSE', 0):>3} images")
        print(f"   • ❌ Incompatible / Rejected Licence   : {lic_counts.get('REJECTED_LICENSE', 0):>3} images")
        print("-" * 70)

        # 3. Category Audit & Target Matrix
        print("📊 CATEGORY AUDIT & SHORTAGE MATRIX:")
        print(f"{'Category':<24} | {'Verified':>8} | {'Review':>6} | {'Rejected':>8} | {'Target':>6} | {'Shortage':>8}")
        print("-" * 70)
        for cat in CATEGORIES:
            c_info = meta["category_status"].get(cat, {})
            v = c_info.get("VERIFIED", 0)
            rev = c_info.get("NEEDS_REVIEW", 0)
            rej = c_info.get("REJECTED", 0)
            target = TARGET_CLASS_IMAGES.get(cat, 350)
            shortage = target - v
            print(f"{cat:<24} | {v:>8} | {rev:>6} | {rej:>8} | {target:>6} | {shortage:>8}")
        print("-" * 70)

        # 4. Confirmed vs Unconfirmed Diversity Distribution
        conf_div = meta["diversity_confirmed"]
        unconf_div = meta["diversity_unconfirmed"]
        print("🌐 IMAGE DIVERSITY DISTRIBUTION (Reported Separately):")
        print(f"   A. Human-Confirmed Diversity ({conf_div['total']} images):")
        print("      Perspective / Distance:")
        for dist, d_count in conf_div["distances"].items():
            if d_count > 0 or dist != "unspecified":
                print(f"         • {dist:<16} : {d_count:>3} images")
        print("      Environment / Setting:")
        for sett, s_count in conf_div["settings"].items():
            if s_count > 0 or sett != "unspecified":
                print(f"         • {sett:<16} : {s_count:>3} images")

        print(f"\n   B. Unconfirmed / Pending Diversity ({unconf_div['total']} images):")
        print(f"      • Unspecified Distance : {unconf_div['distances'].get('unspecified', 0):>3} images")
        print(f"      • Unspecified Setting  : {unconf_div['settings'].get('unspecified', 0):>3} images")
        print("-" * 70)

        # 5. Partition Distribution
        print("📂 ACTIVE PARTITION DISTRIBUTION (100% Verified Images & Verified Licences):")
        for split_name in ["train", "validation", "test"]:
            data = audit["splits"].get(split_name, {})
            counts = data.get("class_counts", {})
            print(f"   • [{split_name.upper():<10}] Total: {data.get('total_images', 0):>2} images | Classes: {sum(1 for c in counts.values() if c > 0)}/{len(CATEGORIES)} represented")

        # 6. Integrity and Quality Flags
        corrupt_total = sum(len(d.get("corrupt_files", [])) for d in audit["splits"].values())
        if corrupt_total > 0:
            print(f"\n❌ CORRUPTED FILES DETECTED IN ACTIVE SPLITS: {corrupt_total}")

        if audit.get("unverified_in_splits"):
            print(f"\n⚠️  UNVERIFIED IMAGES IN ACTIVE SPLITS: {len(audit['unverified_in_splits'])}")
            for item in audit["unverified_in_splits"][:5]:
                print(f"   - [{item['split']}] {item['category']}/{item['file']}: Status={item['status']}")

        if audit.get("unverified_licenses_in_splits"):
            print(f"\n🚨 UNVERIFIED LICENCES IN ACTIVE SPLITS: {len(audit['unverified_licenses_in_splits'])}")
            for item in audit["unverified_licenses_in_splits"][:5]:
                print(f"   - [{item['split']}] {item['category']}/{item['file']}: License={item['license_status']}")

        if audit["cross_split_duplicates"]:
            print(f"\n🚨 CROSS-SPLIT DUPLICATES (DATA LEAKAGE): {len(audit['cross_split_duplicates'])}")
            for leak in audit["cross_split_duplicates"]:
                print(f"   - [{leak.get('type', 'dup')}] {leak['first_seen']} <--> {leak['leaked_into']}")
        else:
            print("\n✓ Duplicate Detection: 0 cross-split duplicates found across partitions.")

        if audit.get("cross_category_duplicates"):
            print(f"\n🚨 CROSS-CATEGORY DUPLICATES IN RAW: {len(audit['cross_category_duplicates'])}")
            for dup in audit["cross_category_duplicates"][:5]:
                print(f"   - [{dup['type']}] {dup['cat_a']}/{dup['file_a']} <--> {dup['cat_b']}/{dup['file_b']}")
        else:
            print("✓ Cross-Category Check: 0 cross-category duplicates found across active classes.")

        rec = audit.get("metadata_reconciliation", {})
        print(
            f"✓ Metadata Reconciliation: {rec.get('physical_raw_count', 0)} physical raw files | "
            f"missing_active={len(rec.get('missing_active_files', []))} | "
            f"historical_rejected_missing={len(rec.get('historical_rejected_missing', []))} | "
            f"unregistered_raw={len(rec.get('unregistered_raw_files', []))}"
        )

        print("=" * 70 + "\n")
        return audit


if __name__ == "__main__":
    auditor = DatasetAuditor()
    auditor.print_audit_report()
