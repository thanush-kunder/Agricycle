"""
AgriCycle Interactive Local Dataset Review Server & Batch Processing Studio.
Features:
1. Automated 3-level decision system (High/Medium/Low confidence).
2. Category validation guidance and visual false-positive screening.
3. Batch operations: Approve Shortlisted Batch, Reject Flagged Batch.
4. "Review Uncertain Only" quick filter.
5. Automated decision reasoning display for every image.
6. Persistent append-only audit trail and one-click Undo capability.
7. Strict licence security gate: unverified licences CANNOT enter active partitions.

Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import os
import csv
import json
import mimetypes
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from typing import Dict, List, Any, Optional

# Ensure src in sys.path
_SRC_DIR = Path(__file__).resolve().parent
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

from config import (
    CATEGORIES,
    DISPLAY_NAMES,
    DATASET_DIR,
    RAW_DIR,
    REPORTS_DIR,
    METADATA_FILE,
    METADATA_FIELDNAMES,
    DIVERSITY_DISTANCES,
    DIVERSITY_SETTINGS,
)
from dataset_collector import sync_splits_from_metadata
from review_tool import generate_review_report, generate_high_confidence_review_queue
from contact_sheet_generator import CATEGORY_GUIDELINES, generate_all_contact_sheets
from category_verifier import evaluate_entire_dataset, verify_image_candidate
from preprocessing import load_and_validate_image
from audit_logger import log_audit_event, undo_last_action, get_audit_history


def load_metadata() -> List[Dict[str, Any]]:
    if not METADATA_FILE.exists():
        return []
    with open(METADATA_FILE, mode="r", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def save_metadata(records: List[Dict[str, Any]]) -> None:
    with open(METADATA_FILE, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=METADATA_FIELDNAMES, extrasaction="ignore")
        writer.writeheader()
        for r in records:
            writer.writerow({k: r.get(k, "") for k in METADATA_FIELDNAMES})


def get_html_ui() -> str:
    """Returns the upgraded Single Page Application with batch review and AI verification."""
    return """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AgriCycle AI-Assisted Dataset Review Studio</title>
<style>
  :root {
    --bg-main: #0b0f19;
    --bg-panel: #131b2e;
    --bg-card: #1e293b;
    --border: #2e3d5b;
    --text-primary: #f8fafc;
    --text-secondary: #94a3b8;
    --text-muted: #64748b;
    --accent: #10b981;
    --accent-hover: #059669;
    --danger: #ef4444;
    --warning: #f59e0b;
    --blue: #3b82f6;
    --purple: #8b5cf6;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  body { background-color: var(--bg-main); color: var(--text-primary); height: 100vh; overflow: hidden; display: flex; flex-direction: column; }

  /* Navbar */
  header { background-color: var(--bg-panel); border-bottom: 1px solid var(--border); padding: 10px 24px; display: flex; justify-content: space-between; align-items: center; z-index: 10; }
  .logo-area { display: flex; align-items: center; gap: 12px; }
  .logo-area h1 { font-size: 1.15rem; font-weight: 700; color: #fff; }
  .badge-ai { background: rgba(139,92,246,0.18); color: #c4b5fd; font-size: 0.72rem; padding: 2px 8px; border-radius: 4px; font-weight: 700; border: 1px solid rgba(139,92,246,0.35); }
  .nav-actions { display: flex; align-items: center; gap: 10px; }
  .nav-btn { background-color: #1e293b; color: #cbd5e1; border: 1px solid var(--border); padding: 6px 12px; border-radius: 6px; font-size: 0.8rem; font-weight: 600; text-decoration: none; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: all 0.2s; }
  .nav-btn:hover { background-color: #334155; color: #fff; }
  .nav-btn-undo { border-color: #f59e0b; color: #fcd34d; background: rgba(245,158,11,0.1); }
  .nav-btn-undo:hover { background: rgba(245,158,11,0.25); }

  /* Layout */
  .main-layout { display: flex; flex: 1; height: calc(100vh - 57px); overflow: hidden; }

  /* Left Sidebar: Categories & Filters */
  .sidebar { width: 280px; background-color: var(--bg-panel); border-right: 1px solid var(--border); display: flex; flex-direction: column; overflow-y: auto; }
  .sidebar-section { padding: 14px; border-bottom: 1px solid var(--border); }
  .sidebar-title { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted); font-weight: 700; margin-bottom: 8px; }
  
  /* Confidence Filter Tabs (Task 3) */
  .conf-tabs { display: flex; flex-direction: column; gap: 3px; }
  .conf-tab { display: flex; justify-content: space-between; align-items: center; padding: 7px 10px; border-radius: 6px; font-size: 0.8rem; font-weight: 600; color: var(--text-secondary); cursor: pointer; border: 1px solid transparent; }
  .conf-tab:hover { background-color: #1e293b; color: #fff; }
  .conf-tab.active { background-color: #1e293b; color: #fff; border-color: var(--blue); }
  .conf-tab.high.active { border-color: var(--accent); }
  .conf-tab.low.active { border-color: var(--danger); }
  .tab-badge { font-size: 0.7rem; padding: 2px 6px; border-radius: 10px; background: rgba(0,0,0,0.3); }

  .category-list { display: flex; flex-direction: column; gap: 2px; }
  .cat-item { display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 6px; font-size: 0.78rem; color: #94a3b8; cursor: pointer; }
  .cat-item:hover { background-color: #1e293b; color: #fff; }
  .cat-item.active { background-color: rgba(59,130,246,0.15); color: #60a5fa; font-weight: 600; }
  .cat-count { font-size: 0.7rem; color: var(--text-muted); }

  /* Center: Image Inspection Workspace */
  .workspace { flex: 1; display: flex; flex-direction: column; background-color: #020617; overflow: hidden; position: relative; }
  
  /* Batch Action & Guidance Bar (Task 4) */
  .workspace-topbar { background-color: rgba(19,27,46,0.9); border-bottom: 1px solid var(--border); padding: 8px 18px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .batch-actions { display: flex; gap: 8px; }
  .btn-batch { padding: 5px 12px; border-radius: 5px; font-size: 0.75rem; font-weight: 700; cursor: pointer; border: none; display: flex; align-items: center; gap: 5px; transition: all 0.2s; }
  .btn-batch-approve { background: #065f46; color: #a7f3d0; border: 1px solid #059669; }
  .btn-batch-approve:hover { background: #047857; color: #fff; }
  .btn-batch-reject { background: #7f1d1d; color: #fecaca; border: 1px solid #dc2626; }
  .btn-batch-reject:hover { background: #991b1b; color: #fff; }
  .btn-quick-filter { background: #1e293b; color: #38bdf8; border: 1px solid #0284c7; }
  .btn-quick-filter:hover { background: #0369a1; color: #fff; }

  /* Image viewport */
  .viewport { flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: 16px; position: relative; background: radial-gradient(circle at center, #111827 0%, #030712 100%); }
  .inspect-img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 8px; box-shadow: 0 10px 30px rgba(0,0,0,0.6); transition: transform 0.2s ease; cursor: zoom-in; }
  .inspect-img.zoomed { transform: scale(1.6); cursor: zoom-out; }

  /* Floating navigation arrows */
  .nav-arrow { position: absolute; top: 50%; transform: translateY(-50%); background: rgba(15,23,42,0.75); border: 1px solid var(--border); color: #fff; width: 42px; height: 42px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 1.1rem; transition: all 0.2s; }
  .nav-arrow:hover { background: rgba(30,41,59,0.95); transform: translateY(-50%) scale(1.08); }
  .arrow-left { left: 16px; }
  .arrow-right { right: 16px; }

  /* Thumbnails strip */
  .filmstrip { height: 85px; background-color: var(--bg-panel); border-top: 1px solid var(--border); display: flex; align-items: center; gap: 8px; padding: 0 14px; overflow-x: auto; scrollbar-width: thin; }
  .strip-item { width: 68px; height: 68px; border-radius: 6px; overflow: hidden; border: 2px solid transparent; cursor: pointer; flex-shrink: 0; background: #000; position: relative; }
  .strip-item img { width: 100%; height: 100%; object-fit: cover; opacity: 0.65; transition: opacity 0.2s; }
  .strip-item:hover img { opacity: 1; }
  .strip-item.active { border-color: var(--blue); }
  .strip-item.active img { opacity: 1; }
  .strip-dot { position: absolute; bottom: 3px; right: 3px; width: 8px; height: 8px; border-radius: 50%; }
  .dot-verified { background: var(--accent); }
  .dot-review { background: var(--warning); }
  .dot-rejected { background: var(--danger); }

  /* Right Review & Decision Panel */
  .review-panel { width: 400px; background-color: var(--bg-panel); border-left: 1px solid var(--border); display: flex; flex-direction: column; overflow-y: auto; padding: 18px; }
  
  .filename-header { font-family: monospace; font-size: 0.95rem; color: #fff; font-weight: 700; word-break: break-all; margin-bottom: 4px; }
  .badge-row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
  .badge { padding: 3px 8px; border-radius: 4px; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; }
  .badge-verified { background: rgba(16,185,129,0.2); color: #34d399; border: 1px solid #059669; }
  .badge-review { background: rgba(245,158,11,0.2); color: #fbbf24; border: 1px solid #d97706; }
  .badge-rejected { background: rgba(239,68,68,0.2); color: #f87171; border: 1px solid #dc2626; }
  .badge-open { background: rgba(16,185,129,0.15); color: #6ee7b7; border: 1px solid rgba(16,185,129,0.3); }
  .badge-unverified { background: rgba(239,68,68,0.15); color: #fca5a5; border: 1px solid rgba(239,68,68,0.3); }
  
  .badge-conf-high { background: rgba(16,185,129,0.25); color: #6ee7b7; border: 1px solid #059669; }
  .badge-conf-med { background: rgba(245,158,11,0.25); color: #fcd34d; border: 1px solid #d97706; }
  .badge-conf-low { background: rgba(239,68,68,0.25); color: #fca5a5; border: 1px solid #dc2626; }

  /* Automated AI Decision Card (Task 2 & 3) */
  .ai-decision-card { background: rgba(30,41,59,0.7); border: 1px solid #3b82f6; border-radius: 8px; padding: 12px; margin-bottom: 14px; }
  .ai-decision-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 0.8rem; font-weight: 700; color: #93c5fd; }
  .ai-score-bar { height: 6px; background: #0f172a; border-radius: 3px; overflow: hidden; margin-bottom: 8px; }
  .ai-score-fill { height: 100%; background: #3b82f6; width: 0%; transition: width 0.3s; }
  .ai-reason-list { list-style: none; font-size: 0.75rem; color: #cbd5e1; }
  .ai-reason-list li { margin-bottom: 3px; position: relative; padding-left: 14px; line-height: 1.35; }
  .ai-reason-list li::before { content: "•"; position: absolute; left: 2px; color: #60a5fa; }
  .ai-reason-list li.warn::before { content: "⚠"; color: #f59e0b; left: 0; }
  .ai-reason-list li.reject::before { content: "✕"; color: #ef4444; left: 0; }

  .lic-warning-box { background: rgba(239,68,68,0.15); border: 1px solid #dc2626; border-radius: 6px; padding: 8px 12px; font-size: 0.76rem; color: #fca5a5; margin-bottom: 12px; display: none; }

  /* Metadata Field Table */
  .meta-group { margin-bottom: 12px; background: rgba(15,23,42,0.6); padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border); }
  .meta-row { display: flex; justify-content: space-between; font-size: 0.78rem; margin-bottom: 4px; }
  .meta-label { color: var(--text-muted); }
  .meta-value { color: #cbd5e1; font-weight: 500; text-align: right; max-width: 220px; word-break: break-word; }

  /* Form Controls */
  .form-group { margin-bottom: 12px; }
  .form-label { font-size: 0.72rem; text-transform: uppercase; font-weight: 700; color: var(--text-secondary); margin-bottom: 4px; display: block; }
  .radio-pill-group { display: flex; gap: 6px; flex-wrap: wrap; }
  .radio-pill { flex: 1; min-width: 85px; }
  .radio-pill input { display: none; }
  .radio-pill label { display: block; padding: 5px 8px; border-radius: 6px; background: #1e293b; color: #94a3b8; font-size: 0.75rem; font-weight: 600; text-align: center; cursor: pointer; border: 1px solid var(--border); transition: all 0.2s; }
  .radio-pill input:checked + label { background: #3b82f6; color: #fff; border-color: #3b82f6; }

  .notes-textarea { width: 100%; height: 50px; background: #0f172a; border: 1px solid var(--border); border-radius: 6px; color: #fff; padding: 6px 8px; font-size: 0.78rem; resize: none; }
  .notes-textarea:focus { outline: none; border-color: var(--blue); }

  /* Action Buttons */
  .actions-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
  .btn-approve { grid-column: span 2; background-color: var(--accent); color: #022c22; padding: 10px; border-radius: 6px; font-size: 0.9rem; font-weight: 700; border: none; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .btn-approve:hover:not(:disabled) { background-color: var(--accent-hover); }
  .btn-approve:disabled { opacity: 0.4; cursor: not-allowed; background-color: #334155; color: #94a3b8; }

  .btn-reject { background-color: rgba(239,68,68,0.2); color: #f87171; border: 1px solid #dc2626; padding: 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s; }
  .btn-reject:hover { background-color: var(--danger); color: #fff; }

  .btn-flag { background-color: #334155; color: #cbd5e1; border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s; }
  .btn-flag:hover { background-color: #475569; color: #fff; }

  /* Toast Notification */
  .toast { position: fixed; bottom: 20px; right: 20px; background: #1e293b; border: 1px solid #3b82f6; color: #fff; padding: 12px 20px; border-radius: 8px; font-size: 0.85rem; box-shadow: 0 10px 25px rgba(0,0,0,0.5); z-index: 100; transform: translateY(100px); opacity: 0; transition: all 0.3s ease; }
  .toast.show { transform: translateY(0); opacity: 1; }
  .toast.error { border-color: var(--danger); background: #450a0a; }
</style>
</head>
<body>

<header>
  <div class="logo-area">
    <h1>🌾 AgriCycle Dataset Review Studio</h1>
    <span class="badge-ai">🤖 AI-Assisted Automated Filtering</span>
  </div>
  <div class="nav-actions">
    <button onclick="undoLastDecision()" class="nav-btn nav-btn-undo" title="Revert last review decision">↩ Undo Decision</button>
    <a href="/contact_sheets/high_confidence_shortlist.html" target="_blank" class="nav-btn" style="border-color:#10b981; color:#6ee7b7;">⚡ HIGH Shortlist Sheet ↗</a>
    <a href="/contact_sheets/index.html" target="_blank" class="nav-btn">📑 Visual Contact Sheets ↗</a>
    <button onclick="regenerateSheets()" class="nav-btn">🔄 Refresh Sheets</button>
  </div>
</header>

<div class="main-layout">
  <!-- Sidebar -->
  <div class="sidebar">
    <div class="sidebar-section">
      <div class="sidebar-title">Verification Confidence (Task 3)</div>
      <div class="conf-tabs">
        <div class="conf-tab active" data-conf="all" onclick="setConfidenceFilter('all')">
          <span>All Confidence Levels</span>
          <span class="tab-badge" id="badgeConfAll">0</span>
        </div>
        <div class="conf-tab high" data-conf="HIGH" onclick="setConfidenceFilter('HIGH')">
          <span>🟢 Shortlisted (High)</span>
          <span class="tab-badge" id="badgeConfHigh">0</span>
        </div>
        <div class="conf-tab" data-conf="MEDIUM" onclick="setConfidenceFilter('MEDIUM')">
          <span>🟡 Needs Review (Medium)</span>
          <span class="tab-badge" id="badgeConfMed">0</span>
        </div>
        <div class="conf-tab low" data-conf="LOW" onclick="setConfidenceFilter('LOW')">
          <span>🔴 Auto-Rejected (Low)</span>
          <span class="tab-badge" id="badgeConfLow">0</span>
        </div>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-title">Status Filter</div>
      <div class="conf-tabs">
        <div class="conf-tab" data-status="NEEDS_REVIEW" onclick="setStatusFilter('NEEDS_REVIEW')">
          <span>⚠️ Needs Review</span>
          <span class="tab-badge" id="badgeReview">0</span>
        </div>
        <div class="conf-tab" data-status="VERIFIED" onclick="setStatusFilter('VERIFIED')">
          <span>✓ Verified Active</span>
          <span class="tab-badge" id="badgeVerified">0</span>
        </div>
        <div class="conf-tab" data-status="REJECTED" onclick="setStatusFilter('REJECTED')">
          <span>✕ Rejected</span>
          <span class="tab-badge" id="badgeRejected">0</span>
        </div>
        <div class="conf-tab" data-status="all" onclick="setStatusFilter('all')">
          <span>All Statuses</span>
          <span class="tab-badge" id="badgeAll">0</span>
        </div>
      </div>
    </div>

    <div class="sidebar-section" style="flex:1;">
      <div class="sidebar-title">Categories</div>
      <div class="category-list" id="categoryNav">
        <div class="cat-item active" onclick="setCategoryFilter('all')">
          <span>All Categories</span>
          <span class="cat-count" id="catAllCount">0</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Workspace Center -->
  <div class="workspace">
    <!-- Batch Action Toolbar (Task 4) -->
    <div class="workspace-topbar">
      <div class="batch-actions">
        <button class="btn-batch btn-batch-approve" onclick="batchApproveShortlist()" title="Batch approve only policy-eligible HIGH CONFIDENCE NEEDS_REVIEW candidates">
          ✓ Batch Approve Shortlist
        </button>
        <button class="btn-batch btn-batch-reject" onclick="batchRejectLowConfidence()" title="Batch reject clearly invalid LOW CONFIDENCE NEEDS_REVIEW candidates">
          ✕ Batch Reject Low Confidence
        </button>
        <button class="btn-batch btn-quick-filter" onclick="filterUncertainOnly()" title="Focus on borderline MEDIUM CONFIDENCE / uncertain queue awaiting review">
          🔍 Uncertain Queue
        </button>
        <a id="catContactSheetLink" href="/contact_sheets/index.html" target="_blank" class="btn-batch btn-quick-filter" style="text-decoration:none; display:inline-flex; align-items:center;" title="Open visual contact sheet grouped by active category">
          📑 Category Sheet ↗
        </a>
      </div>
      <div style="font-size:0.75rem; color:#94a3b8;" id="candidatePosition">
        Candidate 0 of 0
      </div>
    </div>

    <div class="viewport">
      <button class="nav-arrow arrow-left" onclick="prevImage()" title="Previous Image (←)">&#10094;</button>
      <img id="mainImg" class="inspect-img" src="" alt="Selected Image" onclick="toggleZoom(this)">
      <button class="nav-arrow arrow-right" onclick="nextImage()" title="Next Image (→)">&#10095;</button>
    </div>

    <div class="filmstrip" id="filmstrip"></div>
  </div>

  <!-- Right Review & Decision Panel -->
  <div class="review-panel">
    <div class="filename-header" id="panelFilename">filename.jpg</div>
    
    <div class="badge-row">
      <span class="badge" id="panelStatusBadge">NEEDS_REVIEW</span>
      <span class="badge" id="panelLicBadge">VERIFIED_OPEN</span>
      <span class="badge" id="panelConfBadge">CONFIDENCE</span>
    </div>

    <!-- AI Automated Decision Card (Task 2 & 3) -->
    <div class="ai-decision-card">
      <div class="ai-decision-header">
        <span>🤖 Automated Verification Analysis</span>
        <span id="aiAffinityScore">0.0</span>
      </div>
      <div class="ai-score-bar">
        <div class="ai-score-fill" id="aiScoreFill"></div>
      </div>
      <ul class="ai-reason-list" id="aiReasonList">
        <li>Analysis pending...</li>
      </ul>
    </div>

    <div class="lic-warning-box" id="licWarningBox">
      ⛔ <strong>Approval Blocked:</strong> Image has an <code>UNVERIFIED_LICENSE</code>. It cannot be approved into active splits until licence provenance is confirmed.
    </div>

    <div class="lic-warning-box" id="dupWarningBox" style="display:none; background:rgba(245,158,11,0.12); border-color:rgba(245,158,11,0.45); color:#fcd34d;">
      ⚠️ <strong>Duplicate Warning:</strong> <span id="dupWarningText"></span>
    </div>

    <div class="lic-warning-box" id="rejectReasonBox" style="display:none;">
      ❌ <strong>Rejection Reason:</strong> <span id="rejectReasonText"></span>
    </div>

    <div class="meta-group">
      <div class="meta-row"><span class="meta-label">Category:</span><span class="meta-value" id="metaCat">-</span></div>
      <div class="meta-row"><span class="meta-label">Resolution:</span><span class="meta-value" id="metaDim">-</span></div>
      <div class="meta-row"><span class="meta-label">Blur Variance:</span><span class="meta-value" id="metaBlur">-</span></div>
      <div class="meta-row"><span class="meta-label">Source Platform:</span><span class="meta-value" id="metaPlatform">-</span></div>
      <div class="meta-row"><span class="meta-label">Source ID:</span><span class="meta-value" id="metaSourceId">-</span></div>
      <div class="meta-row"><span class="meta-label">Licence Name:</span><span class="meta-value" id="metaLicName">-</span></div>
      <div class="meta-row"><span class="meta-label">Author / Artist:</span><span class="meta-value" id="metaAuthor">-</span></div>
      <div class="meta-row"><span class="meta-label">Downloaded:</span><span class="meta-value" id="metaDownloadedAt">-</span></div>
      <div class="meta-row"><span class="meta-label">Original Source:</span><span class="meta-value" id="metaSourceUrl">-</span></div>
    </div>

    <div class="form-group">
      <label class="form-label">Distance Perspective (1, 2, 3)</label>
      <div class="radio-pill-group">
        <div class="radio-pill">
          <input type="radio" name="distance" id="distClose" value="close-up">
          <label for="distClose">Close-up</label>
        </div>
        <div class="radio-pill">
          <input type="radio" name="distance" id="distMed" value="medium-distance" checked>
          <label for="distMed">Medium</label>
        </div>
        <div class="radio-pill">
          <input type="radio" name="distance" id="distWide" value="wide-distance">
          <label for="distWide">Wide</label>
        </div>
      </div>
    </div>

    <div class="form-group">
      <label class="form-label">Environment Setting (4, 5, 6)</label>
      <div class="radio-pill-group">
        <div class="radio-pill">
          <input type="radio" name="setting" id="setField" value="field" checked>
          <label for="setField">Field</label>
        </div>
        <div class="radio-pill">
          <input type="radio" name="setting" id="setStorage" value="storage">
          <label for="setStorage">Storage</label>
        </div>
        <div class="radio-pill">
          <input type="radio" name="setting" id="setProcessing" value="processing">
          <label for="setProcessing">Processing</label>
        </div>
      </div>
    </div>

    <div class="form-group">
      <label class="form-label">Auditor Observations / Reason</label>
      <textarea id="panelNotes" class="notes-textarea" placeholder="Add observations or rejection reason..."></textarea>
    </div>

    <div class="actions-grid">
      <button id="btnApprove" class="btn-approve" onclick="submitDecision('approve')">
        ✓ Approve Image (A)
      </button>
      <button class="btn-reject" onclick="submitDecision('reject')">
        ✕ Reject (R)
      </button>
      <button class="btn-flag" onclick="submitDecision('flag')">
        ⚠️ Flag / Skip (F)
      </button>
    </div>
  </div>
</div>

<div id="toast" class="toast">Action recorded</div>

<script>
  let allImages = [];
  let filteredImages = [];
  let currentIndex = 0;
  let activeStatus = 'NEEDS_REVIEW';
  let activeCategory = 'all';
  let activeConfidence = 'all';
  let categoryMeta = {};
  let automatedResults = {};

  async function init() {
    try {
      const resp = await fetch('/api/images');
      const data = await resp.json();
      allImages = data.images;
      categoryMeta = data.category_guidelines;
      automatedResults = data.automated_evaluations || {};

      buildCategoryNav();
      applyFilters();
    } catch (e) {
      showToast('Error loading dataset images: ' + e, true);
    }
  }

  function buildCategoryNav() {
    const nav = document.getElementById('categoryNav');
    const categories = [...new Set(allImages.map(i => i.category))];
    
    document.getElementById('catAllCount').innerText = allImages.length;

    categories.forEach(cat => {
      const count = allImages.filter(i => i.category === cat).length;
      const div = document.createElement('div');
      div.className = 'cat-item';
      div.setAttribute('data-cat', cat);
      div.onclick = () => setCategoryFilter(cat);
      div.innerHTML = `<span>${cat}</span><span class="cat-count">${count}</span>`;
      nav.appendChild(div);
    });
  }

  function setStatusFilter(status) {
    activeStatus = status;
    document.querySelectorAll('.conf-tabs [data-status]').forEach(t => {
      t.classList.toggle('active', t.getAttribute('data-status') === status);
    });
    applyFilters();
  }

  function setConfidenceFilter(conf) {
    activeConfidence = conf;
    document.querySelectorAll('.conf-tabs [data-conf]').forEach(t => {
      t.classList.toggle('active', t.getAttribute('data-conf') === conf);
    });
    applyFilters();
  }

  function filterUncertainOnly() {
    setConfidenceFilter('MEDIUM');
    setStatusFilter('NEEDS_REVIEW');
  }

  function setCategoryFilter(cat) {
    activeCategory = cat;
    document.querySelectorAll('.cat-item').forEach(c => {
      const match = c.getAttribute('data-cat') || 'all';
      c.classList.toggle('active', match === cat);
    });
    const sheetLink = document.getElementById('catContactSheetLink');
    if (sheetLink) {
      sheetLink.href = cat === 'all' ? '/contact_sheets/index.html' : `/contact_sheets/contact_sheet_${cat}.html`;
      sheetLink.innerText = cat === 'all' ? '📑 Category Sheet ↗' : `📑 ${cat} Sheet ↗`;
    }
    applyFilters();
  }

  function applyFilters() {
    filteredImages = allImages.filter(img => {
      const fn = img.filename;
      const autoRes = automatedResults[fn] || {};
      const imgConf = autoRes.confidence_level || 'MEDIUM';

      const matchStatus = (activeStatus === 'all') || (img.verification_status === activeStatus);
      const matchCat = (activeCategory === 'all') || (img.category === activeCategory);
      const matchConf = (activeConfidence === 'all') || (imgConf === activeConfidence);
      return matchStatus && matchCat && matchConf;
    });

    // Update counts
    document.getElementById('badgeReview').innerText = allImages.filter(i => i.verification_status === 'NEEDS_REVIEW').length;
    document.getElementById('badgeVerified').innerText = allImages.filter(i => i.verification_status === 'VERIFIED').length;
    document.getElementById('badgeRejected').innerText = allImages.filter(i => i.verification_status === 'REJECTED').length;
    document.getElementById('badgeAll').innerText = allImages.length;

    let hCnt = 0, mCnt = 0, lCnt = 0;
    allImages.forEach(i => {
      const a = automatedResults[i.filename] || {};
      if (a.confidence_level === 'HIGH') hCnt++;
      else if (a.confidence_level === 'LOW') lCnt++;
      else mCnt++;
    });
    document.getElementById('badgeConfHigh').innerText = hCnt;
    document.getElementById('badgeConfMed').innerText = mCnt;
    document.getElementById('badgeConfLow').innerText = lCnt;
    document.getElementById('badgeConfAll').innerText = allImages.length;

    currentIndex = 0;
    renderFilmstrip();
    showCurrent();
  }

  function renderFilmstrip() {
    const strip = document.getElementById('filmstrip');
    strip.innerHTML = '';
    
    filteredImages.forEach((img, idx) => {
      const d = document.createElement('div');
      d.className = 'strip-item' + (idx === currentIndex ? ' active' : '');
      const dotClass = img.verification_status === 'VERIFIED' ? 'dot-verified' : 
                       (img.verification_status === 'REJECTED' ? 'dot-rejected' : 'dot-review');
      d.innerHTML = `
        <img src="/dataset/${img.rel_path.replace(/\\\\/g, '/')}" loading="lazy">
        <span class="strip-dot ${dotClass}"></span>
      `;
      d.onclick = () => { currentIndex = idx; showCurrent(); };
      strip.appendChild(d);
    });
  }

  function showCurrent() {
    const posLabel = document.getElementById('candidatePosition');
    if (filteredImages.length === 0) {
      document.getElementById('mainImg').src = '';
      document.getElementById('panelFilename').innerText = 'No images match filter';
      document.getElementById('btnApprove').disabled = true;
      posLabel.innerText = '0 of 0';
      return;
    }

    posLabel.innerText = `Candidate ${currentIndex + 1} of ${filteredImages.length}`;
    const cur = filteredImages[currentIndex];
    const imgSrc = '/dataset/' + cur.rel_path.replace(/\\\\/g, '/');
    
    const mainImg = document.getElementById('mainImg');
    mainImg.src = imgSrc;
    mainImg.classList.remove('zoomed');

    document.getElementById('panelFilename').innerText = cur.filename;
    
    // Status badge
    const stBadge = document.getElementById('panelStatusBadge');
    stBadge.innerText = cur.verification_status;
    stBadge.className = 'badge badge-' + (cur.verification_status === 'VERIFIED' ? 'verified' : (cur.verification_status === 'REJECTED' ? 'rejected' : 'review'));

    // Licence badge
    const licBadge = document.getElementById('panelLicBadge');
    const isLicOpen = cur.license_status === 'VERIFIED_OPEN_LICENSE';
    licBadge.innerText = isLicOpen ? '🛡️ ' + cur.license_name : '⚠️ UNVERIFIED LIC';
    licBadge.className = 'badge ' + (isLicOpen ? 'badge-open' : 'badge-unverified');

    // Confidence badge
    const autoRes = automatedResults[cur.filename] || { confidence_level: 'MEDIUM', affinity_score: 0.5, reasons: [] };
    const confBadge = document.getElementById('panelConfBadge');
    confBadge.innerText = autoRes.confidence_level + ' CONFIDENCE';
    confBadge.className = 'badge badge-conf-' + autoRes.confidence_level.toLowerCase();

    // AI Decision Card
    document.getElementById('aiAffinityScore').innerText = `Affinity: ${(autoRes.affinity_score * 100).toFixed(0)}%`;
    document.getElementById('aiScoreFill').style.width = `${autoRes.affinity_score * 100}%`;
    document.getElementById('aiScoreFill').style.backgroundColor = autoRes.confidence_level === 'HIGH' ? '#10b981' : (autoRes.confidence_level === 'LOW' ? '#ef4444' : '#f59e0b');

    const reasonList = document.getElementById('aiReasonList');
    reasonList.innerHTML = '';
    (autoRes.reasons || []).forEach(r => {
      const li = document.createElement('li');
      li.innerText = r;
      if (r.toLowerCase().includes('reject') || r.toLowerCase().includes('below') || r.toLowerCase().includes('drawing')) li.className = 'reject';
      else if (r.toLowerCase().includes('unverified') || r.toLowerCase().includes('moderate')) li.className = 'warn';
      reasonList.appendChild(li);
    });

    // Licence warning & Approve button gating
    const warnBox = document.getElementById('licWarningBox');
    const btnApprove = document.getElementById('btnApprove');
    if (!isLicOpen) {
      warnBox.style.display = 'block';
      btnApprove.disabled = true;
      btnApprove.title = 'Approval blocked: Licence must be verified open first';
    } else {
      warnBox.style.display = 'none';
      btnApprove.disabled = false;
      btnApprove.title = 'Approve this image (A)';
    }

    // Duplicate warning box
    const dupBox = document.getElementById('dupWarningBox');
    const dupText = document.getElementById('dupWarningText');
    if (autoRes.duplicate_warning) {
      dupText.innerText = autoRes.duplicate_warning;
      dupBox.style.display = 'block';
    } else {
      dupBox.style.display = 'none';
    }

    // Rejection reason box
    const rejBox = document.getElementById('rejectReasonBox');
    const rejText = document.getElementById('rejectReasonText');
    const rejReasons = (autoRes.reasons || []).filter(r =>
      r.toLowerCase().includes('reject') || r.toLowerCase().includes('duplicate') || r.toLowerCase().includes('corrupt')
    );
    const reasonStr = cur.rejection_reason || (cur.verification_status === 'REJECTED' ? cur.notes : '') || (autoRes.confidence_level === 'LOW' ? rejReasons.join('; ') : '');
    if (reasonStr) {
      rejText.innerText = reasonStr;
      rejBox.style.display = 'block';
    } else {
      rejBox.style.display = 'none';
    }

    // Metadata table
    document.getElementById('metaCat').innerText = cur.category;
    document.getElementById('metaDim').innerText = `${cur.image_width} x ${cur.image_height}`;
    document.getElementById('metaBlur').innerText = cur.blur_score;
    document.getElementById('metaPlatform').innerText = cur.source_platform;
    document.getElementById('metaSourceId').innerText = cur.source_id || '—';
    document.getElementById('metaLicName').innerText = cur.license_name + (cur.license_url ? ` (${cur.license_url})` : '');

    let author = cur.author || 'Contributor';
    if ((!cur.author || cur.author === '') && cur.notes && cur.notes.includes('Author:')) {
      author = cur.notes.split('Author:')[1].split('|')[0].trim();
    }
    document.getElementById('metaAuthor').innerText = author;
    document.getElementById('metaDownloadedAt').innerText = cur.downloaded_at ? cur.downloaded_at.slice(0, 19).replace('T', ' ') : '—';

    const srcUrlEl = document.getElementById('metaSourceUrl');
    if (cur.source_url && cur.source_url.startsWith('http')) {
      srcUrlEl.innerHTML = `<a href="${cur.source_url}" target="_blank" style="color:#60a5fa; text-decoration:underline;">View Source ↗</a>`;
    } else {
      srcUrlEl.innerText = cur.source_url || '—';
    }

    // Diversity default radios
    if (cur.distance_view && cur.distance_view !== 'unspecified') {
      const el = document.querySelector(`input[name="distance"][value="${cur.distance_view}"]`);
      if (el) el.checked = true;
    }
    if (cur.setting && cur.setting !== 'unspecified') {
      const el = document.querySelector(`input[name="setting"][value="${cur.setting}"]`);
      if (el) el.checked = true;
    }
    document.getElementById('panelNotes').value = cur.notes || '';

    // Highlight filmstrip
    document.querySelectorAll('.strip-item').forEach((item, idx) => {
      item.classList.toggle('active', idx === currentIndex);
      if (idx === currentIndex) {
        item.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
  }

  function nextImage() {
    if (currentIndex < filteredImages.length - 1) {
      currentIndex++;
      showCurrent();
    }
  }

  function prevImage() {
    if (currentIndex > 0) {
      currentIndex--;
      showCurrent();
    }
  }

  function toggleZoom(img) {
    img.classList.toggle('zoomed');
  }

  async function submitDecision(action) {
    if (filteredImages.length === 0) return;
    const cur = filteredImages[currentIndex];
    
    const distEl = document.querySelector('input[name="distance"]:checked');
    const setEl = document.querySelector('input[name="setting"]:checked');
    const notes = document.getElementById('panelNotes').value.trim();

    const payload = {
      filename: cur.filename,
      action: action,
      distance_view: distEl ? distEl.value : 'medium-distance',
      setting: setEl ? setEl.value : 'field',
      notes: notes,
      category: cur.category
    };

    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      
      if (!res.ok) {
        showToast(data.message || 'Error executing action', true);
        return;
      }

      showToast(`✓ Image [${cur.filename}] -> ${action.toUpperCase()}`);

      cur.verification_status = data.record.verification_status;
      cur.diversity_verified = data.record.diversity_verified;
      cur.distance_view = data.record.distance_view;
      cur.setting = data.record.setting;
      cur.notes = data.record.notes;

      if (activeStatus === 'NEEDS_REVIEW') {
        filteredImages.splice(currentIndex, 1);
        if (currentIndex >= filteredImages.length) currentIndex = Math.max(0, filteredImages.length - 1);
        renderFilmstrip();
        showCurrent();
      } else {
        renderFilmstrip();
        showCurrent();
      }
    } catch (e) {
      showToast('Network error: ' + e, true);
    }
  }

  async function batchApproveShortlist() {
    const eligible = filteredImages.filter(img => {
      const autoRes = automatedResults[img.filename] || {};
      return autoRes.confidence_level === 'HIGH' && img.license_status === 'VERIFIED_OPEN_LICENSE' && img.verification_status === 'NEEDS_REVIEW';
    });

    if (eligible.length === 0) {
      showToast('No eligible unreviewed candidates with HIGH CONFIDENCE & verified open licence found in current view.', true);
      return;
    }

    if (!confirm(`Are you sure you want to batch-approve ${eligible.length} shortlisted candidates? All candidates have been pre-validated for open licensing, resolution, and biomass category affinity.`)) {
      return;
    }

    showToast(`Batch approving ${eligible.length} candidates...`);
    try {
      const res = await fetch('/api/batch_review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          filenames: eligible.map(e => e.filename)
        })
      });
      const data = await res.json();
      showToast(data.message || 'Batch approved successfully!');
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      showToast('Batch approval error: ' + e, true);
    }
  }

  async function batchRejectLowConfidence() {
    const toReject = filteredImages.filter(img => {
      const autoRes = automatedResults[img.filename] || {};
      return autoRes.confidence_level === 'LOW' && img.verification_status === 'NEEDS_REVIEW';
    });

    if (toReject.length === 0) {
      showToast('No unreviewed candidates with LOW CONFIDENCE found in current view.', true);
      return;
    }

    if (!confirm(`Are you sure you want to batch-reject ${toReject.length} candidates? These candidates triggered illustration/diagram, blur, or off-topic rejection rules.`)) {
      return;
    }

    showToast(`Batch rejecting ${toReject.length} candidates...`);
    try {
      const res = await fetch('/api/batch_review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          filenames: toReject.map(e => e.filename)
        })
      });
      const data = await res.json();
      showToast(data.message || 'Batch rejected successfully!');
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      showToast('Batch rejection error: ' + e, true);
    }
  }

  async function undoLastDecision() {
    showToast('Undoing last decision...');
    try {
      const res = await fetch('/api/undo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Cannot undo', true);
        return;
      }
      showToast(`↩ Reverted decision on [${data.reverted_record.filename}]`);
      setTimeout(() => window.location.reload(), 1000);
    } catch (e) {
      showToast('Undo error: ' + e, true);
    }
  }

  async function regenerateSheets() {
    showToast('Regenerating contact sheets...');
    try {
      const res = await fetch('/api/regenerate_sheets', { method: 'POST' });
      const data = await res.json();
      showToast(data.message || 'Contact sheets regenerated!');
    } catch (e) {
      showToast('Error refreshing contact sheets: ' + e, true);
    }
  }

  function showToast(msg, isError = false) {
    const t = document.getElementById('toast');
    t.innerText = msg;
    t.className = 'toast show' + (isError ? ' error' : '');
    setTimeout(() => t.classList.remove('show'), 3000);
  }

  // Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
    
    if (e.key === 'ArrowRight' || e.key === ']') nextImage();
    if (e.key === 'ArrowLeft' || e.key === '[') prevImage();
    if (e.key === 'a' || e.key === 'A') {
      const btn = document.getElementById('btnApprove');
      if (!btn.disabled) submitDecision('approve');
    }
    if (e.key === 'r' || e.key === 'R') submitDecision('reject');
    if (e.key === 'f' || e.key === 'F') submitDecision('flag');

    if (e.key === '1') document.getElementById('distClose').checked = true;
    if (e.key === '2') document.getElementById('distMed').checked = true;
    if (e.key === '3') document.getElementById('distWide').checked = true;
    if (e.key === '4') document.getElementById('setField').checked = true;
    if (e.key === '5') document.getElementById('setStorage').checked = true;
    if (e.key === '6') document.getElementById('setProcessing').checked = true;
  });

  window.onload = init;
</script>
</body>
</html>
"""


class ReviewRequestHandler(BaseHTTPRequestHandler):
    """Handles review tool API and file serving with batch review and AI verification."""

    def log_message(self, format: str, *args: Any) -> None:
        pass

    def send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        # 1. Main Review UI
        if path == "/" or path == "/index.html":
            content = get_html_ui().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(content)
            return

        # 2. API: Get Images & Automated Verification Results
        if path == "/api/images":
            records = load_metadata()
            auto_eval = evaluate_entire_dataset()
            data = {
                "total": len(records),
                "images": records,
                "category_guidelines": CATEGORY_GUIDELINES,
                "automated_evaluations": auto_eval.get("results", {}),
                "summary": {
                    "high": len(auto_eval.get("high_confidence_shortlist", [])),
                    "medium": len(auto_eval.get("medium_confidence_review", [])),
                    "low": len(auto_eval.get("low_confidence_rejected", [])),
                }
            }
            content = json.dumps(data).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(content)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(content)
            return

        # 3. API: Get Audit History
        if path == "/api/audit_history":
            history = get_audit_history(limit=50)
            content = json.dumps({"history": history}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(content)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(content)
            return

        # 4. Serve raw dataset image files
        if path.startswith("/dataset/"):
            rel_path = path[len("/dataset/"):]
            file_path = (DATASET_DIR / rel_path).resolve()
            if not file_path.exists() or not str(file_path).startswith(str(DATASET_DIR)):
                self.send_error(404, "Image file not found")
                return
            
            mime, _ = mimetypes.guess_type(str(file_path))
            if not mime:
                mime = "image/jpeg"
            try:
                with open(file_path, "rb") as f:
                    img_data = f.read()
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(img_data)))
                self.send_header("Cache-Control", "public, max-age=3600")
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(img_data)
            except Exception as e:
                self.send_error(500, f"Error reading image: {e}")
            return

        # 5. Serve contact sheets
        if path.startswith("/contact_sheets/"):
            rel_path = path[len("/contact_sheets/"):]
            file_path = (REPORTS_DIR / "contact_sheets" / rel_path).resolve()
            if not file_path.exists():
                self.send_error(404, "Contact sheet file not found")
                return
            mime, _ = mimetypes.guess_type(str(file_path))
            if not mime:
                mime = "text/html"
            try:
                with open(file_path, "rb") as f:
                    sheet_data = f.read()
                self.send_response(200)
                self.send_header("Content-Type", f"{mime}; charset=utf-8")
                self.send_header("Content-Length", str(len(sheet_data)))
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(sheet_data)
            except Exception as e:
                self.send_error(500, f"Error reading sheet: {e}")
            return

        self.send_error(404, "Not found")

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        # 1. API: Single Image Decision
        if path == "/api/review":
            content_len = int(self.headers.get("Content-Length", 0))
            post_body = self.rfile.read(content_len).decode("utf-8")
            try:
                payload = json.loads(post_body)
            except Exception:
                self.send_error(400, "Invalid JSON body")
                return

            filename = payload.get("filename")
            action = payload.get("action")
            distance = payload.get("distance_view", "medium-distance")
            setting = payload.get("setting", "field")
            notes = payload.get("notes", "")

            records = load_metadata()
            target_idx = -1
            for idx, r in enumerate(records):
                if r["filename"] == filename:
                    target_idx = idx
                    break

            if target_idx == -1:
                self.send_error(404, f"Image {filename} not found in metadata registry")
                return

            row = records[target_idx]
            prev_status = row.get("verification_status", "NEEDS_REVIEW")

            # Licence & Image Validity Gate: Unverified licences or invalid/missing images cannot be approved
            if action == "approve":
                if row.get("license_status") != "VERIFIED_OPEN_LICENSE":
                    err_resp = json.dumps({
                        "status": "error",
                        "message": f"Approval blocked: Image [{filename}] has licence status '{row.get('license_status')}'. Only VERIFIED_OPEN_LICENSE images can be approved."
                    }).encode("utf-8")
                    self.send_response(400)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(err_resp)))
                    self.send_cors_headers()
                    self.end_headers()
                    self.wfile.write(err_resp)
                    return

                rel_p = row.get("rel_path") or f"raw/{row.get('category', '')}/{filename}"
                img_obj, img_err = load_and_validate_image(DATASET_DIR / rel_p)
                if img_err or img_obj is None:
                    err_resp = json.dumps({
                        "status": "error",
                        "message": f"Approval blocked: Image [{filename}] is missing or unreadable ({img_err or 'missing file'})."
                    }).encode("utf-8")
                    self.send_response(400)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(err_resp)))
                    self.send_cors_headers()
                    self.end_headers()
                    self.wfile.write(err_resp)
                    return

                row["verification_status"] = "VERIFIED"
                row["diversity_verified"] = "YES"
                row["decision_source"] = "human_reviewer"
                row["rejection_reason"] = ""
                row["distance_view"] = distance if distance in DIVERSITY_DISTANCES else "medium-distance"
                row["setting"] = setting if setting in DIVERSITY_SETTINGS else "field"
                if notes:
                    row["notes"] = notes

            elif action == "reject":
                row["verification_status"] = "REJECTED"
                row["diversity_verified"] = "NO"
                row["decision_source"] = "human_reviewer"
                row["rejection_reason"] = notes or "Manual reviewer rejection"
                if notes:
                    row["notes"] = f"Rejected: {notes}"

            elif action == "flag":
                row["verification_status"] = "NEEDS_REVIEW"
                row["diversity_verified"] = "NO"
                row["decision_source"] = "human_reviewer"
                if notes:
                    row["notes"] = f"Flagged: {notes}"

            save_metadata(records)
            split_stats = sync_splits_from_metadata()
            generate_review_report()
            generate_high_confidence_review_queue()
            generate_high_confidence_review_queue()

            # Record audit event
            log_audit_event(
                filename=filename,
                category=row.get("category", ""),
                action=action,
                previous_status=prev_status,
                new_status=row["verification_status"],
                actor="human_reviewer",
                reason=notes or f"Manual review decision: {action}",
                diversity_view=row.get("distance_view", "unspecified"),
                diversity_setting=row.get("setting", "unspecified"),
                license_status=row.get("license_status", ""),
            )

            resp_data = {
                "status": "success",
                "message": f"Successfully updated {filename} -> {action.upper()}",
                "record": row,
                "splits": split_stats,
            }
            resp_bytes = json.dumps(resp_data).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(resp_bytes)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(resp_bytes)
            return

        # 2. API: Batch Review Decisions (Task 4)
        if path == "/api/batch_review":
            content_len = int(self.headers.get("Content-Length", 0))
            post_body = self.rfile.read(content_len).decode("utf-8")
            try:
                payload = json.loads(post_body)
            except Exception:
                self.send_error(400, "Invalid JSON body")
                return

            action = payload.get("action")
            filenames = payload.get("filenames", [])

            if not filenames:
                self.send_error(400, "No filenames provided for batch review")
                return

            records = load_metadata()
            rec_map = {r["filename"]: r for r in records}
            eval_summary = evaluate_entire_dataset()
            eval_results = eval_summary.get("results", {})
            processed_count = 0
            skipped_unverified = 0
            skipped_historical = 0
            skipped_policy = 0

            for fn in filenames:
                if fn not in rec_map:
                    continue
                row = rec_map[fn]
                prev_st = row.get("verification_status", "NEEDS_REVIEW")

                # Never overwrite existing human decisions (VERIFIED / REJECTED) in batch mode
                if prev_st != "NEEDS_REVIEW":
                    skipped_historical += 1
                    continue

                auto_verdict = eval_results.get(fn, {})
                conf_level = auto_verdict.get("confidence_level", "MEDIUM")

                if action == "approve":
                    # Strictly enforce licence, HIGH-confidence, and valid-image gate
                    if row.get("license_status") != "VERIFIED_OPEN_LICENSE":
                        skipped_unverified += 1
                        continue
                    if conf_level != "HIGH":
                        skipped_policy += 1
                        continue
                    rel_p = row.get("rel_path") or f"raw/{row.get('category', '')}/{fn}"
                    img_obj, img_err = load_and_validate_image(DATASET_DIR / rel_p)
                    if img_err or img_obj is None:
                        skipped_policy += 1
                        continue
                    row["verification_status"] = "VERIFIED"
                    row["diversity_verified"] = "YES"
                    row["decision_source"] = "batch_shortlist_policy"
                    row["confidence_level"] = conf_level
                    row["rejection_reason"] = ""
                    row["distance_view"] = "medium-distance"
                    row["setting"] = "field"
                    row["notes"] = "Batch approved via policy-permitted HIGH-confidence shortlist"
                elif action == "reject":
                    row["verification_status"] = "REJECTED"
                    row["diversity_verified"] = "NO"
                    row["decision_source"] = "batch_reject_invalid"
                    row["confidence_level"] = conf_level
                    reasons_txt = "; ".join(auto_verdict.get("reasons", [])[:2])
                    row["rejection_reason"] = reasons_txt or "Batch rejected via automated quality/category filters"
                    row["notes"] = f"Batch rejected: {row['rejection_reason']}"

                log_audit_event(
                    filename=fn,
                    category=row.get("category", ""),
                    action=f"batch_{action}",
                    previous_status=prev_st,
                    new_status=row["verification_status"],
                    actor="automated_batch_reviewer",
                    reason="Batch review action",
                    diversity_view=row.get("distance_view", "unspecified"),
                    diversity_setting=row.get("setting", "unspecified"),
                    license_status=row.get("license_status", ""),
                )
                processed_count += 1

            save_metadata(records)
            split_stats = sync_splits_from_metadata()
            generate_review_report()
            generate_high_confidence_review_queue()

            msg = f"Batch {action} completed: {processed_count} images updated."
            if skipped_unverified > 0:
                msg += f" ({skipped_unverified} skipped due to unverified licences)"

            resp_bytes = json.dumps({
                "status": "success",
                "message": msg,
                "processed": processed_count,
                "skipped_unverified": skipped_unverified,
                "splits": split_stats,
            }).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(resp_bytes)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(resp_bytes)
            return

        # 3. API: Undo Last Decision (Task 4)
        if path == "/api/undo":
            records = load_metadata()
            reverted = undo_last_action(records)
            if not reverted:
                err_resp = json.dumps({"status": "error", "message": "No actions available to undo"}).encode("utf-8")
                self.send_response(400)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(err_resp)))
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(err_resp)
                return

            save_metadata(records)
            split_stats = sync_splits_from_metadata()
            generate_review_report()
            generate_high_confidence_review_queue()

            resp_bytes = json.dumps({
                "status": "success",
                "message": f"Successfully reverted action on {reverted['filename']}",
                "reverted_record": reverted,
                "splits": split_stats,
            }).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(resp_bytes)))
            self.send_cors_headers()
            self.end_headers()
            self.wfile.write(resp_bytes)
            return

        # 4. API: Regenerate Contact Sheets
        if path == "/api/regenerate_sheets":
            try:
                generate_all_contact_sheets()
                resp_bytes = json.dumps({"status": "success", "message": "All contact sheets regenerated successfully!"}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(resp_bytes)))
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(resp_bytes)
            except Exception as e:
                self.send_error(500, f"Error generating contact sheets: {e}")
            return

        self.send_error(404, "Not found")


def start_server(port: int = 8050) -> None:
    server_address = ("127.0.0.1", port)
    httpd = HTTPServer(server_address, ReviewRequestHandler)
    print("=" * 65)
    print("🌾 AGRICYCLE AI-ASSISTED DATASET REVIEW STUDIO")
    print("=" * 65)
    print(f"🚀 Running locally at: http://localhost:{port}")
    print(f"📑 Contact sheets view: http://localhost:{port}/contact_sheets/index.html")
    print("⌨️ Press Ctrl+C to stop the server.")
    print("=" * 65)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n🛑 Review server stopped.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    port = 8050
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    start_server(port=port)
