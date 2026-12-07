"""
AgriCycle Manual Review Tool & Review Queue Reporter.
Provides a human-in-the-loop workflow to inspect, approve, flag, or reject dataset images,
records diversity parameters (distance view, setting, diversity_verified),
verifies licence provenance, and synchronizes active splits.
Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import csv
import argparse
from pathlib import Path
from typing import Dict, List, Any, Optional

_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

try:
    from .config import (
        CATEGORIES,
        DATASET_DIR,
        METADATA_FILE,
        METADATA_FIELDNAMES,
        REVIEW_REPORT_PATH,
        DIVERSITY_DISTANCES,
        DIVERSITY_SETTINGS,
        VALID_LICENSE_STATUSES,
        DIVERSITY_VERIFIED_CHOICES,
    )
    from .dataset_collector import sync_splits_from_metadata
    from .preprocessing import load_and_validate_image
    from .category_verifier import get_eligible_high_review_candidates
except ImportError:
    from config import (
        CATEGORIES,
        DATASET_DIR,
        METADATA_FILE,
        METADATA_FIELDNAMES,
        REVIEW_REPORT_PATH,
        DIVERSITY_DISTANCES,
        DIVERSITY_SETTINGS,
        VALID_LICENSE_STATUSES,
        DIVERSITY_VERIFIED_CHOICES,
    )
    from dataset_collector import sync_splits_from_metadata
    from preprocessing import load_and_validate_image
    from category_verifier import get_eligible_high_review_candidates


HIGH_REVIEW_QUEUE_PATH = REVIEW_REPORT_PATH.parent / "high_confidence_review_queue.md"


def load_all_metadata() -> List[Dict[str, Any]]:
    """Loads all image metadata rows from CSV."""
    if not METADATA_FILE.exists():
        return []
    with open(METADATA_FILE, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        return list(reader)


def save_all_metadata(records: List[Dict[str, Any]]) -> None:
    """Saves records back to image_metadata.csv preserving schema order."""
    with open(METADATA_FILE, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=METADATA_FIELDNAMES, extrasaction="ignore")
        writer.writeheader()
        for r in records:
            normalized = {k: r.get(k, "") for k in METADATA_FIELDNAMES}
            writer.writerow(normalized)


def generate_review_report() -> Path:
    """
    Generates a comprehensive Markdown manual review queue report at reports/manual_review_queue.md.
    Shows thumbnail/filename, category, source, licence, dimensions, quality status, and review status.
    """
    records = load_all_metadata()
    REVIEW_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)

    status_counts = {"VERIFIED": 0, "NEEDS_REVIEW": 0, "REJECTED": 0}
    lic_counts = {"VERIFIED_OPEN_LICENSE": 0, "UNVERIFIED_LICENSE": 0, "REJECTED_LICENSE": 0}
    cat_counts: Dict[str, Dict[str, int]] = {
        cat: {"VERIFIED": 0, "NEEDS_REVIEW": 0, "REJECTED": 0} for cat in CATEGORIES
    }

    div_confirmed_count = 0
    div_unconfirmed_count = 0

    for r in records:
        st = r.get("verification_status", "NEEDS_REVIEW")
        status_counts[st] = status_counts.get(st, 0) + 1

        lic = r.get("license_status", "UNVERIFIED_LICENSE")
        lic_counts[lic] = lic_counts.get(lic, 0) + 1

        if r.get("diversity_verified", "NO").upper() == "YES":
            div_confirmed_count += 1
        else:
            div_unconfirmed_count += 1

        cat = r.get("category", "unknown")
        if cat in cat_counts:
            cat_counts[cat][st] = cat_counts[cat].get(st, 0) + 1

    lines = [
        "# AgriCycle Agricultural Waste Dataset — Manual Review Queue",
        "**Document:** Human-in-the-Loop Dataset Quality and Diversity Review",
        "**Module:** AgriCycle CNN Image Verification System",
        f"**Total Registered Images:** {len(records)}",
        "",
        "## 1. Review Status Summary",
        "",
        "| Verification Status | Image Count | Percentage | Action Required |",
        "| :--- | :---: | :---: | :--- |",
        f"| **`VERIFIED`** | **{status_counts.get('VERIFIED', 0)}** | {status_counts.get('VERIFIED', 0) / max(1, len(records)) * 100:.1f}% | Staged into active train/val/test splits (subject to verified licence). |",
        f"| **`NEEDS_REVIEW`** | **{status_counts.get('NEEDS_REVIEW', 0)}** | {status_counts.get('NEEDS_REVIEW', 0) / max(1, len(records)) * 100:.1f}% | Quarantined in raw; requires visual confirmation. |",
        f"| **`REJECTED`** | **{status_counts.get('REJECTED', 0)}** | {status_counts.get('REJECTED', 0) / max(1, len(records)) * 100:.1f}% | Permanently excluded (off-topic, corrupt, duplicate). |",
        "",
        "### 1.1 Licence Provenance & Diversity Verification Overview",
        "",
        f"- **Verified Open Licences:** {lic_counts.get('VERIFIED_OPEN_LICENSE', 0)} / {len(records)}",
        f"- **Unverified Licences:** {lic_counts.get('UNVERIFIED_LICENSE', 0)} (Cannot enter active splits until verified)",
        f"- **Human-Confirmed Diversity:** {div_confirmed_count} images",
        f"- **Unconfirmed / Pending Diversity:** {div_unconfirmed_count} images (Defaulted to `unspecified`)",
        "",
        "## 2. Category Audit Overview",
        "",
        "| Category | Verified | Needs Review | Rejected | Total |",
        "| :--- | :---: | :---: | :---: | :---: |",
    ]

    for cat in CATEGORIES:
        counts = cat_counts[cat]
        tot = sum(counts.values())
        lines.append(f"| `{cat}` | {counts.get('VERIFIED', 0)} | {counts.get('NEEDS_REVIEW', 0)} | {counts.get('REJECTED', 0)} | {tot} |")

    lines.extend([
        "",
        "## 3. Detailed Image Review Ledger",
        "",
        "| Filename | Category | Dimensions | Blur Var | Distance View | Setting | Div Confirmed | Licence Status | Status | Auditor Notes |",
        "| :--- | :--- | :---: | :---: | :--- | :--- | :---: | :--- | :---: | :--- |",
    ])

    for r in sorted(records, key=lambda x: (x.get("category", ""), x.get("filename", ""))):
        st = r.get("verification_status", "NEEDS_REVIEW")
        status_badge = "✅ `VERIFIED`" if st == "VERIFIED" else ("⚠️ `NEEDS_REVIEW`" if st == "NEEDS_REVIEW" else "❌ `REJECTED`")
        dims = f"{r.get('image_width', 0)}x{r.get('image_height', 0)}"
        blur = r.get("blur_score", "0.0")
        dist = r.get("distance_view", "unspecified")
        setting = r.get("setting", "unspecified")
        div_conf = "YES" if r.get("diversity_verified") == "YES" else "NO"
        lic_badge = "`VERIFIED_OPEN`" if r.get("license_status") == "VERIFIED_OPEN_LICENSE" else f"`{r.get('license_status')}`"
        notes = r.get("notes", "").replace("|", "-")
        fn = r.get("filename", "")
        cat = r.get("category", "")
        lines.append(f"| `{fn}` | `{cat}` | {dims} | {blur} | `{dist}` | `{setting}` | `{div_conf}` | {lic_badge} | {status_badge} | {notes} |")

    lines.extend([
        "",
        "## 4. How to Update & Verify Images",
        "",
        "Auditors can verify, flag, or reject images using the dedicated review CLI:",
        "",
        "```powershell",
        "# 1. List images requiring visual review",
        "python agricycle-cnn/src/review_tool.py queue",
        "",
        "# 2. Approve an image with confirmed diversity perspective, setting, and licence",
        "python agricycle-cnn/src/review_tool.py approve paddy_straw_003.jpg --distance medium-distance --setting processing --license-status VERIFIED_OPEN_LICENSE --notes \"Confirmed clean paddy straw pile\"",
        "",
        "# 3. Reject an image with explanation",
        "python agricycle-cnn/src/review_tool.py reject paddy_straw_004.jpg --reason \"Person wearing straw hat; off-topic\"",
        "",
        "# 4. Flag an image for team review",
        "python agricycle-cnn/src/review_tool.py flag areca_leaf_001.jpg --reason \"Tableware plate; verify frond vs product policy\"",
        "",
        "# 5. Regenerate this report and synchronize active splits",
        "python agricycle-cnn/src/review_tool.py report",
        "```",
        "",
        "---",
        "*Report auto-generated by AgriCycle Review System.*",
    ])

    with open(REVIEW_REPORT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(f"✓ Manual review queue report generated: {REVIEW_REPORT_PATH}")
    return REVIEW_REPORT_PATH


def generate_high_confidence_review_queue() -> Path:
    """
    Generates a focused Markdown review queue (reports/high_confidence_review_queue.md)
    containing ONLY eligible HIGH-confidence NEEDS_REVIEW candidates:
    - verification_status == 'NEEDS_REVIEW'
    - confidence_level == 'HIGH'
    - license_status == 'VERIFIED_OPEN_LICENSE'
    - valid decodable image present on disk
    Approval remains strictly an explicit human action.
    """
    records = load_all_metadata()
    shortlist = get_eligible_high_review_candidates(records=records)
    candidates = shortlist["candidates"]
    counts_by_cat = shortlist["counts_by_category"]

    HIGH_REVIEW_QUEUE_PATH.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# AgriCycle CNN — Eligible HIGH-Confidence Human Review Queue",
        "",
        "> **Human-in-the-Loop Gate:** No images are auto-approved. Every candidate below requires explicit human confirmation (via Review Studio or `review_tool.py approve`), verified open licence, and a valid physical image before entering `train/`, `validation/`, or `test/`.",
        "",
        "## 1. Eligibility & Triage Summary",
        "",
        f"- **Eligible `NEEDS_REVIEW` + `HIGH` Candidates:** **{shortlist['eligible_count']}** (verified open licence + valid decodable image)",
        f"- **Total `HIGH` Evaluations Across Entire Registry:** {shortlist['total_high_all']} (`{shortlist['eligible_count']}` awaiting `NEEDS_REVIEW`, `{shortlist['already_verified_high']}` already `VERIFIED`, `{shortlist['already_rejected_high']}` already `REJECTED` — preserved untouched)",
        f"- **Ineligible `HIGH` + `NEEDS_REVIEW` Blocked:** {len(shortlist['ineligible_high_needs_review'])}",
        "- **Visual Contact Sheet (Eligible HIGH Only):** `reports/contact_sheets/high_confidence_shortlist.html`",
        "",
        "## 2. Candidate Count Per Category",
        "",
        "| Category | Eligible `HIGH` (`NEEDS_REVIEW`) |",
        "| :--- | ---: |",
    ]
    for cat in CATEGORIES:
        lines.append(f"| `{cat}` | {counts_by_cat.get(cat, 0)} |")
    lines.append(f"| **Total Eligible** | **{shortlist['eligible_count']}** |")

    lines.extend([
        "",
        "## 3. Eligible Candidates Requiring Explicit Human Review",
        "",
    ])

    for cat in CATEGORIES:
        cat_items = shortlist["by_category"].get(cat, [])
        lines.append(f"### `{cat}` ({len(cat_items)} candidates)")
        lines.append("")
        if not cat_items:
            lines.append("_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._")
            lines.append("")
            continue

        lines.extend([
            "| # | Image | Category | Author | Licence | Source Link | Automated Screening Reasons |",
            "| :---: | :--- | :--- | :--- | :--- | :--- | :--- |",
        ])
        for idx, item in enumerate(cat_items, 1):
            fn = item["filename"]
            rel_img = f"../dataset/{item['rel_path']}"
            author = (item.get("resolved_author") or "Contributor").replace("|", "-")
            lic_name = (item.get("license_name") or "Open").replace("|", "-")
            lic_url = item.get("license_url") or ""
            lic_cell = f"[{lic_name}]({lic_url}) (`VERIFIED_OPEN_LICENSE`)" if lic_url.startswith("http") else f"`{lic_name}` (`VERIFIED_OPEN_LICENSE`)"
            src_url = item.get("source_url") or ""
            src_plat = item.get("source_platform") or "Web"
            src_cell = f"[{src_plat}]({src_url})" if src_url.startswith("http") else f"`{src_plat}` (`{src_url}`)"
            reasons = "; ".join(item.get("automated_reasons", [])[:3]).replace("|", "-")
            affinity_pct = int(round(float(item.get("affinity_score", 0.0)) * 100))
            img_cell = f"[`{fn}`]({rel_img}) ({item.get('image_width')}x{item.get('image_height')}, blur {item.get('blur_score')})"
            reason_cell = f"Affinity {affinity_pct}% — {reasons}"
            lines.append(f"| {idx} | {img_cell} | `{cat}` | {author} | {lic_cell} | {src_cell} | {reason_cell} |")
        lines.append("")

    lines.extend([
        "## 4. Explicit Human Review Commands",
        "",
        "```powershell",
        "# Launch Review Studio (UI filter: Shortlisted High + Needs Review, or open HIGH Shortlist Sheet)",
        "python agricycle-cnn/src/review_server.py 8050",
        "",
        "# Or inspect this shortlist in terminal",
        "python agricycle-cnn/src/review_tool.py queue --shortlist",
        "",
        "# Explicit single-image approval (enforces VERIFIED_OPEN_LICENSE + valid image)",
        "python agricycle-cnn/src/review_tool.py approve <filename> --distance medium-distance --setting field --notes \"Human-verified agricultural residue\"",
        "",
        "# Explicit single-image rejection",
        "python agricycle-cnn/src/review_tool.py reject <filename> --reason \"Human rejection reason\"",
        "```",
    ])

    with open(HIGH_REVIEW_QUEUE_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(f"✓ HIGH-confidence shortlist review queue generated: {HIGH_REVIEW_QUEUE_PATH} ({shortlist['eligible_count']} candidates)")
    return HIGH_REVIEW_QUEUE_PATH


def update_image_status(
    filename: str,
    status: str,
    distance_view: Optional[str] = None,
    setting: Optional[str] = None,
    diversity_verified: Optional[str] = None,
    license_status: Optional[str] = None,
    notes: Optional[str] = None,
) -> bool:
    """Updates verification status, licence provenance, and diversity annotations for a specific image."""
    status = status.upper()
    if status not in ["VERIFIED", "NEEDS_REVIEW", "REJECTED"]:
        print(f"❌ Invalid status '{status}'. Must be VERIFIED, NEEDS_REVIEW, or REJECTED.")
        return False

    if distance_view and distance_view not in DIVERSITY_DISTANCES:
        print(f"⚠️ Invalid distance_view '{distance_view}'. Allowed: {DIVERSITY_DISTANCES}")
        distance_view = "unspecified"

    if setting and setting not in DIVERSITY_SETTINGS:
        print(f"⚠️ Invalid setting '{setting}'. Allowed: {DIVERSITY_SETTINGS}")
        setting = "unspecified"

    if license_status and license_status not in VALID_LICENSE_STATUSES:
        print(f"⚠️ Invalid license_status '{license_status}'. Allowed: {VALID_LICENSE_STATUSES}")
        license_status = None

    records = load_all_metadata()
    found = False

    for r in records:
        if r.get("filename") == filename:
            found = True
            if status == "VERIFIED":
                effective_lic = license_status or r.get("license_status", "UNVERIFIED_LICENSE")
                if effective_lic != "VERIFIED_OPEN_LICENSE":
                    print(f"⛔ Approval blocked for '{filename}': licence status is '{effective_lic}' (requires VERIFIED_OPEN_LICENSE).")
                    return False

                rel_p = r.get("rel_path") or f"raw/{r.get('category', '')}/{filename}"
                img_obj, img_err = load_and_validate_image(DATASET_DIR / rel_p)
                if img_err or img_obj is None:
                    print(f"⛔ Approval blocked for '{filename}': invalid or missing image ({img_err or 'file missing'}).")
                    return False

            r["verification_status"] = status
            if distance_view:
                r["distance_view"] = distance_view
            if setting:
                r["setting"] = setting
            if diversity_verified:
                r["diversity_verified"] = diversity_verified.upper()
            elif distance_view and setting and distance_view != "unspecified" and setting != "unspecified":
                r["diversity_verified"] = "YES"
            elif status == "NEEDS_REVIEW" or status == "REJECTED":
                r["diversity_verified"] = "NO"

            if license_status:
                r["license_status"] = license_status

            if status == "VERIFIED":
                r["decision_source"] = "human_reviewer_cli"
                r["rejection_reason"] = ""
            elif status == "REJECTED":
                r["decision_source"] = "human_reviewer_cli"
                if notes:
                    r["rejection_reason"] = notes
            elif status == "NEEDS_REVIEW":
                r["decision_source"] = "human_reviewer_cli"

            if notes:
                r["notes"] = notes
            print(f"✓ Updated [{filename}]: Status={status}, License={r.get('license_status')}, Diversity={r.get('distance_view')}/{r.get('setting')} (Confirmed={r.get('diversity_verified')})")
            break

    if not found:
        print(f"❌ Image '{filename}' not found in metadata registry.")
        return False

    save_all_metadata(records)
    sync_splits_from_metadata()
    generate_review_report()
    generate_high_confidence_review_queue()
    return True


def display_queue(status_filter: str = "NEEDS_REVIEW", shortlist_only: bool = False) -> None:
    """Displays terminal queue of images matching status filter or eligible HIGH shortlist."""
    records = load_all_metadata()
    if shortlist_only:
        shortlist = get_eligible_high_review_candidates(records=records)
        queue = shortlist["candidates"]
        title_str = f"ELIGIBLE HIGH-CONFIDENCE SHORTLIST ({len(queue)} images)"
    else:
        queue = [r for r in records if r.get("verification_status") == status_filter]
        title_str = f"[{status_filter}] ({len(queue)} images)"

    print("\n" + "=" * 65)
    print(f"📋 AGRICYCLE REVIEW QUEUE: {title_str}")
    print("=" * 65)

    if not queue:
        print("   No matching images in queue.")
        return

    for idx, r in enumerate(queue, 1):
        dims = f"{r.get('image_width')}x{r.get('image_height')}"
        div_conf = r.get("diversity_verified", "NO")
        author = r.get("resolved_author") or r.get("author") or "Contributor"
        print(f" {idx:2d}. {r.get('filename')} | {r.get('category')} | {dims} | Blur: {r.get('blur_score')}")
        print(f"     Author: {author} | Source: {r.get('source_url')}")
        print(f"     License: {r.get('license_name')} [{r.get('license_status')}] ({r.get('license_url')})")
        if r.get("automated_reasons"):
            print(f"     Screening Reasons: {'; '.join(r['automated_reasons'][:2])}")
        print(f"     Notes: {r.get('notes')}")
        print(f"     Diversity: {r.get('distance_view')} / {r.get('setting')} (Confirmed={div_conf})")
        print("-" * 65)


def main():
    parser = argparse.ArgumentParser(description="AgriCycle Dataset Manual Review CLI Tool")
    subparsers = parser.add_subparsers(dest="command", help="Review tool subcommands")

    # Command: report
    subparsers.add_parser("report", help="Generate manual_review_queue.md and high_confidence_review_queue.md reports")

    # Command: queue
    p_queue = subparsers.add_parser("queue", help="List images awaiting review")
    p_queue.add_argument("--status", default="NEEDS_REVIEW", choices=["VERIFIED", "NEEDS_REVIEW", "REJECTED"])
    p_queue.add_argument("--shortlist", action="store_true", help="Show only eligible HIGH-confidence NEEDS_REVIEW candidates")

    # Command: approve
    p_app = subparsers.add_parser("approve", help="Approve an image into VERIFIED status")
    p_app.add_argument("filename", help="Filename (e.g. paddy_straw_003.jpg)")
    p_app.add_argument("--distance", choices=DIVERSITY_DISTANCES, default=None)
    p_app.add_argument("--setting", choices=DIVERSITY_SETTINGS, default=None)
    p_app.add_argument("--license-status", choices=VALID_LICENSE_STATUSES, default=None)
    p_app.add_argument("--notes", default="Human-verified agricultural residue photograph.")

    # Command: reject
    p_rej = subparsers.add_parser("reject", help="Reject an image")
    p_rej.add_argument("filename", help="Filename to reject")
    p_rej.add_argument("--reason", required=True, help="Reason for rejection")

    # Command: flag
    p_flg = subparsers.add_parser("flag", help="Flag an image for review")
    p_flg.add_argument("filename", help="Filename to flag")
    p_flg.add_argument("--reason", required=True, help="Reason for review flag")

    args = parser.parse_args()

    if args.command == "report":
        generate_review_report()
        generate_high_confidence_review_queue()
    elif args.command == "queue":
        display_queue(status_filter=args.status, shortlist_only=args.shortlist)
    elif args.command == "approve":
        update_image_status(
            filename=args.filename,
            status="VERIFIED",
            distance_view=args.distance,
            setting=args.setting,
            license_status=args.license_status,
            notes=args.notes,
        )
    elif args.command == "reject":
        update_image_status(
            filename=args.filename,
            status="REJECTED",
            notes=args.reason,
        )
    elif args.command == "flag":
        update_image_status(
            filename=args.filename,
            status="NEEDS_REVIEW",
            notes=args.reason,
        )
    else:
        generate_review_report()
        generate_high_confidence_review_queue()


if __name__ == "__main__":
    main()
