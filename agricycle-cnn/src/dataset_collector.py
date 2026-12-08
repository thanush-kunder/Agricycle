"""
AgriCycle Real Dataset Collector & Provenance Logger.
Collects verified, openly licensed agricultural residue images from Wikimedia Commons and Openverse,
supports local research batch ingestion (Kaggle/Roboflow/Mendeley), executes quality & diversity audits,
logs complete attribution to dataset/image_metadata.csv, and stages verified images into reproducible splits.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import os
import sys
import re
import time
import json
import csv
import shutil
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Any, Optional, Tuple, Set
import random
from PIL import Image

# Setup sys.path for direct script execution
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        CATEGORIES,
        DATASET_DIR,
        RAW_DIR,
        TRAIN_DIR,
        VAL_DIR,
        TEST_DIR,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        MIN_IMAGE_DIMENSION,
        MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING,
        RANDOM_SEED,
        METADATA_FILE,
        METADATA_FIELDNAMES,
        DIVERSITY_DISTANCES,
        DIVERSITY_SETTINGS,
        CATEGORY_SEARCH_QUERIES,
        VERIFIED_OPEN_LICENSES,
        CANONICAL_OPEN_LICENSE_URLS,
        VALID_LICENSE_STATUSES,
    )
    from .preprocessing import (
        load_and_validate_image,
        compute_laplacian_variance,
    )
    from .dataset_loader import compute_dhash, hamming_distance
    from .automated_filter import compute_sha256, evaluate_image_quality
    from .category_verifier import verify_image_candidate
except ImportError:
    from config import (
        CATEGORIES,
        DATASET_DIR,
        RAW_DIR,
        TRAIN_DIR,
        VAL_DIR,
        TEST_DIR,
        MIN_BLUR_LAPLACIAN_VARIANCE,
        MIN_IMAGE_DIMENSION,
        MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING,
        RANDOM_SEED,
        METADATA_FILE,
        METADATA_FIELDNAMES,
        DIVERSITY_DISTANCES,
        DIVERSITY_SETTINGS,
        CATEGORY_SEARCH_QUERIES,
        VERIFIED_OPEN_LICENSES,
        CANONICAL_OPEN_LICENSE_URLS,
        VALID_LICENSE_STATUSES,
    )
    from preprocessing import (
        load_and_validate_image,
        compute_laplacian_variance,
    )
    from dataset_loader import compute_dhash, hamming_distance
    from automated_filter import compute_sha256, evaluate_image_quality
    from category_verifier import verify_image_candidate

USER_AGENT = "AgriCycleResearchBot/1.0 (https://github.com/thanush-kunder/Agricycle; academic agricultural research)"

# Negative keywords to prevent downloading off-topic, machinery patent drawings, or sketches
NEGATIVE_KEYWORDS: Set[str] = {
    "drawing",
    "engraving",
    "illustration",
    "patent",
    "hat",
    "crib",
    "mushroom",
    "monument",
    "painting",
    "sculpture",
    "portrait",
    "minister",
    "review meeting",
    "clothing",
    "apparel",
    "diagram",
    "postage stamp",
    "coin",
    "sketch",
    "logo",
    "vector",
    "machinery",
    "tractor",
    "combine harvester",
    "plow",
    "thresher",
    "baler",
    "doll",
    "toy",
    "basket",
    "handicraft",
    "hats",
    "tableware",
    "cutlery",
    "plate",
    "cup",
    "spoon",
    "bowl",
    "flower",
    "blossom",
    "garden",
    "park",
    "person",
    "fashion",
    "costume",
    "architecture",
    "building",
    "interior",
    "infographic",
    "clipart",
    "cartoon",
}


SKIPPED_CACHE_FILE = DATASET_DIR / ".collector_skipped_urls.json"


def clean_author_name(raw_author: str) -> str:
    """Strips HTML tags/whitespace from author metadata."""
    cleaned = re.sub(r"<[^>]+>", " ", str(raw_author or ""))
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:120] if cleaned else "Unknown Author"


def normalize_metadata_record(rec: Dict[str, Any]) -> Dict[str, Any]:
    """Normalizes a metadata dictionary to match METADATA_FIELDNAMES without dropping values."""
    normalized: Dict[str, Any] = {}
    for field in METADATA_FIELDNAMES:
        val = rec.get(field, "")
        normalized[field] = "" if val is None else val
    return normalized


def write_metadata_csv(records: Dict[str, Dict[str, Any]], filepath: Path = METADATA_FILE) -> None:
    """Atomically writes metadata registry using canonical METADATA_FIELDNAMES."""
    filepath.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = filepath.with_suffix(".csv.tmp")
    with open(tmp_path, "w", newline="", encoding="utf-8") as csvfile:
        writer = csv.DictWriter(csvfile, fieldnames=METADATA_FIELDNAMES, extrasaction="ignore")
        writer.writeheader()
        for rec in records.values():
            writer.writerow(normalize_metadata_record(rec))
    tmp_path.replace(filepath)


def load_existing_metadata() -> Dict[str, Dict[str, Any]]:
    """Loads existing image metadata to preserve manual audits and notes."""
    if not METADATA_FILE.exists():
        return {}

    existing: Dict[str, Dict[str, Any]] = {}
    try:
        with open(METADATA_FILE, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                fn = row.get("filename")
                if fn:
                    existing[fn] = normalize_metadata_record(row)
    except Exception as e:
        print(f"   ⚠️ Could not read existing metadata file: {e}")
    return existing


def evaluate_license_status(license_name: str, license_url: str) -> str:
    """
    Strictly evaluates whether an image holds a confirmed commercial-safe open licence.
    Never treats unknown, empty, or URL-less licences as open.
    Returns VERIFIED_OPEN_LICENSE, UNVERIFIED_LICENSE, or REJECTED_LICENSE.
    """
    if not license_name or not license_url:
        return "UNVERIFIED_LICENSE"

    upper_name = str(license_name).upper().strip()
    lower_url = str(license_url).lower().strip()

    if upper_name in {"UNKNOWN", "UNSPECIFIED", "UNSPECIFIED / USER ENTERED", "NONE", "N/A", "COPYRIGHTED"}:
        return "UNVERIFIED_LICENSE"

    if any(bad in upper_name for bad in [
        "-NC", "NON-COMMERCIAL", "NONCOMMERCIAL", "-ND", "NO DERIVATIVES",
        "NODERIVS", "ALL RIGHTS RESERVED", "FAIR USE", "RESTRICTED",
    ]):
        return "REJECTED_LICENSE"

    has_valid_url = lower_url.startswith("http://") or lower_url.startswith("https://")
    if not has_valid_url or lower_url.rstrip("/") in {"https://creativecommons.org/licenses", "http://creativecommons.org/licenses"}:
        return "UNVERIFIED_LICENSE"

    # Short Openverse/Wikimedia codes (BY, BY-SA, CC0, PDM) require a matching canonical open-licence URL
    short_code_domains = {
        "BY": ("creativecommons.org/licenses/by/",),
        "BY-SA": ("creativecommons.org/licenses/by-sa/",),
        "CC0": ("creativecommons.org/publicdomain/zero/",),
        "PDM": ("creativecommons.org/publicdomain/mark/",),
    }
    if upper_name in short_code_domains:
        expected_domains = short_code_domains[upper_name]
        if any(dom in lower_url for dom in expected_domains) and "by-nc" not in lower_url and "by-nd" not in lower_url:
            return "VERIFIED_OPEN_LICENSE"
        return "UNVERIFIED_LICENSE"

    if upper_name in {"MIT", "MIT LICENSE"}:
        if "opensource.org/licenses/mit" in lower_url:
            return "VERIFIED_OPEN_LICENSE"
        return "UNVERIFIED_LICENSE"

    is_open = any(lic in upper_name for lic in VERIFIED_OPEN_LICENSES)
    if is_open:
        if "creativecommons.org/licenses/by-nc" in lower_url or "creativecommons.org/licenses/by-nd" in lower_url:
            return "REJECTED_LICENSE"
        if any(dom in lower_url for dom in CANONICAL_OPEN_LICENSE_URLS) or "commons.wikimedia.org/" in lower_url or "opensource.org/" in lower_url:
            return "VERIFIED_OPEN_LICENSE"
        # Allow explicit CC/PD versioned names on recognized open-licence URLs (e.g. country-ported CC URLs)
        if "creativecommons.org/" in lower_url:
            return "VERIFIED_OPEN_LICENSE"
        return "UNVERIFIED_LICENSE"

    return "UNVERIFIED_LICENSE"


def query_wikimedia_images(
    query: str,
    limit: int = 6,
    max_retries: int = 3,
    backoff_factor: float = 1.5,
) -> List[Dict[str, Any]]:
    """
    Queries Wikimedia Commons API for files matching query with retry logic.
    Filters out non-photographic MIME types, negative keywords, and unverified licences
    BEFORE any download is attempted.
    """
    encoded_query = urllib.parse.quote(query.strip())
    api_url = (
        f"https://commons.wikimedia.org/w/api.php?action=query&format=json"
        f"&generator=search&gsrnamespace=6&gsrsearch={encoded_query}&gsrlimit={limit}"
        f"&prop=imageinfo&iiprop=url|size|mime|extmetadata"
    )

    req = urllib.request.Request(api_url, headers={"User-Agent": USER_AGENT})
    results = []

    for attempt in range(max_retries):
        try:
            with urllib.request.urlopen(req, timeout=12) as response:
                payload = json.loads(response.read().decode("utf-8"))
                pages = payload.get("query", {}).get("pages", {})

                for page_id, page_data in pages.items():
                    imageinfo = page_data.get("imageinfo", [])
                    if not imageinfo:
                        continue

                    info = imageinfo[0]
                    mime = info.get("mime", "").lower()
                    title = page_data.get("title", f"File_{page_id}")
                    lower_title = title.lower()

                    if not any(fmt in mime for fmt in ["jpeg", "jpg", "png", "webp"]):
                        continue

                    if any(bad_word in lower_title for bad_word in NEGATIVE_KEYWORDS):
                        continue

                    url = info.get("url")
                    if not url:
                        continue

                    extmeta = info.get("extmetadata", {}) or {}
                    license_short = str(extmeta.get("LicenseShortName", {}).get("value", "") or "").strip()
                    license_url = str(extmeta.get("LicenseUrl", {}).get("value", "") or "").strip()
                    if not license_url and "public domain" in license_short.lower():
                        desc_url = str(info.get("descriptionurl", "") or "").strip()
                        if desc_url.startswith("https://commons.wikimedia.org/") and str(extmeta.get("Copyrighted", {}).get("value", "")).lower() == "false":
                            license_url = "https://creativecommons.org/publicdomain/mark/1.0/"

                    if evaluate_license_status(license_short, license_url) != "VERIFIED_OPEN_LICENSE":
                        continue

                    artist_raw = extmeta.get("Artist", {}).get("value", "") or ""
                    artist = clean_author_name(artist_raw)

                    results.append({
                        "platform": "Wikimedia Commons",
                        "source_id": f"wikimedia:{page_id}",
                        "title": title,
                        "url": url,
                        "size_bytes": info.get("size", 0),
                        "width": info.get("width", 0),
                        "height": info.get("height", 0),
                        "license": license_short,
                        "license_url": license_url,
                        "artist": artist,
                    })
                return results

        except urllib.error.HTTPError as http_err:
            if http_err.code == 429:
                wait_time = (backoff_factor ** (attempt + 1)) * 2.0
                print(f"   ⚠️ Rate limit (429) on query '{query}'. Backing off {wait_time:.1f}s...")
                time.sleep(wait_time)
            else:
                print(f"   ⚠️ HTTP Error {http_err.code} on query '{query}': {http_err.reason}")
                break
        except Exception as e:
            if attempt == max_retries - 1:
                print(f"   ⚠️ Wikimedia search query '{query}' failed after {max_retries} attempts: {e}")
            time.sleep(backoff_factor ** attempt)

    return results


def query_openverse_images(
    query: str,
    limit: int = 5,
    max_retries: int = 2,
    backoff_factor: float = 1.5,
) -> List[Dict[str, Any]]:
    """
    Queries Openverse API (openly licensed public images).
    Rejects any candidate whose licence or licence URL cannot be explicitly verified.
    """
    encoded_query = urllib.parse.quote(query.strip())
    api_url = (
        f"https://api.openverse.org/v1/images/?q={encoded_query}&page_size={limit}"
        f"&license_type=commercial,modification"
    )

    req = urllib.request.Request(api_url, headers={"User-Agent": USER_AGENT})
    results = []

    for attempt in range(max_retries):
        try:
            with urllib.request.urlopen(req, timeout=10) as response:
                payload = json.loads(response.read().decode("utf-8"))
                items = payload.get("results", [])

                for item in items:
                    url = item.get("url")
                    if not url:
                        continue
                    title = str(item.get("title") or "Openverse Image")
                    lower_title = title.lower()

                    if any(bad_word in lower_title for bad_word in NEGATIVE_KEYWORDS):
                        continue

                    license_code = str(item.get("license") or "").upper().strip()
                    license_url = str(item.get("license_url") or "").strip()
                    if evaluate_license_status(license_code, license_url) != "VERIFIED_OPEN_LICENSE":
                        continue

                    creator = clean_author_name(item.get("creator") or "")
                    item_id = str(item.get("id") or "")

                    results.append({
                        "platform": "Openverse",
                        "source_id": f"openverse:{item_id}" if item_id else "",
                        "title": title,
                        "url": url,
                        "size_bytes": item.get("filesize", 0),
                        "width": item.get("width", 0),
                        "height": item.get("height", 0),
                        "license": license_code,
                        "license_url": license_url,
                        "artist": creator,
                    })
                return results
        except Exception:
            time.sleep(backoff_factor ** attempt)

    return results


def download_image_file(
    url: str,
    dest_path: Path,
    max_retries: int = 3,
    min_bytes: int = 4096,
    max_bytes: int = 15 * 1024 * 1024,
) -> bool:
    """Downloads an image from URL to local file path safely with retries and bounds checking."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})

    for attempt in range(max_retries):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp, open(dest_path, "wb") as out_f:
                data = resp.read(max_bytes + 1024)
                if len(data) < min_bytes or len(data) > max_bytes:
                    if dest_path.exists():
                        dest_path.unlink()
                    return False
                out_f.write(data)
            return True
        except urllib.error.HTTPError as http_err:
            if http_err.code == 429:
                time.sleep(2.0 * (attempt + 1))
            else:
                break
        except Exception:
            if attempt < max_retries - 1:
                time.sleep(1.0 * (attempt + 1))

    if dest_path.exists():
        dest_path.unlink()
    return False


def cluster_images_by_provenance(
    files: List[Path],
    metadata: Dict[str, Dict[str, Any]],
    hamming_threshold: int = 8,
) -> List[List[Path]]:
    """
    Groups verified images into disjoint clusters to strictly prevent data leakage across splits.
    Two images are joined into the same cluster if:
    1. Their SHA-256 hash matches or perceptual dHash Hamming distance <= hamming_threshold (near-duplicates / crops).
    2. They share the same non-Wikimedia capture photoshoot/base URL series.
    3. They share the same known author and common title prefix (e.g. multi-angle upload bursts).
    All images within a cluster are guaranteed to be assigned to the SAME partition.
    """
    if not files:
        return []

    hashes: Dict[str, str] = {}
    sha_map: Dict[str, str] = {}
    source_groups: Dict[str, str] = {}
    author_title_keys: Dict[str, Tuple[str, str]] = {}

    for f in files:
        rec = metadata.get(f.name, {})
        if rec.get("dhash") and len(rec["dhash"]) == 16:
            hashes[f.name] = rec["dhash"]
        else:
            try:
                im, err = load_and_validate_image(f)
                if not err:
                    hashes[f.name] = compute_dhash(im)
            except Exception:
                pass

        if rec.get("sha256"):
            sha_map[f.name] = rec["sha256"]
        else:
            try:
                sha_map[f.name] = compute_sha256(f)
            except Exception:
                pass

        url = rec.get("source_url", "")
        base_src = url.split("?")[0].rsplit("/", 1)[0] if url else f.name
        source_groups[f.name] = base_src

        author = (rec.get("author") or "").strip().lower()
        title_clean = re.sub(r"[^a-z0-9]+", " ", (rec.get("source_title") or "").lower()).strip()
        prefix = " ".join(title_clean.split()[:3])
        if author and author not in {"unknown", "unknown author", "contributor"} and len(prefix) >= 8:
            author_title_keys[f.name] = (author, prefix)

    parent = {f.name: f.name for f in files}

    def find(item: str) -> str:
        if parent[item] != item:
            parent[item] = find(parent[item])
        return parent[item]

    def union(item1: str, item2: str):
        root1 = find(item1)
        root2 = find(item2)
        if root1 != root2:
            parent[root2] = root1

    file_names = [f.name for f in files]
    for i in range(len(file_names)):
        for j in range(i + 1, len(file_names)):
            fn1, fn2 = file_names[i], file_names[j]
            s1, s2 = sha_map.get(fn1), sha_map.get(fn2)
            h1, h2 = hashes.get(fn1), hashes.get(fn2)
            if s1 and s2 and s1 == s2:
                union(fn1, fn2)
            elif h1 and h2 and hamming_distance(h1, h2) <= hamming_threshold:
                union(fn1, fn2)
            elif (
                source_groups.get(fn1)
                and source_groups.get(fn2)
                and "wikimedia.org" not in source_groups[fn1]
                and not source_groups[fn1].startswith("local:")
                and source_groups[fn1] == source_groups[fn2]
            ):
                union(fn1, fn2)
            elif fn1 in author_title_keys and author_title_keys.get(fn1) == author_title_keys.get(fn2):
                union(fn1, fn2)

    clusters_map: Dict[str, List[Path]] = {}
    for f in files:
        root = find(f.name)
        if root not in clusters_map:
            clusters_map[root] = []
        clusters_map[root].append(f)

    return [clusters_map[k] for k in sorted(clusters_map.keys())]


def reconcile_and_backfill_metadata() -> Dict[str, Any]:
    """
    Reconciles image_metadata.csv with physical files on disk and migrates all rows
    to the expanded METADATA_FIELDNAMES schema WITHOUT modifying or deleting any
    historical human decisions (VERIFIED/REJECTED).
    """
    records = load_existing_metadata()
    stats = {
        "total_rows": len(records),
        "backfilled_hashes": 0,
        "backfilled_authors": 0,
        "missing_on_disk": [],
        "unregistered_registered": 0,
    }

    for fn, rec in records.items():
        # Extract author from historical notes if missing
        if not rec.get("author"):
            notes = rec.get("notes", "")
            m = re.search(r"Author:\s*([^|]+)", notes)
            if m:
                rec["author"] = clean_author_name(m.group(1))
                stats["backfilled_authors"] += 1

        if not rec.get("decision_source"):
            vstat = rec.get("verification_status", "NEEDS_REVIEW")
            if vstat == "VERIFIED":
                rec["decision_source"] = "human_verified"
            elif vstat == "REJECTED":
                rec["decision_source"] = "historical_rejected"
            else:
                rec["decision_source"] = "pending_review"

        rel_path = rec.get("rel_path") or f"raw/{rec.get('category', '')}/{fn}"
        rec["rel_path"] = rel_path
        img_path = DATASET_DIR / rel_path
        if img_path.exists():
            updated_hash = False
            if not rec.get("sha256"):
                try:
                    rec["sha256"] = compute_sha256(img_path)
                    updated_hash = True
                except Exception:
                    pass
            if not rec.get("dhash"):
                im, err = load_and_validate_image(img_path)
                if not err and im is not None:
                    rec["dhash"] = compute_dhash(im)
                    updated_hash = True
            if updated_hash:
                stats["backfilled_hashes"] += 1
        else:
            stats["missing_on_disk"].append({
                "filename": fn,
                "category": rec.get("category", ""),
                "verification_status": rec.get("verification_status", ""),
            })

    # Register any orphan raw files present on disk safely as NEEDS_REVIEW / UNVERIFIED_LICENSE
    for cat in CATEGORIES:
        cat_raw_dir = RAW_DIR / cat
        if not cat_raw_dir.exists():
            continue
        for img_path in sorted(cat_raw_dir.iterdir()):
            if not img_path.is_file() or img_path.name.startswith("."):
                continue
            if img_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            if img_path.name not in records:
                im, err = load_and_validate_image(img_path)
                w, h = im.size if (im is not None and not err) else (0, 0)
                blur = round(compute_laplacian_variance(im), 2) if (im is not None and not err) else 0.0
                dh = compute_dhash(im) if (im is not None and not err) else ""
                try:
                    sha = compute_sha256(img_path)
                except Exception:
                    sha = ""
                records[img_path.name] = normalize_metadata_record({
                    "filename": img_path.name,
                    "rel_path": str(img_path.relative_to(DATASET_DIR)).replace("\\", "/"),
                    "category": cat,
                    "source_platform": "Local Raw Disk",
                    "source_id": "",
                    "source_title": img_path.name,
                    "source_url": f"local://{img_path.name}",
                    "author": "Unknown Author",
                    "license_name": "Unknown",
                    "license_url": "",
                    "license_status": "UNVERIFIED_LICENSE",
                    "image_width": w,
                    "image_height": h,
                    "blur_score": blur,
                    "sha256": sha,
                    "dhash": dh,
                    "downloaded_at": datetime.now(timezone.utc).isoformat(),
                    "distance_view": "unspecified",
                    "setting": "unspecified",
                    "diversity_verified": "NO",
                    "verification_status": "REJECTED" if err else "NEEDS_REVIEW",
                    "decision_source": "reconciliation_scan",
                    "confidence_level": "LOW" if err else "MEDIUM",
                    "rejection_reason": f"Corrupt/unreadable image: {err}" if err else "",
                    "notes": "Registered by disk reconciliation scan; requires manual licence and category review.",
                })
                stats["unregistered_registered"] += 1

    write_metadata_csv(records)
    print(
        f"✓ Metadata reconciliation complete: {len(records)} records | "
        f"hashes backfilled={stats['backfilled_hashes']} | "
        f"missing_on_disk={len(stats['missing_on_disk'])} | "
        f"unregistered_added={stats['unregistered_registered']}"
    )
    return stats


def sync_splits_from_metadata() -> Dict[str, int]:
    """
    Synchronizes train/validation/test folders strictly based on image_metadata.csv.
    Purges any REJECTED or NEEDS_REVIEW files from active train/validation/test splits.
    Stages ONLY images with verification_status == 'VERIFIED' AND license_status == 'VERIFIED_OPEN_LICENSE'.
    Enforces cluster-aware partitioning to prevent near-duplicate leakage across splits.
    """
    print("\n📂 Synchronizing verified dataset splits from metadata...")
    existing_meta = load_existing_metadata()

    # Clear current contents of split folders to eliminate non-verified images
    for split_dir in [TRAIN_DIR, VAL_DIR, TEST_DIR]:
        for cat in CATEGORIES:
            cat_split = split_dir / cat
            if cat_split.exists():
                for item in cat_split.iterdir():
                    if item.is_file() and not item.name.startswith("."):
                        item.unlink()

    rng = random.Random(RANDOM_SEED)
    split_counts = {"train": 0, "validation": 0, "test": 0}

    for cat in CATEGORIES:
        cat_verified_files = []
        for filename, rec in existing_meta.items():
            if (
                rec.get("category") == cat
                and rec.get("verification_status") == "VERIFIED"
                and rec.get("license_status") == "VERIFIED_OPEN_LICENSE"
            ):
                raw_file = RAW_DIR / cat / filename
                if raw_file.exists():
                    cat_verified_files.append(raw_file)

        # Sort first for deterministic reproducible baseline
        cat_verified_files.sort(key=lambda x: x.name)
        n = len(cat_verified_files)
        if n == 0:
            continue

        # Cluster files to prevent near-duplicate and same-photoshoot leakage
        clusters = cluster_images_by_provenance(cat_verified_files, existing_meta, hamming_threshold=8)
        rng.shuffle(clusters)
        n_clusters = len(clusters)

        train_files: List[Path] = []
        val_files: List[Path] = []
        test_files: List[Path] = []

        if n >= 6 and n_clusters >= 3:
            target_train = int(round(n * 0.70))
            target_val = max(1, int(round(n * 0.15)))

            curr_train = 0
            curr_val = 0
            for cluster in clusters:
                c_len = len(cluster)
                if curr_train + c_len <= target_train or not train_files:
                    train_files.extend(cluster)
                    curr_train += c_len
                elif curr_val + c_len <= target_val or not val_files:
                    val_files.extend(cluster)
                    curr_val += c_len
                else:
                    test_files.extend(cluster)

            if not test_files and len(train_files) > 1:
                # Displace last cluster to ensure test isolation
                test_files.append(train_files.pop())
        elif n >= 3 and n_clusters >= 3:
            test_files.extend(clusters[-1])
            val_files.extend(clusters[-2])
            for c in clusters[:-2]:
                train_files.extend(c)
        else:
            for c in clusters:
                train_files.extend(c)

        for f in train_files:
            dest = TRAIN_DIR / cat / f.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, dest)
            split_counts["train"] += 1

        for f in val_files:
            dest = VAL_DIR / cat / f.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, dest)
            split_counts["validation"] += 1

        for f in test_files:
            dest = TEST_DIR / cat / f.name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, dest)
            split_counts["test"] += 1

    print("✓ Split synchronization complete:")
    print(f"   • Train images      : {split_counts['train']}")
    print(f"   • Validation images : {split_counts['validation']}")
    print(f"   • Test images       : {split_counts['test']}")
    return split_counts


def ingest_local_batch(
    source_dir: Path,
    category: str,
    source_platform: str = "Research Dataset",
    license_name: str = "Unspecified / User Entered",
    license_url: str = "",
    default_distance: str = "unspecified",
    default_setting: str = "unspecified",
) -> Dict[str, int]:
    """
    Ingests local batches of images (e.g. from Kaggle/Roboflow/Mendeley zip extracts).
    Validates dimensions, blur, decodability, detects duplicates via dHash,
    copies to dataset/raw/<category>/, and records metadata as NEEDS_REVIEW with UNVERIFIED_LICENSE.
    User-entered licence information is never automatically treated as verified.
    """
    source_dir = Path(source_dir)
    if not source_dir.exists():
        print(f"❌ Source directory does not exist: {source_dir}")
        return {"ingested": 0, "duplicates": 0, "corrupted": 0}

    if category not in CATEGORIES:
        print(f"❌ Invalid AgriCycle category: {category}")
        return {"ingested": 0, "duplicates": 0, "corrupted": 0}

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    cat_raw_dir = RAW_DIR / category
    cat_raw_dir.mkdir(parents=True, exist_ok=True)

    existing_meta = load_existing_metadata()
    seen_hashes: Dict[str, str] = {}

    for cat in CATEGORIES:
        c_dir = RAW_DIR / cat
        if not c_dir.exists():
            continue
        for p in c_dir.iterdir():
            if p.is_file() and not p.name.startswith("."):
                im, err = load_and_validate_image(p)
                if not err:
                    seen_hashes[compute_dhash(im)] = p.name

    stats = {"ingested": 0, "duplicates": 0, "corrupted": 0}
    existing_files = [f for f in cat_raw_dir.iterdir() if f.is_file() and not f.name.startswith(".")]
    next_idx = len(existing_files) + 1

    valid_exts = {".jpg", ".jpeg", ".png", ".webp"}
    candidates = [f for f in source_dir.iterdir() if f.is_file() and f.suffix.lower() in valid_exts]

    print(f"\n📦 Ingesting local batch of {len(candidates)} images for [{category}]...")

    for cand in candidates:
        img, err = load_and_validate_image(cand)
        if err:
            stats["corrupted"] += 1
            continue

        w, h = img.size
        if w < MIN_IMAGE_DIMENSION or h < MIN_IMAGE_DIMENSION:
            stats["corrupted"] += 1
            continue

        h_val = compute_dhash(img)
        is_dup = False
        for ex_hash, ex_file in seen_hashes.items():
            if hamming_distance(h_val, ex_hash) <= 4:
                is_dup = True
                stats["duplicates"] += 1
                break
        if is_dup:
            continue

        blur_score = round(compute_laplacian_variance(img), 2)
        d_hash = compute_dhash(img)
        clean_name = f"{category}_{next_idx:03d}{cand.suffix.lower()}"
        dest_file = cat_raw_dir / clean_name
        shutil.copy2(cand, dest_file)
        file_sha = compute_sha256(dest_file)
        seen_hashes[d_hash] = clean_name
        next_idx += 1
        stats["ingested"] += 1

        # Local user-entered batches are strictly marked UNVERIFIED_LICENSE and diversity_verified=NO
        rec = normalize_metadata_record({
            "filename": clean_name,
            "rel_path": str(dest_file.relative_to(DATASET_DIR)).replace("\\", "/"),
            "category": category,
            "source_platform": source_platform,
            "source_id": "",
            "source_title": cand.name,
            "source_url": f"local://{cand.name}",
            "author": "Local Upload",
            "license_name": license_name if license_name else "Unknown",
            "license_url": license_url if license_url else "None",
            "license_status": "UNVERIFIED_LICENSE",
            "image_width": w,
            "image_height": h,
            "blur_score": blur_score,
            "sha256": file_sha,
            "dhash": d_hash,
            "downloaded_at": datetime.now(timezone.utc).isoformat(),
            "distance_view": default_distance,
            "setting": default_setting,
            "diversity_verified": "NO",
            "verification_status": "NEEDS_REVIEW",
            "decision_source": "local_batch_ingestion",
            "confidence_level": "MEDIUM",
            "rejection_reason": "",
            "notes": "Ingested from local batch; queued for manual visual and licence verification.",
        })
        existing_meta[clean_name] = rec

    # Write metadata
    write_metadata_csv(existing_meta)

    print(f"✓ Ingestion complete: {stats['ingested']} queued, {stats['duplicates']} duplicates skipped, {stats['corrupted']} corrupted/undersized.")
    return stats


def _load_skipped_cache() -> Dict[str, str]:
    if SKIPPED_CACHE_FILE.exists():
        try:
            with open(SKIPPED_CACHE_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, dict):
                    return data
        except Exception:
            pass
    return {}


def _save_skipped_cache(cache: Dict[str, str]) -> None:
    try:
        SKIPPED_CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(SKIPPED_CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(cache, f, indent=2)
    except Exception:
        pass


def collect_dataset(
    target_additional_per_category: int = 10,
    candidates_per_query: int = 8,
    categories: Optional[List[str]] = None,
    max_per_author_per_category: int = 3,
    use_skipped_cache: bool = True,
) -> Dict[str, Any]:
    """
    Automated Agricultural Dataset Expansion & Screening Pipeline:
    1. Preserves all existing records & historical human decisions (never overwrites VERIFIED/REJECTED).
    2. Prioritizes categories with largest verified-image shortages toward threshold (>= 200/class).
    3. Queries Wikimedia Commons and Openverse APIs and enforces explicit open-licence checks BEFORE download.
    4. Applies author concentration caps, URL/source_id idempotency, SHA-256 & perceptual dHash deduplication.
    5. Executes full automated quality + category verification on downloaded candidates:
       - Rejects corrupt, undersized, blurry, duplicate, illustrations/screenshots, machinery/manufactured, living crops.
       - Never auto-approves images as VERIFIED; routes HIGH shortlist and MEDIUM uncertain candidates to NEEDS_REVIEW.
    6. Synchronizes train/validation/test splits strictly with VERIFIED + VERIFIED_OPEN_LICENSE images.
    """
    print("\n" + "=" * 65)
    print("🌾 AGRICYCLE: AUTOMATED DATASET COLLECTION & SCREENING PIPELINE")
    print("=" * 65)

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    reconcile_and_backfill_metadata()
    existing_meta = load_existing_metadata()
    metadata_records: Dict[str, Dict[str, Any]] = dict(existing_meta)

    skipped_cache = _load_skipped_cache() if use_skipped_cache else {}

    # Compute current verified counts to order categories by shortage (largest deficit first)
    verified_counts: Dict[str, int] = {cat: 0 for cat in CATEGORIES}
    for rec in existing_meta.values():
        cat = rec.get("category", "")
        if (
            cat in verified_counts
            and rec.get("verification_status") == "VERIFIED"
            and rec.get("license_status") == "VERIFIED_OPEN_LICENSE"
        ):
            verified_counts[cat] += 1

    target_cats = list(categories) if categories else list(CATEGORIES)
    target_cats.sort(
        key=lambda c: (-(MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING - verified_counts.get(c, 0)), CATEGORIES.index(c))
    )

    collection_summary = {
        "categories": {
            cat: {
                "downloaded": 0,
                "needs_review": 0,
                "shortlisted_high": 0,
                "uncertain_medium": 0,
                "rejected": 0,
                "duplicates_skipped": 0,
                "verified_shortage_before": max(0, MIN_VERIFIED_IMAGES_PER_CLASS_FOR_TRAINING - verified_counts.get(cat, 0)),
            }
            for cat in CATEGORIES
        },
        "total_new_downloaded": 0,
        "total_needs_review": 0,
        "total_shortlisted_high": 0,
        "total_uncertain_medium": 0,
        "total_rejected": 0,
        "duplicates_skipped": 0,
        "failed_downloads": 0,
        "rejected_reasons": {},
        "sources": {"Wikimedia Commons": 0, "Openverse": 0},
        "licenses": {},
    }

    seen_hashes: Dict[str, str] = {}
    seen_sha256: Dict[str, str] = {}
    seen_urls: Set[str] = set()
    seen_source_ids: Set[str] = set()

    for fn, rec in metadata_records.items():
        if rec.get("source_url"):
            seen_urls.add(rec["source_url"].split("?")[0].lower())
        if rec.get("source_id"):
            seen_source_ids.add(rec["source_id"])
        if rec.get("sha256"):
            seen_sha256[fn] = rec["sha256"]
        if rec.get("dhash") and len(rec["dhash"]) == 16:
            seen_hashes[rec["dhash"]] = fn

    for cat in CATEGORIES:
        cat_raw_dir = RAW_DIR / cat
        if not cat_raw_dir.exists():
            continue
        for img_path in cat_raw_dir.iterdir():
            if img_path.is_file() and not img_path.name.startswith("."):
                if img_path.name not in seen_sha256:
                    try:
                        seen_sha256[img_path.name] = compute_sha256(img_path)
                    except Exception:
                        pass
                if img_path.name not in metadata_records or not metadata_records[img_path.name].get("dhash"):
                    img, err = load_and_validate_image(img_path)
                    if not err and img is not None:
                        seen_hashes[compute_dhash(img)] = img_path.name

    for category in target_cats:
        if category not in CATEGORY_SEARCH_QUERIES:
            continue
        query_list = CATEGORY_SEARCH_QUERIES[category]
        cat_raw_dir = RAW_DIR / category
        cat_raw_dir.mkdir(parents=True, exist_ok=True)
        shortage = collection_summary["categories"][category]["verified_shortage_before"]
        print(f"\n🔍 Curating [{category}] (Verified shortage: {shortage} | Batch target: +{target_additional_per_category})")

        # Determine next available numeric index monotonically
        existing_indices = []
        for p in cat_raw_dir.iterdir():
            if p.is_file():
                m = re.search(rf"{category}_(\d+)", p.name)
                if m:
                    existing_indices.append(int(m.group(1)))
        for fname in metadata_records:
            m = re.search(rf"{category}_(\d+)", fname)
            if m:
                existing_indices.append(int(m.group(1)))

        next_idx = max(existing_indices, default=0) + 1
        new_collected_for_cat = 0

        # Track author frequencies already present in this category + newly added
        author_counts: Dict[str, int] = {}
        for rec in metadata_records.values():
            if rec.get("category") == category and rec.get("author"):
                ak = rec["author"].strip().lower()
                if ak not in {"unknown author", "contributor", "local upload"}:
                    author_counts[ak] = author_counts.get(ak, 0) + 1

        for query in query_list:
            if new_collected_for_cat >= target_additional_per_category:
                break

            time.sleep(0.8)  # Rate limit safety
            candidates = query_wikimedia_images(query, limit=candidates_per_query)
            time.sleep(0.6)
            ov_candidates = query_openverse_images(query, limit=candidates_per_query)
            candidates.extend(ov_candidates)

            for cand in candidates:
                if new_collected_for_cat >= target_additional_per_category:
                    break

                cand_url = cand.get("url", "")
                cand_url_norm = cand_url.split("?")[0].lower()
                cand_source_id = cand.get("source_id", "")
                if not cand_url_norm or cand_url_norm in seen_urls or cand_url_norm in skipped_cache:
                    continue
                if cand_source_id and cand_source_id in seen_source_ids:
                    continue

                # Strict license check BEFORE download (defense-in-depth)
                license_status = evaluate_license_status(cand.get("license", ""), cand.get("license_url", ""))
                if license_status != "VERIFIED_OPEN_LICENSE":
                    continue

                # Negative keyword screen
                cand_title_lower = cand.get("title", "").lower()
                if any(bad_word in cand_title_lower for bad_word in NEGATIVE_KEYWORDS):
                    continue

                # Anti-series concentration check per author
                author_clean = clean_author_name(cand.get("artist") or cand.get("creator") or "")
                author_key = author_clean.lower()
                if author_key not in {"unknown author", "contributor"} and author_counts.get(author_key, 0) >= max_per_author_per_category:
                    continue

                ext = Path(cand["url"].split("?")[0]).suffix.lower()
                if ext not in [".jpg", ".jpeg", ".png", ".webp"]:
                    ext = ".jpg"
                clean_name = f"{category}_{next_idx:03d}{ext}"
                dest_file = cat_raw_dir / clean_name

                while dest_file.exists() or clean_name in metadata_records:
                    next_idx += 1
                    clean_name = f"{category}_{next_idx:03d}{ext}"
                    dest_file = cat_raw_dir / clean_name

                success = download_image_file(cand["url"], dest_file)
                if not success:
                    collection_summary["failed_downloads"] += 1
                    continue

                # Automated quality + Phase 3 category & duplicate verification
                img, err = load_and_validate_image(dest_file)
                if err or img is None:
                    if dest_file.exists():
                        dest_file.unlink()
                    skipped_cache[cand_url_norm] = f"corrupt:{err}"
                    collection_summary["total_rejected"] += 1
                    collection_summary["categories"][category]["rejected"] += 1
                    collection_summary["rejected_reasons"]["CORRUPT"] = collection_summary["rejected_reasons"].get("CORRUPT", 0) + 1
                    continue

                w, h = img.size
                blur_score = round(compute_laplacian_variance(img), 2)
                d_hash = compute_dhash(img)
                file_sha = compute_sha256(dest_file)
                platform = cand.get("platform", "Wikimedia Commons")
                downloaded_at = datetime.now(timezone.utc).isoformat()

                # Build candidate dict for full Phase 3 verification
                # Map existing dhashes dict {fn: dhash} for verify_image_candidate
                existing_dhash_by_fn = {fn: rec["dhash"] for fn, rec in metadata_records.items() if rec.get("dhash")}
                # Also ensure seen_hashes map {dhash: fn} entries are represented
                for dh_val, dh_fn in seen_hashes.items():
                    if dh_fn not in existing_dhash_by_fn:
                        existing_dhash_by_fn[dh_fn] = dh_val

                temp_meta = {
                    "filename": clean_name,
                    "category": category,
                    "source_platform": platform,
                    "source_id": cand_source_id,
                    "source_title": str(cand.get("title", ""))[:160],
                    "source_url": cand_url,
                    "author": author_clean,
                    "license_name": cand.get("license", ""),
                    "license_url": cand.get("license_url", ""),
                    "license_status": license_status,
                    "image_width": w,
                    "image_height": h,
                    "blur_score": blur_score,
                    "sha256": file_sha,
                    "dhash": d_hash,
                    "notes": f"Author: {author_clean} | SourceID: {cand_source_id}",
                }

                verdict = verify_image_candidate(
                    dest_file,
                    category,
                    temp_meta,
                    registered_hashes=existing_dhash_by_fn,
                    registered_sha256=seen_sha256,
                )

                if verdict["confidence_level"] == "LOW":
                    if dest_file.exists():
                        dest_file.unlink()
                    reason_tag = verdict["flags"][0] if verdict["flags"] else "LOW_CONFIDENCE"
                    skipped_cache[cand_url_norm] = reason_tag
                    collection_summary["total_rejected"] += 1
                    collection_summary["categories"][category]["rejected"] += 1
                    collection_summary["rejected_reasons"][reason_tag] = collection_summary["rejected_reasons"].get(reason_tag, 0) + 1
                    if "DUPLICATE" in reason_tag:
                        collection_summary["duplicates_skipped"] += 1
                        collection_summary["categories"][category]["duplicates_skipped"] += 1
                    continue

                # Passed all quality, licensing, duplicate, and photographic checks!
                # Strictly classify as NEEDS_REVIEW (never silently VERIFIED without human/policy approval).
                seen_hashes[d_hash] = clean_name
                seen_sha256[clean_name] = file_sha
                seen_urls.add(cand_url_norm)
                if cand_source_id:
                    seen_source_ids.add(cand_source_id)
                if author_key not in {"unknown author", "contributor"}:
                    author_counts[author_key] = author_counts.get(author_key, 0) + 1

                conf_level = verdict["confidence_level"]  # HIGH (shortlisted) or MEDIUM (uncertain queue)
                notes = f"Author: {author_clean} | Blur: {blur_score} | Dimensions: {w}x{h} | Conf: {conf_level}"

                rec = normalize_metadata_record({
                    "filename": clean_name,
                    "rel_path": str(dest_file.relative_to(DATASET_DIR)).replace("\\", "/"),
                    "category": category,
                    "source_platform": platform,
                    "source_id": cand_source_id,
                    "source_title": str(cand.get("title", ""))[:160],
                    "source_url": cand_url,
                    "author": author_clean,
                    "license_name": cand.get("license", ""),
                    "license_url": cand.get("license_url", ""),
                    "license_status": license_status,
                    "image_width": w,
                    "image_height": h,
                    "blur_score": blur_score,
                    "sha256": file_sha,
                    "dhash": d_hash,
                    "downloaded_at": downloaded_at,
                    "distance_view": "unspecified",
                    "setting": "unspecified",
                    "diversity_verified": "NO",
                    "verification_status": "NEEDS_REVIEW",
                    "decision_source": "automated_screening",
                    "confidence_level": conf_level,
                    "rejection_reason": "",
                    "notes": notes,
                })

                metadata_records[clean_name] = rec
                next_idx += 1
                new_collected_for_cat += 1
                collection_summary["total_new_downloaded"] += 1
                collection_summary["total_needs_review"] += 1
                collection_summary["categories"][category]["downloaded"] += 1
                collection_summary["categories"][category]["needs_review"] += 1
                if conf_level == "HIGH":
                    collection_summary["total_shortlisted_high"] += 1
                    collection_summary["categories"][category]["shortlisted_high"] += 1
                else:
                    collection_summary["total_uncertain_medium"] += 1
                    collection_summary["categories"][category]["uncertain_medium"] += 1

                collection_summary["sources"][platform] = collection_summary["sources"].get(platform, 0) + 1
                collection_summary["licenses"][cand["license"]] = collection_summary["licenses"].get(cand["license"], 0) + 1

                print(f"   ✓ {clean_name} ({w}x{h}, blur={blur_score}, {conf_level}) -> NEEDS_REVIEW [{license_status}] ({platform})")

    if use_skipped_cache:
        _save_skipped_cache(skipped_cache)

    # Write updated image_metadata.csv atomically
    print(f"\n📝 Writing metadata registry to {METADATA_FILE}...")
    write_metadata_csv(metadata_records)

    # Sync partitions strictly with VERIFIED + VERIFIED_OPEN_LICENSE images
    split_summary = sync_splits_from_metadata()
    collection_summary["splits"] = split_summary
    return collection_summary


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "sync"
    if cmd in ["collect", "--collect", "-c"]:
        target = 10
        cats_arg = None
        if len(sys.argv) > 2 and sys.argv[2].isdigit():
            target = int(sys.argv[2])
        if len(sys.argv) > 3:
            cats_arg = [c.strip() for c in sys.argv[3].split(",") if c.strip() in CATEGORIES]
        collect_dataset(target_additional_per_category=target, categories=cats_arg)
    elif cmd in ["reconcile", "--reconcile", "-r"]:
        reconcile_and_backfill_metadata()
        sync_splits_from_metadata()
    else:
        sync_splits_from_metadata()
