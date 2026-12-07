"""
AgriCycle Bulk Dataset Ingestion Pipeline (Kaggle / Mendeley / Roboflow / Local Archives).
Safely ingests large batches of images from a directory or .zip archive:
1. Maps single-category or multi-folder dataset exports to the 10 canonical AgriCycle categories.
2. Enforces strict open-licence provenance checks (defaults to UNVERIFIED_LICENSE unless explicitly confirmed).
3. Runs automated quality, decoding, blur (>= 50.0), resolution (>= 224x224), SHA-256 & perceptual dHash
   deduplication across ALL categories, plus off-topic/illustration/machinery/living-crop screening.
4. Stages valid candidates strictly as NEEDS_REVIEW (never silently auto-approved) and refreshes review sheets.
"""

import argparse
import re
import shutil
import sys
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import CATEGORIES, DATASET_DIR, METADATA_FILE, MIN_IMAGE_DIMENSION, RAW_DIR
    from .preprocessing import compute_laplacian_variance, load_and_validate_image
    from .automated_filter import compute_sha256
    from .category_verifier import verify_image_candidate
    from .dataset_loader import compute_dhash
    from .dataset_collector import (
        clean_author_name,
        evaluate_license_status,
        load_existing_metadata,
        normalize_metadata_record,
        reconcile_and_backfill_metadata,
        write_metadata_csv,
    )
    from .contact_sheet_generator import generate_all_contact_sheets
    from .review_tool import generate_high_confidence_review_queue, generate_review_report
except ImportError:
    from config import CATEGORIES, DATASET_DIR, METADATA_FILE, MIN_IMAGE_DIMENSION, RAW_DIR
    from preprocessing import compute_laplacian_variance, load_and_validate_image
    from automated_filter import compute_sha256
    from category_verifier import verify_image_candidate
    from dataset_loader import compute_dhash
    from dataset_collector import (
        clean_author_name,
        evaluate_license_status,
        load_existing_metadata,
        normalize_metadata_record,
        reconcile_and_backfill_metadata,
        write_metadata_csv,
    )
    from contact_sheet_generator import generate_all_contact_sheets
    from review_tool import generate_high_confidence_review_queue, generate_review_report


VALID_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

# Common subfolder aliases found in Kaggle / Roboflow / Mendeley public exports
SUBDIR_CATEGORY_ALIASES: Dict[str, str] = {
    "paddy_straw": "paddy_straw",
    "rice_straw": "paddy_straw",
    "rice straw": "paddy_straw",
    "paddy straw": "paddy_straw",
    "rice_husk": "rice_husk",
    "rice_hulls": "rice_husk",
    "rice_chaff": "rice_husk",
    "rice husk": "rice_husk",
    "sugarcane_bagasse": "sugarcane_bagasse",
    "bagasse": "sugarcane_bagasse",
    "coconut_husk": "coconut_husk",
    "coir": "coconut_husk",
    "coconut_coir": "coconut_husk",
    "wheat_straw": "wheat_straw",
    "wheat straw": "wheat_straw",
    "wheat_stubble": "wheat_straw",
    "groundnut_shells": "groundnut_shells",
    "peanut_shells": "groundnut_shells",
    "peanut_hulls": "groundnut_shells",
    "groundnut shells": "groundnut_shells",
    "corn_stover": "corn_stover",
    "maize_stover": "corn_stover",
    "corn_stalks": "corn_stover",
    "maize_stalks": "corn_stover",
    "areca_leaf": "areca_leaf",
    "areca_sheath": "areca_leaf",
    "areca": "areca_leaf",
    "cotton_stalk": "cotton_stalk",
    "cotton_stalks": "cotton_stalk",
    "cotton_residue": "cotton_stalk",
    "non_agricultural_waste": "non_agricultural_waste",
    "recyclable": "non_agricultural_waste",
    "r": "non_agricultural_waste",
    "plastic": "non_agricultural_waste",
    "cardboard": "non_agricultural_waste",
    "metal": "non_agricultural_waste",
    "glass": "non_agricultural_waste",
    "trash": "non_agricultural_waste",
}


def resolve_subdir_category(folder_name: str) -> Optional[str]:
    """Maps a source subdirectory name to one of the 10 canonical AgriCycle categories."""
    clean = re.sub(r"[-]+", "_", folder_name.strip().lower())
    if clean in SUBDIR_CATEGORY_ALIASES:
        return SUBDIR_CATEGORY_ALIASES[clean]
    no_space = clean.replace(" ", "_")
    if no_space in SUBDIR_CATEGORY_ALIASES:
        return SUBDIR_CATEGORY_ALIASES[no_space]
    return None


def _collect_source_files(
    source_root: Path,
    target_category: Optional[str],
    auto_subdirs: bool,
) -> Dict[str, List[Path]]:
    """Discovers image files grouped by canonical category."""
    grouped: Dict[str, List[Path]] = {cat: [] for cat in CATEGORIES}

    if target_category:
        if target_category not in CATEGORIES:
            raise ValueError(f"Unknown category '{target_category}'. Must be one of {CATEGORIES}")
        for p in sorted(source_root.rglob("*")):
            if p.is_file() and p.suffix.lower() in VALID_IMAGE_EXTS:
                grouped[target_category].append(p)
        return grouped

    if not auto_subdirs:
        raise ValueError("Provide either --category <category> or --auto-subdirs")

    for p in sorted(source_root.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in VALID_IMAGE_EXTS:
            continue
        # Walk parent directory names up to source_root looking for a category match
        rel_parts = p.relative_to(source_root).parts[:-1]
        matched_cat = None
        for part in reversed(rel_parts):
            matched_cat = resolve_subdir_category(part)
            if matched_cat:
                break
        if matched_cat:
            grouped[matched_cat].append(p)
    return grouped


def ingest_bulk_source(
    source_path: Path,
    category: Optional[str] = None,
    auto_subdirs: bool = False,
    source_platform: str = "Bulk Research Dataset",
    author: str = "Dataset Contributor",
    license_name: str = "Unspecified",
    license_url: str = "",
    confirm_open_license: bool = False,
    max_per_class: int = 300,
    refresh_reports: bool = True,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """
    Bulk ingests images from a local directory or .zip archive into dataset/raw/<category>/
    with automated quality, duplicate, and off-topic screening.
    """
    source_path = Path(source_path)
    if not source_path.exists():
        raise FileNotFoundError(f"Source path does not exist: {source_path}")

    # Strict open-licence verification: only mark VERIFIED_OPEN_LICENSE if caller
    # explicitly confirmed provenance AND evaluate_license_status passes
    if confirm_open_license:
        lic_status = evaluate_license_status(license_name, license_url)
        if lic_status != "VERIFIED_OPEN_LICENSE":
            raise ValueError(
                f"--confirm-open-license requires a valid commercial-safe open licence name and URL "
                f"(got '{license_name}' / '{license_url}' -> {lic_status})."
            )
    else:
        lic_status = "UNVERIFIED_LICENSE"

    tmp_ctx = None
    try:
        if source_path.is_file() and source_path.suffix.lower() == ".zip":
            tmp_ctx = tempfile.TemporaryDirectory()
            extract_root = Path(tmp_ctx.name)
            with zipfile.ZipFile(source_path, "r") as zf:
                zf.extractall(extract_root)
            scan_root = extract_root
        elif source_path.is_dir():
            scan_root = source_path
        else:
            raise ValueError("source_path must be a directory or a .zip archive")

        grouped = _collect_source_files(scan_root, category, auto_subdirs)

        if not dry_run:
            reconcile_and_backfill_metadata()
        records = load_existing_metadata()

        seen_sha256: Dict[str, str] = {}
        seen_dhash: Dict[str, str] = {}
        for fn, rec in records.items():
            if rec.get("sha256"):
                seen_sha256[fn] = rec["sha256"]
            if rec.get("dhash") and len(rec["dhash"]) == 16:
                seen_dhash[fn] = rec["dhash"]

        summary: Dict[str, Any] = {
            "source": str(source_path),
            "license_status_assigned": lic_status,
            "dry_run": dry_run,
            "total_scanned": 0,
            "ingested": 0,
            "rejected_quality_or_offtopic": 0,
            "duplicates_skipped": 0,
            "by_category": {cat: {"scanned": 0, "ingested": 0, "rejected": 0, "duplicates": 0} for cat in CATEGORIES},
            "rejection_flags": {},
        }

        clean_auth = clean_author_name(author)

        for cat in CATEGORIES:
            cand_files = grouped.get(cat, [])
            if not cand_files:
                continue

            cat_raw_dir = RAW_DIR / cat
            if not dry_run:
                cat_raw_dir.mkdir(parents=True, exist_ok=True)

            existing_indices = []
            if cat_raw_dir.exists():
                for p in cat_raw_dir.iterdir():
                    m = re.search(rf"{cat}_(\d+)", p.name)
                    if m:
                        existing_indices.append(int(m.group(1)))
            for fn in records:
                m = re.search(rf"{cat}_(\d+)", fn)
                if m:
                    existing_indices.append(int(m.group(1)))
            next_idx = max(existing_indices, default=0) + 1

            ingested_for_cat = 0
            for src_file in cand_files:
                if ingested_for_cat >= max_per_class:
                    break

                summary["total_scanned"] += 1
                summary["by_category"][cat]["scanned"] += 1

                img, err = load_and_validate_image(src_file)
                if err or img is None:
                    summary["rejected_quality_or_offtopic"] += 1
                    summary["by_category"][cat]["rejected"] += 1
                    summary["rejection_flags"]["CORRUPT"] = summary["rejection_flags"].get("CORRUPT", 0) + 1
                    continue

                w, h = img.size
                if w < MIN_IMAGE_DIMENSION or h < MIN_IMAGE_DIMENSION:
                    summary["rejected_quality_or_offtopic"] += 1
                    summary["by_category"][cat]["rejected"] += 1
                    summary["rejection_flags"]["UNDERSIZED"] = summary["rejection_flags"].get("UNDERSIZED", 0) + 1
                    continue

                blur_score = round(compute_laplacian_variance(img), 2)
                file_sha = compute_sha256(src_file)
                d_hash = compute_dhash(img)

                ext = src_file.suffix.lower()
                if ext not in VALID_IMAGE_EXTS:
                    ext = ".jpg"
                clean_name = f"{cat}_{next_idx:03d}{ext}"
                while clean_name in records or (cat_raw_dir / clean_name).exists():
                    next_idx += 1
                    clean_name = f"{cat}_{next_idx:03d}{ext}"

                temp_meta = {
                    "filename": clean_name,
                    "category": cat,
                    "source_platform": source_platform,
                    "source_id": f"bulk:{src_file.name}",
                    "source_title": src_file.stem.replace("_", " ").replace("-", " ")[:160],
                    "source_url": f"local://{src_file.name}",
                    "author": clean_auth,
                    "license_name": license_name,
                    "license_url": license_url,
                    "license_status": lic_status,
                    "image_width": w,
                    "image_height": h,
                    "blur_score": blur_score,
                    "sha256": file_sha,
                    "dhash": d_hash,
                    "notes": f"Bulk ingest from {source_platform} | Author: {clean_auth}",
                }

                verdict = verify_image_candidate(
                    src_file,
                    cat,
                    temp_meta,
                    registered_hashes=seen_dhash,
                    registered_sha256=seen_sha256,
                )

                if verdict["confidence_level"] == "LOW":
                    flag = verdict["flags"][0] if verdict["flags"] else "LOW_CONFIDENCE"
                    summary["rejection_flags"][flag] = summary["rejection_flags"].get(flag, 0) + 1
                    if "DUPLICATE" in flag:
                        summary["duplicates_skipped"] += 1
                        summary["by_category"][cat]["duplicates"] += 1
                    else:
                        summary["rejected_quality_or_offtopic"] += 1
                        summary["by_category"][cat]["rejected"] += 1
                    continue

                seen_sha256[clean_name] = file_sha
                seen_dhash[clean_name] = d_hash

                if not dry_run:
                    dest_file = cat_raw_dir / clean_name
                    shutil.copy2(src_file, dest_file)
                    records[clean_name] = normalize_metadata_record({
                        "filename": clean_name,
                        "rel_path": str(dest_file.relative_to(DATASET_DIR)).replace("\\", "/"),
                        "category": cat,
                        "source_platform": source_platform,
                        "source_id": f"bulk:{src_file.name}",
                        "source_title": temp_meta["source_title"],
                        "source_url": f"local://{src_file.name}",
                        "author": clean_auth,
                        "license_name": license_name,
                        "license_url": license_url,
                        "license_status": lic_status,
                        "image_width": w,
                        "image_height": h,
                        "blur_score": blur_score,
                        "sha256": file_sha,
                        "dhash": d_hash,
                        "downloaded_at": datetime.now(timezone.utc).isoformat(),
                        "distance_view": "unspecified",
                        "setting": "unspecified",
                        "diversity_verified": "NO",
                        "verification_status": "NEEDS_REVIEW",
                        "decision_source": "bulk_dataset_ingest",
                        "confidence_level": verdict["confidence_level"],
                        "rejection_reason": "",
                        "notes": f"Author: {clean_auth} | Bulk ingest ({source_platform}) | Blur: {blur_score} | Conf: {verdict['confidence_level']}",
                    })

                next_idx += 1
                ingested_for_cat += 1
                summary["ingested"] += 1
                summary["by_category"][cat]["ingested"] += 1

        if not dry_run and summary["ingested"] > 0:
            write_metadata_csv(records)
            if refresh_reports:
                generate_review_report()
                generate_high_confidence_review_queue()
                generate_all_contact_sheets()

        return summary
    finally:
        if tmp_ctx is not None:
            tmp_ctx.cleanup()


def main():
    parser = argparse.ArgumentParser(description="AgriCycle Bulk Dataset Ingestion Tool (Folder or ZIP)")
    parser.add_argument("source", help="Path to extracted directory or .zip archive")
    parser.add_argument("--category", choices=CATEGORIES, default=None, help="Ingest all matching images into one target category")
    parser.add_argument("--auto-subdirs", action="store_true", help="Automatically map subfolder names to AgriCycle categories")
    parser.add_argument("--platform", default="Kaggle / Research Archive", help="Source platform name")
    parser.add_argument("--author", default="Dataset Contributor", help="Author or dataset maintainer attribution")
    parser.add_argument("--license-name", default="Unspecified", help="Exact licence name (e.g. CC0, CC BY 4.0)")
    parser.add_argument("--license-url", default="", help="Official licence URL")
    parser.add_argument("--confirm-open-license", action="store_true", help="Mark VERIFIED_OPEN_LICENSE after validating licence name & URL")
    parser.add_argument("--max-per-class", type=int, default=300, help="Maximum accepted images per category (default 300)")
    parser.add_argument("--dry-run", action="store_true", help="Screen and count candidates without modifying dataset files")
    args = parser.parse_args()

    res = ingest_bulk_source(
        source_path=Path(args.source),
        category=args.category,
        auto_subdirs=args.auto_subdirs,
        source_platform=args.platform,
        author=args.author,
        license_name=args.license_name,
        license_url=args.license_url,
        confirm_open_license=args.confirm_open_license,
        max_per_class=args.max_per_class,
        dry_run=args.dry_run,
    )
    print(
        f"\n✓ Bulk ingestion complete (dry_run={res['dry_run']}): "
        f"scanned={res['total_scanned']} | ingested={res['ingested']} | "
        f"duplicates_skipped={res['duplicates_skipped']} | rejected={res['rejected_quality_or_offtopic']}"
    )


if __name__ == "__main__":
    main()
