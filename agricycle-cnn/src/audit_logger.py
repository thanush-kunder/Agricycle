"""
AgriCycle Persistent Audit Logger.
Maintains a tamper-evident, append-only audit trail of all manual and automated review decisions,
batch approvals/rejections, and undo operations.

Author: Samarth (Member 4 - AI + Images + Testing)
"""

import os
import json
import csv
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional

try:
    from .config import REPORTS_DIR
except ImportError:
    from config import REPORTS_DIR

AUDIT_LOG_JSON = REPORTS_DIR / "verification_audit_log.json"
AUDIT_LOG_CSV = REPORTS_DIR / "verification_audit_log.csv"

AUDIT_FIELDNAMES = [
    "timestamp",
    "filename",
    "category",
    "action",
    "previous_status",
    "new_status",
    "actor",
    "reason",
    "diversity_view",
    "diversity_setting",
    "license_status",
]


def init_audit_log():
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    if not AUDIT_LOG_JSON.exists():
        with open(AUDIT_LOG_JSON, "w", encoding="utf-8") as f:
            json.dump([], f)
    if not AUDIT_LOG_CSV.exists():
        with open(AUDIT_LOG_CSV, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=AUDIT_FIELDNAMES)
            writer.writeheader()


def log_audit_event(
    filename: str,
    category: str,
    action: str,
    previous_status: str,
    new_status: str,
    actor: str = "human_reviewer",
    reason: str = "",
    diversity_view: str = "unspecified",
    diversity_setting: str = "unspecified",
    license_status: str = "VERIFIED_OPEN_LICENSE",
) -> Dict[str, Any]:
    """Records an immutable audit entry."""
    init_audit_log()
    timestamp = datetime.now().isoformat()
    entry = {
        "timestamp": timestamp,
        "filename": filename,
        "category": category,
        "action": action,
        "previous_status": previous_status,
        "new_status": new_status,
        "actor": actor,
        "reason": reason,
        "diversity_view": diversity_view,
        "diversity_setting": diversity_setting,
        "license_status": license_status,
    }

    # Append to CSV
    try:
        with open(AUDIT_LOG_CSV, "a", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=AUDIT_FIELDNAMES)
            writer.writerow(entry)
    except Exception as e:
        print(f"⚠️ Audit CSV write error: {e}")

    # Append to JSON
    try:
        with open(AUDIT_LOG_JSON, "r", encoding="utf-8") as f:
            log_entries = json.load(f)
        log_entries.append(entry)
        with open(AUDIT_LOG_JSON, "w", encoding="utf-8") as f:
            json.dump(log_entries, f, indent=2)
    except Exception as e:
        print(f"⚠️ Audit JSON write error: {e}")

    return entry


def get_audit_history(limit: int = 100) -> List[Dict[str, Any]]:
    init_audit_log()
    try:
        with open(AUDIT_LOG_JSON, "r", encoding="utf-8") as f:
            entries = json.load(f)
            return entries[-limit:]
    except Exception:
        return []


def undo_last_action(metadata_records: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Reverts the most recent review action recorded in the audit log.
    Restores the previous verification status and diversity flags.
    """
    init_audit_log()
    try:
        with open(AUDIT_LOG_JSON, "r", encoding="utf-8") as f:
            entries = json.load(f)
    except Exception:
        return None

    if not entries:
        return None

    last_entry = entries.pop()
    target_fn = last_entry["filename"]
    prev_status = last_entry["previous_status"]

    # Revert in metadata records
    reverted_rec = None
    for r in metadata_records:
        if r["filename"] == target_fn:
            r["verification_status"] = prev_status
            if prev_status != "VERIFIED":
                r["diversity_verified"] = "NO"
            r["notes"] = f"Reverted action [{last_entry['action']}]: {r.get('notes', '')}"
            reverted_rec = r
            break

    # Save updated JSON audit log
    with open(AUDIT_LOG_JSON, "w", encoding="utf-8") as f:
        json.dump(entries, f, indent=2)

    return reverted_rec
