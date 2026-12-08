"""
AgriCycle Visual Contact Sheet Generator.
Generates responsive, self-contained HTML visual contact sheets for each of the
10 agricultural waste categories and a master overview index.

Author: Samarth (Member 4 - AI + Images + Testing)
"""

import sys
import csv
import html
import json
import os
from pathlib import Path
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
)
from category_verifier import (
    evaluate_entire_dataset,
    get_eligible_high_review_candidates,
    resolve_record_author,
)

SHEETS_OUTPUT_DIR = REPORTS_DIR / "contact_sheets"

# Category Visual Guidance & Rejection Criteria (Task 3)
CATEGORY_GUIDELINES = {
    "paddy_straw": {
        "title": "Paddy Straw / Rice Straw",
        "description": "Dry or weathered stalks, stems, and stubble remaining after threshing rice/paddy crops.",
        "positive": ["Loose golden-yellow or bleached straw piles", "Tied agricultural straw sheaves/bundles", "Stubble fields after harvesting with residue stacks", "Storage ricks/stacks in rural settings"],
        "negative_reject": ["Living green paddy plants in water", "Mushroom fruiting bodies without agricultural context", "Synthetic straw-like plastic items", "Straw hats or decorative woven handicrafts"]
    },
    "rice_husk": {
        "title": "Rice Husk / Chaff",
        "description": "Hard protective outer coatings of rice grains separated during modern or traditional milling.",
        "positive": ["Granular golden-brown husk heaps outside mills", "Close-up macro of coarse husk flakes", "Storage piles at biomass energy facilities", "Bulk storage heaps in agro-processing units"],
        "negative_reject": ["Clean edible white/brown rice grains", "Paddy straw stalks (wrong waste type)", "Sand, wood shavings, or generic sawdust", "Rice packaging sacks without visible husk biomass"]
    },
    "sugarcane_bagasse": {
        "title": "Sugarcane Bagasse",
        "description": "Dry, pulpy, fibrous residue left behind after crushing sugarcane stalks for juice extraction.",
        "positive": ["Coarse fibrous mounds at sugar mills or jaggery crushers", "Piles of shredded dry sugarcane fibers", "Bagasse storage yards for boilers and cogeneration", "Close-up fibrous pulp textures"],
        "negative_reject": ["Intact fresh sugarcane stalks with leaves", "Sugar crystals or molasses syrup", "Wood chips or paper mulch", "Sugarcane juice crushing machinery without residue piles"]
    },
    "coconut_husk": {
        "title": "Coconut Husk & Coir",
        "description": "Fibrous outer mesocarp and brown husk shells of ripe coconuts prior to or after coir extraction.",
        "positive": ["Halved or fragmented dry fibrous coconut husks", "Heaps of raw husks at coir de-fibering mills", "Coir pith / peat byproduct heaps", "Weathered brown husks on plantation floors"],
        "negative_reject": ["Whole green/tender drinking coconuts with water", "White edible endosperm/meat", "Manufactured coir doormats, ropes, or retail brushes", "Intact coconut palm trees with living fronds"]
    },
    "wheat_straw": {
        "title": "Wheat Straw",
        "description": "Golden-brown dry stems and threshing residue remaining following wheat harvest.",
        "positive": ["Rectangular or round straw bales in fields", "Threshed straw windrows and chaff heaps", "Stubble fields with loose agricultural straw", "Barn storage piles for fodder and biomass"],
        "negative_reject": ["Living standing green wheat crops", "Whole wheat bread, flour, or grains", "Combine harvesters or tractors without clear straw mounds", "Hay containing mixed clover or flowering weeds"]
    },
    "groundnut_shells": {
        "title": "Groundnut Shells / Pods",
        "description": "Cracked, brittle empty pods and hulls separated from peanuts/groundnuts during shelling.",
        "positive": ["Mounds of hollow pod shells outside decorticators", "Crushed peanut hulls in storage bins", "Groundnut shell piles used for bio-briquettes", "Close-up of dried tan/beige reticulated pod shells"],
        "negative_reject": ["Whole uncracked groundnut pods with nuts inside", "Roasted/salted edible peanut kernels", "Peanut butter or processed confectioneries", "Empty soil or unharvested groundnut plants"]
    },
    "corn_stover": {
        "title": "Corn Stover",
        "description": "Post-harvest residue including dried stalks, husks, cobs, and leaves of Zea mays (maize).",
        "positive": ["Harvested maize stalk bales and field windrows", "Mounds of stripped cobs (without kernels)", "Dried chopped stover piles in farmyards", "Weathered corn stalks left across harvested fields"],
        "negative_reject": ["Fresh sweet corn ears ready for consumption", "Living lush green maize crop fields", "Popcorn or processed corn snacks", "Agricultural tractors without visible crop residue"]
    },
    "areca_leaf": {
        "title": "Areca Leaf Sheaths",
        "description": "Fallen natural leaf sheaths and fronds shed by Areca catechu (betel nut) palms.",
        "positive": ["Fallen dried leaf sheaths collected in plantations", "Bundles of raw curved beige/tan sheaths stored for processing", "Close-up of natural fibrous sheath texture", "Air-drying sheaths arranged on farm racks"],
        "negative_reject": ["Manufactured dinner plates, cups, or bowls pressed from sheath", "Whole arecanut fruits (betel nuts)", "Living areca palm canopy on trees", "Unrelated banana or palm leaves"]
    },
    "cotton_stalk": {
        "title": "Cotton Stalk Biomass",
        "description": "Woody, branched stalks and root residue remaining after cotton bolls are hand-picked or harvested.",
        "positive": ["Dried woody brown stalks standing in post-harvest fields", "Uprooted cotton stalk heaps piled along field edges", "Chipped cotton residue for gasification", "Stalk bundles tied for rural domestic fuel"],
        "negative_reject": ["Lush green flowering cotton plants", "Fluffy white raw cotton lint or ginned cotton fiber", "Finished cotton yarn, garments, or textile apparel", "Weeds or thorn bushes in non-agricultural land"]
    },
    "non_agricultural_waste": {
        "title": "Non-Agricultural / Background / Other",
        "description": "Synthetic materials, municipal waste, packaging, litter, and unrelated non-biomass artifacts.",
        "positive": ["Crushed plastic bottles and synthetic bags", "Discarded cardboard packaging and cartons", "Scrap metal, aluminum cans, or foil", "Glass bottles and mixed municipal refuse"],
        "negative_reject": ["Agricultural crop residue (paddy straw, husk, etc.)", "Compost piles composed purely of crop biomass", "Forest timber logs or natural deadwood", "Pristine natural scenery without discard materials"]
    }
}


def load_metadata() -> List[Dict[str, Any]]:
    """Loads dataset/image_metadata.csv."""
    if not METADATA_FILE.exists():
        return []
    with open(METADATA_FILE, mode="r", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def get_html_head(title: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title} — AgriCycle Visual Review</title>
<style>
  :root {{
    --bg-primary: #0f172a;
    --bg-secondary: #1e293b;
    --bg-card: #1e293b;
    --bg-hover: #334155;
    --border-color: #334155;
    --text-primary: #f8fafc;
    --text-secondary: #94a3b8;
    --text-muted: #64748b;
    --accent: #22c55e;
    --accent-hover: #16a34a;
    --status-verified: #10b981;
    --status-review: #f59e0b;
    --status-rejected: #ef4444;
    --badge-open-lic: #059669;
    --badge-unver-lic: #dc2626;
  }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }}
  body {{ background-color: var(--bg-primary); color: var(--text-primary); line-height: 1.5; padding: 20px; }}
  .container {{ max-width: 1440px; margin: 0 auto; }}

  /* Top Navigation */
  header {{ background-color: var(--bg-secondary); border-radius: 12px; padding: 20px 28px; margin-bottom: 24px; border: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; }}
  .header-left h1 {{ font-size: 1.6rem; color: #fff; display: flex; align-items: center; gap: 10px; }}
  .header-left p {{ color: var(--text-secondary); font-size: 0.9rem; margin-top: 4px; }}
  .nav-links {{ display: flex; gap: 10px; flex-wrap: wrap; }}
  .btn {{ padding: 8px 16px; border-radius: 6px; font-weight: 600; font-size: 0.85rem; text-decoration: none; cursor: pointer; border: 1px solid var(--border-color); transition: all 0.2s ease; display: inline-flex; align-items: center; gap: 6px; }}
  .btn-primary {{ background-color: var(--accent); color: #022c22; border-color: var(--accent); }}
  .btn-primary:hover {{ background-color: var(--accent-hover); }}
  .btn-secondary {{ background-color: #334155; color: #fff; }}
  .btn-secondary:hover {{ background-color: #475569; }}

  /* Guidance Card */
  .guidance-box {{ background-color: #172554; border: 1px solid #1e40af; border-radius: 10px; padding: 18px 24px; margin-bottom: 24px; }}
  .guidance-header {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }}
  .guidance-title {{ font-size: 1.1rem; color: #93c5fd; font-weight: 700; }}
  .guidance-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 10px; }}
  .guide-col {{ background-color: rgba(15, 23, 42, 0.6); padding: 12px 16px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08); }}
  .guide-col h4 {{ font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }}
  .guide-pos h4 {{ color: #4ade80; }}
  .guide-neg h4 {{ color: #f87171; }}
  .guide-col ul {{ list-style-type: none; font-size: 0.85rem; color: #cbd5e1; }}
  .guide-col li {{ margin-bottom: 4px; position: relative; padding-left: 18px; }}
  .guide-pos li::before {{ content: "✓"; position: absolute; left: 0; color: #4ade80; font-weight: bold; }}
  .guide-neg li::before {{ content: "✕"; position: absolute; left: 0; color: #f87171; font-weight: bold; }}

  /* Controls & Filters Bar */
  .controls-bar {{ background-color: var(--bg-secondary); border: 1px solid var(--border-color); border-radius: 10px; padding: 14px 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; }}
  .filter-group {{ display: flex; gap: 8px; align-items: center; }}
  .filter-btn {{ padding: 6px 14px; border-radius: 20px; font-size: 0.8rem; font-weight: 600; cursor: pointer; border: 1px solid var(--border-color); background-color: #334155; color: var(--text-secondary); transition: all 0.2s; }}
  .filter-btn.active {{ background-color: #3b82f6; color: #fff; border-color: #3b82f6; }}
  .search-input {{ background-color: #0f172a; border: 1px solid var(--border-color); color: #fff; padding: 6px 14px; border-radius: 6px; font-size: 0.85rem; min-width: 240px; }}

  /* Stats summary pills */
  .stats-summary {{ display: flex; gap: 12px; font-size: 0.85rem; color: var(--text-secondary); }}
  .stat-pill {{ background: rgba(0,0,0,0.3); padding: 4px 10px; border-radius: 12px; border: 1px solid var(--border-color); }}
  .stat-pill strong {{ color: #fff; }}

  /* Cards Grid */
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 20px; }}
  .card {{ background-color: var(--bg-card); border-radius: 10px; border: 1px solid var(--border-color); overflow: hidden; display: flex; flex-direction: column; transition: transform 0.2s, border-color 0.2s; position: relative; }}
  .card:hover {{ transform: translateY(-3px); border-color: #475569; }}

  /* Image Thumbnail */
  .card-img-wrap {{ width: 100%; height: 210px; background-color: #0b0f19; display: flex; align-items: center; justify-content: center; overflow: hidden; cursor: pointer; position: relative; }}
  .card-img {{ width: 100%; height: 100%; object-fit: contain; transition: transform 0.2s; }}
  .card-img-wrap:hover .card-img {{ transform: scale(1.03); }}
  .zoom-hint {{ position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.7); color: #fff; font-size: 0.7rem; padding: 2px 6px; border-radius: 4px; pointer-events: none; }}

  /* Card Body */
  .card-body {{ padding: 14px 16px; flex-grow: 1; display: flex; flex-direction: column; gap: 8px; font-size: 0.82rem; }}
  .card-title-row {{ display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }}
  .card-filename {{ font-weight: 700; color: #fff; font-size: 0.9rem; word-break: break-all; font-family: monospace; }}
  .copy-btn {{ background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 0.8rem; padding: 2px 4px; border-radius: 4px; }}
  .copy-btn:hover {{ color: #fff; background-color: #334155; }}

  /* Badges */
  .badge-row {{ display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }}
  .badge {{ padding: 2px 8px; border-radius: 4px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; display: inline-flex; align-items: center; gap: 4px; }}
  .badge-verified {{ background-color: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid #059669; }}
  .badge-review {{ background-color: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid #d97706; }}
  .badge-rejected {{ background-color: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid #dc2626; }}
  .badge-open-lic {{ background-color: rgba(16, 185, 129, 0.15); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.3); }}
  .badge-unver-lic {{ background-color: rgba(239, 68, 68, 0.15); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.3); }}

  /* Meta details */
  .meta-table {{ width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 0.78rem; }}
  .meta-table td {{ padding: 3px 0; }}
  .meta-label {{ color: var(--text-muted); width: 85px; }}
  .meta-val {{ color: #cbd5e1; font-weight: 500; }}
  .notes-box {{ background-color: #0f172a; border-radius: 6px; padding: 6px 10px; font-size: 0.75rem; color: #94a3b8; border: 1px solid #334155; margin-top: 4px; font-style: italic; max-height: 52px; overflow-y: auto; }}

  /* Modal Preview */
  .modal {{ display: none; position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.88); backdrop-filter: blur(4px); align-items: center; justify-content: center; padding: 20px; }}
  .modal.active {{ display: flex; }}
  .modal-content {{ max-width: 90vw; max-height: 90vh; background-color: var(--bg-secondary); border-radius: 12px; border: 1px solid var(--border-color); overflow: hidden; display: flex; flex-direction: column; }}
  .modal-header {{ padding: 12px 20px; display: flex; justify-content: space-between; align-items: center; background-color: #0f172a; border-bottom: 1px solid var(--border-color); }}
  .modal-header h3 {{ font-size: 1rem; color: #fff; font-family: monospace; }}
  .modal-close {{ background: none; border: none; color: #94a3b8; font-size: 1.5rem; cursor: pointer; padding: 0 8px; }}
  .modal-close:hover {{ color: #fff; }}
  .modal-img-wrap {{ max-width: 85vw; max-height: 75vh; overflow: auto; display: flex; justify-content: center; align-items: center; padding: 16px; background-color: #020617; }}
  .modal-img {{ max-width: 100%; max-height: 70vh; object-fit: contain; }}
  .modal-footer {{ padding: 10px 20px; background-color: #0f172a; border-top: 1px solid var(--border-color); font-size: 0.8rem; color: var(--text-secondary); display: flex; justify-content: space-between; }}

  @media (max-width: 768px) {{
    .guidance-grid {{ grid-template-columns: 1fr; }}
    .controls-bar {{ flex-direction: column; align-items: flex-start; }}
    .search-input {{ width: 100%; }}
  }}
</style>
</head>
<body>
<div class="container">
"""


def get_html_tail() -> str:
    return """
</div>

<!-- Modal Dialog -->
<div id="imageModal" class="modal" onclick="closeModal(event)">
  <div class="modal-content" onclick="event.stopPropagation()">
    <div class="modal-header">
      <h3 id="modalFilename">image_preview</h3>
      <button class="modal-close" onclick="closeModal()">&times;</button>
    </div>
    <div class="modal-img-wrap">
      <img id="modalImg" class="modal-img" src="" alt="preview">
    </div>
    <div class="modal-footer">
      <span id="modalMeta">Dimensions &middot; Licence</span>
      <span id="modalStatus">STATUS</span>
    </div>
  </div>
</div>

<script>
  function openModal(src, filename, meta, status) {
    document.getElementById('modalImg').src = src;
    document.getElementById('modalFilename').innerText = filename;
    document.getElementById('modalMeta').innerText = meta;
    document.getElementById('modalStatus').innerText = status;
    document.getElementById('imageModal').classList.add('active');
  }

  function closeModal() {
    document.getElementById('imageModal').classList.remove('active');
  }

  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeModal();
  });

  function copyText(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      const orig = btn.innerText;
      btn.innerText = 'Copied!';
      setTimeout(() => btn.innerText = orig, 1500);
    });
  }

  function filterCards(status, btn) {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    const cards = document.querySelectorAll('.card');
    cards.forEach(card => {
      const cardStatus = card.getAttribute('data-status');
      if (status === 'all' || cardStatus === status) {
        card.style.display = 'flex';
      } else {
        card.style.display = 'none';
      }
    });
  }

  function searchCards(query) {
    const q = query.toLowerCase();
    const cards = document.querySelectorAll('.card');
    cards.forEach(card => {
      const text = card.innerText.toLowerCase();
      if (text.includes(q)) {
        card.style.display = 'flex';
      } else {
        card.style.display = 'none';
      }
    });
  }
</script>
</body>
</html>
"""


def render_category_contact_sheet(category: str, records: List[Dict[str, Any]]) -> Path:
    """Generates an HTML visual contact sheet for a specific category."""
    SHEETS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    cat_records = [r for r in records if r["category"] == category]
    guide = CATEGORY_GUIDELINES.get(category, {
        "title": DISPLAY_NAMES.get(category, category),
        "description": "Agricultural crop residue.",
        "positive": ["Authentic biomass"],
        "negative_reject": ["Off-topic subjects"]
    })

    verified_cnt = sum(1 for r in cat_records if r["verification_status"] == "VERIFIED")
    review_cnt = sum(1 for r in cat_records if r["verification_status"] == "NEEDS_REVIEW")
    rejected_cnt = sum(1 for r in cat_records if r["verification_status"] == "REJECTED")
    open_lic_cnt = sum(1 for r in cat_records if r["license_status"] == "VERIFIED_OPEN_LICENSE")
    total_cnt = len(cat_records)

    html_parts = []
    html_parts.append(get_html_head(f"{guide['title']} — Contact Sheet"))

    # Top Header
    html_parts.append(f"""
    <header>
      <div class="header-left">
        <h1>🌾 {guide['title']} <span style="font-size:0.9rem; color:#94a3b8; font-weight:normal;">({category})</span></h1>
        <p>Visual contact sheet for candidate verification and category validation.</p>
      </div>
      <div class="nav-links">
        <a href="index.html" class="btn btn-secondary">← Master Gallery</a>
        <a href="http://localhost:8050" target="_blank" class="btn btn-primary">Launch Review Tool ↗</a>
      </div>
    </header>

    <!-- Visual Identification Guidance (Task 3) -->
    <div class="guidance-box">
      <div class="guidance-header">
        <div class="guidance-title">📋 Category Identification & Rejection Rules</div>
        <span style="font-size:0.8rem; color:#cbd5e1;">Target: {guide['description']}</span>
      </div>
      <div class="guidance-grid">
        <div class="guide-col guide-pos">
          <h4>Acceptable Residue Indicators</h4>
          <ul>
            {''.join(f'<li>{p}</li>' for p in guide['positive'])}
          </ul>
        </div>
        <div class="guide-col guide-neg">
          <h4>Strictly Reject / Disqualify</h4>
          <ul>
            {''.join(f'<li>{n}</li>' for n in guide['negative_reject'])}
          </ul>
        </div>
      </div>
    </div>

    <!-- Controls & Filters -->
    <div class="controls-bar">
      <div class="filter-group">
        <span style="font-size:0.85rem; color:#94a3b8; margin-right:4px;">Filter:</span>
        <button class="filter-btn active" onclick="filterCards('all', this)">All ({total_cnt})</button>
        <button class="filter-btn" onclick="filterCards('NEEDS_REVIEW', this)">Needs Review ({review_cnt})</button>
        <button class="filter-btn" onclick="filterCards('VERIFIED', this)">Verified ({verified_cnt})</button>
        <button class="filter-btn" onclick="filterCards('REJECTED', this)">Rejected ({rejected_cnt})</button>
      </div>
      <div class="stats-summary">
        <div class="stat-pill">Verified Open Licence: <strong>{open_lic_cnt}/{total_cnt}</strong></div>
      </div>
      <input type="text" class="search-input" placeholder="Search filenames, author, notes..." oninput="searchCards(this.value)">
    </div>

    <!-- Cards Grid -->
    <div class="grid">
    """)

    eval_results = evaluate_entire_dataset(force=False).get("results", {})
    for r in sorted(cat_records, key=lambda x: x["filename"]):
        fn = r["filename"]
        st = r["verification_status"]
        lic_st = r["license_status"]
        dim = f"{r.get('image_width', 0)}x{r.get('image_height', 0)}"
        blur = r.get("blur_score", "0.0")
        src_plat = html.escape(r.get("source_platform", "Web"))
        src_url = r.get("source_url", "")
        lic_name = html.escape(r.get("license_name", "Open"))
        lic_url = r.get("license_url", "")
        author = html.escape(resolve_record_author(r))
        notes = html.escape(r.get("notes", ""))
        auto_info = eval_results.get(fn, {})
        reasons_str = html.escape("; ".join(auto_info.get("reasons", [])[:2])) or notes

        # Status badge
        if st == "VERIFIED":
            status_badge = '<span class="badge badge-verified">✓ VERIFIED</span>'
        elif st == "REJECTED":
            status_badge = '<span class="badge badge-rejected">✕ REJECTED</span>'
        else:
            status_badge = '<span class="badge badge-review">⚠️ NEEDS REVIEW</span>'

        # Licence badge
        if lic_st == "VERIFIED_OPEN_LICENSE":
            lic_badge = f'<span class="badge badge-open-lic">🛡️ {lic_name}</span>'
        else:
            lic_badge = '<span class="badge badge-unver-lic">⚠️ UNVERIFIED LIC</span>'

        # Diversity string
        is_div_ver = r.get("diversity_verified", "NO") == "YES"
        div_str = f"{r.get('distance_view', 'unspecified')} / {r.get('setting', 'unspecified')}"
        if is_div_ver:
            div_val = f'<span style="color:#4ade80; font-weight:bold;">{div_str} (Confirmed)</span>'
        else:
            div_val = f'<span style="color:#94a3b8;">{div_str} (Unconfirmed)</span>'

        src_link_html = (
            f'<a href="{html.escape(src_url)}" target="_blank" style="color:#60a5fa; text-decoration:underline;">{src_plat} ↗</a>'
            if src_url.startswith("http")
            else src_plat
        )
        lic_link_html = (
            f'<a href="{html.escape(lic_url)}" target="_blank" style="color:#6ee7b7; text-decoration:underline;">{lic_name} ↗</a>'
            if lic_url.startswith("http")
            else lic_name
        )

        # Image source path relative to reports/contact_sheets/
        rel_img_src = f"../../dataset/{r['rel_path'].replace(os.sep, '/')}"

        meta_tooltip = f"{dim} &middot; Blur: {blur} &middot; {lic_name}"

        html_parts.append(f"""
        <div class="card" data-status="{st}">
          <div class="card-img-wrap" onclick="openModal('{rel_img_src}', '{fn}', '{meta_tooltip}', '{st}')">
            <img class="card-img" src="{rel_img_src}" alt="{fn}" loading="lazy" onerror="this.src='https://via.placeholder.com/300x200?text=Corrupt+or+Deleted'">
            <span class="zoom-hint">🔍 Click to zoom</span>
          </div>
          <div class="card-body">
            <div class="card-title-row">
              <span class="card-filename">{fn}</span>
              <button class="copy-btn" onclick="copyText('{fn}', this)" title="Copy filename">📋</button>
            </div>
            <div class="badge-row">
              {status_badge}
              {lic_badge}
            </div>
            <table class="meta-table">
              <tr><td class="meta-label">Dimensions:</td><td class="meta-val">{dim} (Blur: {blur})</td></tr>
              <tr><td class="meta-label">Source:</td><td class="meta-val">{src_link_html}</td></tr>
              <tr><td class="meta-label">Author:</td><td class="meta-val">{author[:36]}</td></tr>
              <tr><td class="meta-label">Licence:</td><td class="meta-val">{lic_link_html}</td></tr>
              <tr><td class="meta-label">Diversity:</td><td class="meta-val">{div_val}</td></tr>
            </table>
            <div class="notes-box" title="{reasons_str}">{reasons_str}</div>
          </div>
        </div>
        """)

    html_parts.append("</div>")
    html_parts.append(get_html_tail())

    out_file = SHEETS_OUTPUT_DIR / f"contact_sheet_{category}.html"
    with open(out_file, "w", encoding="utf-8") as f:
        f.write("".join(html_parts))

    return out_file


def render_high_confidence_shortlist_sheet(records: Optional[List[Dict[str, Any]]] = None) -> Path:
    """
    Generates a focused contact sheet (reports/contact_sheets/high_confidence_shortlist.html)
    containing ONLY eligible HIGH-confidence NEEDS_REVIEW candidates with verified open licences
    and valid physical images. Approval remains an explicit human action.
    """
    SHEETS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    if records is None:
        records = load_metadata()

    shortlist = get_eligible_high_review_candidates(records=records)
    eligible_count = shortlist["eligible_count"]
    counts_by_cat = shortlist["counts_by_category"]

    html_parts = [get_html_head("Eligible HIGH-Confidence Human Review Shortlist")]
    html_parts.append(f"""
    <header>
      <div class="header-left">
        <h1>⚡ Eligible HIGH-Confidence Shortlist ({eligible_count} Pending Review)</h1>
        <p>Filtered strictly to <code>NEEDS_REVIEW</code> + <code>HIGH</code> confidence + <code>VERIFIED_OPEN_LICENSE</code> + valid image file.
        ({shortlist['total_high_all']} total <code>HIGH</code> evaluated: {eligible_count} pending review, {shortlist['already_verified_high']} already <code>VERIFIED</code>, {shortlist['already_rejected_high']} already <code>REJECTED</code> preserved.)</p>
      </div>
      <div class="nav-links">
        <a href="index.html" class="btn btn-secondary">← Master Gallery</a>
        <a href="http://localhost:8050" target="_blank" class="btn btn-primary">Open Interactive Review Studio ↗</a>
      </div>
    </header>

    <div class="guidance-box">
      <div class="guidance-header">
        <div class="guidance-title">🛡️ Explicit Human Approval Gate</div>
        <span style="font-size:0.82rem; color:#cbd5e1;">No images are auto-approved. Inspect visually and approve/reject via Review Studio or CLI.</span>
      </div>
      <div style="font-size:0.84rem; color:#e2e8f0;">
        Every card below displays <strong>Category</strong>, <strong>Image</strong>, <strong>Source Link</strong>, <strong>Author</strong>, <strong>Licence</strong>, and <strong>Automated Screening Reasons</strong>.
      </div>
    </div>

    <div class="controls-bar">
      <div class="filter-group" style="flex-wrap:wrap;">
        <span style="font-size:0.85rem; color:#94a3b8; margin-right:4px;">Category:</span>
        <button class="filter-btn active" onclick="filterCards('all', this)">All ({eligible_count})</button>
        {''.join(f'<button class="filter-btn" onclick="filterCards(\'{cat}\', this)">{cat} ({counts_by_cat.get(cat, 0)})</button>' for cat in CATEGORIES if counts_by_cat.get(cat, 0) > 0)}
      </div>
      <input type="text" class="search-input" placeholder="Search filename, category, author, licence, reasons..." oninput="searchCards(this.value)">
    </div>

    <div class="grid">
    """)

    for item in shortlist["candidates"]:
        fn = item["filename"]
        cat = item["category"]
        dim = f"{item.get('image_width', 0)}x{item.get('image_height', 0)}"
        blur = item.get("blur_score", "0.0")
        src_plat = html.escape(item.get("source_platform", "Web"))
        src_url = item.get("source_url", "")
        author = html.escape(item.get("resolved_author") or "Contributor")
        lic_name = html.escape(item.get("license_name", "Open"))
        lic_url = item.get("license_url", "")
        affinity_pct = int(round(float(item.get("affinity_score", 0.0)) * 100))
        reasons_list = item.get("automated_reasons", [])
        reasons_text = html.escape(" | ".join(reasons_list)) if reasons_list else "Passed automated verification"
        rel_img_src = f"../../dataset/{item['rel_path']}"

        src_link_html = (
            f'<a href="{html.escape(src_url)}" target="_blank" style="color:#60a5fa; text-decoration:underline;">{src_plat} ↗</a>'
            if src_url.startswith("http")
            else html.escape(src_url or src_plat)
        )
        lic_link_html = (
            f'<a href="{html.escape(lic_url)}" target="_blank" style="color:#6ee7b7; text-decoration:underline;">{lic_name} ↗</a>'
            if lic_url.startswith("http")
            else lic_name
        )
        meta_tooltip = f"{cat} &middot; {dim} &middot; Blur: {blur} &middot; {lic_name}"

        html_parts.append(f"""
        <div class="card" data-status="{cat}">
          <div class="card-img-wrap" onclick="openModal('{rel_img_src}', '{fn}', '{meta_tooltip}', 'NEEDS_REVIEW (HIGH)')">
            <img class="card-img" src="{rel_img_src}" alt="{fn}" loading="lazy">
            <span class="zoom-hint">🔍 Click to zoom</span>
          </div>
          <div class="card-body">
            <div class="card-title-row">
              <span class="card-filename">{fn}</span>
              <button class="copy-btn" onclick="copyText('{fn}', this)" title="Copy filename">📋</button>
            </div>
            <div class="badge-row">
              <span class="badge" style="background:rgba(59,130,246,0.2); color:#93c5fd; border:1px solid #3b82f6;">{cat}</span>
              <span class="badge badge-review">⚠️ NEEDS REVIEW</span>
              <span class="badge badge-open-lic">🛡️ HIGH ({affinity_pct}%)</span>
            </div>
            <table class="meta-table">
              <tr><td class="meta-label">Category:</td><td class="meta-val"><code>{cat}</code></td></tr>
              <tr><td class="meta-label">Dimensions:</td><td class="meta-val">{dim} (Blur: {blur})</td></tr>
              <tr><td class="meta-label">Source Link:</td><td class="meta-val">{src_link_html}</td></tr>
              <tr><td class="meta-label">Author:</td><td class="meta-val">{author[:42]}</td></tr>
              <tr><td class="meta-label">Licence:</td><td class="meta-val">{lic_link_html} (<code>VERIFIED_OPEN_LICENSE</code>)</td></tr>
            </table>
            <div class="notes-box" style="max-height:78px;" title="{reasons_text}"><strong>Screening Reasons:</strong> {reasons_text}</div>
          </div>
        </div>
        """)

    html_parts.append("</div>")
    html_parts.append(get_html_tail())

    out_file = SHEETS_OUTPUT_DIR / "high_confidence_shortlist.html"
    with open(out_file, "w", encoding="utf-8") as f:
        f.write("".join(html_parts))
    return out_file


def render_master_index(records: List[Dict[str, Any]]) -> Path:
    """Generates the master index page linking to all category contact sheets."""
    SHEETS_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    total_imgs = len(records)
    total_verified = sum(1 for r in records if r["verification_status"] == "VERIFIED")
    total_review = sum(1 for r in records if r["verification_status"] == "NEEDS_REVIEW")
    total_rejected = sum(1 for r in records if r["verification_status"] == "REJECTED")
    total_open_lic = sum(1 for r in records if r["license_status"] == "VERIFIED_OPEN_LICENSE")

    html_parts = []
    html_parts.append(get_html_head("AgriCycle Dataset Contact Sheets — Master Gallery"))

    shortlist = get_eligible_high_review_candidates(records=records)
    eligible_high_cnt = shortlist["eligible_count"]
    denom = max(1, total_imgs)

    html_parts.append(f"""
    <header>
      <div class="header-left">
        <h1>🌾 AgriCycle Dataset Contact Sheets Master Gallery</h1>
        <p>10 Category Visual Catalogs &middot; Total Registered: {total_imgs} Images &middot; Verified: {total_verified} &middot; Awaiting Review: {total_review}</p>
      </div>
      <div class="nav-links">
        <a href="high_confidence_shortlist.html" class="btn btn-secondary" style="border-color:#22c55e; color:#86efac;">⚡ HIGH Shortlist Only ({eligible_high_cnt}) ↗</a>
        <a href="http://localhost:8050" target="_blank" class="btn btn-primary">Launch Interactive Review Tool ↗</a>
      </div>
    </header>

    <!-- Global Progress Bar -->
    <div style="background-color:#1e293b; padding:18px 24px; border-radius:10px; margin-bottom:24px; border:1px solid #334155;">
      <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:0.9rem;">
        <span style="font-weight:600; color:#fff;">Overall Dataset Review Progress</span>
        <span style="color:#94a3b8;">{total_verified} of {total_imgs} Approved ({round((total_verified/denom)*100, 1)}%)</span>
      </div>
      <div style="height:10px; background-color:#0f172a; border-radius:5px; overflow:hidden; display:flex;">
        <div style="width:{(total_verified/denom)*100}%; background-color:#10b981;" title="Verified: {total_verified}"></div>
        <div style="width:{(total_review/denom)*100}%; background-color:#f59e0b;" title="Needs Review: {total_review}"></div>
        <div style="width:{(total_rejected/denom)*100}%; background-color:#ef4444;" title="Rejected: {total_rejected}"></div>
      </div>
      <div style="display:flex; gap:16px; margin-top:10px; font-size:0.8rem; color:#94a3b8;">
        <span><strong style="color:#34d399;">■ {total_verified}</strong> Verified</span>
        <span><strong style="color:#fbbf24;">■ {total_review}</strong> Needs Review</span>
        <span><strong style="color:#f87171;">■ {total_rejected}</strong> Rejected</span>
        <span><strong style="color:#6ee7b7;">🛡️ {total_open_lic}</strong> Verified Open Licences</span>
      </div>
    </div>

    <!-- Category Catalog Cards Grid -->
    <div class="grid" style="grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));">
    """)

    for cat in CATEGORIES:
        cat_records = [r for r in records if r["category"] == cat]
        guide = CATEGORY_GUIDELINES.get(cat, {"title": DISPLAY_NAMES.get(cat, cat), "description": ""})
        v_cnt = sum(1 for r in cat_records if r["verification_status"] == "VERIFIED")
        r_cnt = sum(1 for r in cat_records if r["verification_status"] == "NEEDS_REVIEW")
        rej_cnt = sum(1 for r in cat_records if r["verification_status"] == "REJECTED")
        c_tot = len(cat_records)

        # Get first image for preview thumbnail
        preview_thumb = "https://via.placeholder.com/320x180?text=No+Image"
        if cat_records:
            first_valid = [r for r in cat_records if r["verification_status"] != "REJECTED"]
            if first_valid:
                preview_thumb = f"../../dataset/{first_valid[0]['rel_path'].replace(os.sep, '/')}"

        html_parts.append(f"""
        <div class="card" style="border:1px solid #334155;">
          <a href="contact_sheet_{cat}.html" style="text-decoration:none;">
            <div class="card-img-wrap" style="height:170px;">
              <img class="card-img" src="{preview_thumb}" alt="{cat}" loading="lazy">
            </div>
          </a>
          <div class="card-body">
            <h3 style="font-size:1.05rem; color:#fff; margin-bottom:4px;">{guide['title']}</h3>
            <p style="font-size:0.78rem; color:#94a3b8; margin-bottom:8px;">{guide['description']}</p>
            <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin:6px 0; border-top:1px solid #334155; padding-top:8px;">
              <span style="color:#94a3b8;">Total Candidates: <strong style="color:#fff;">{c_tot}</strong></span>
              <span style="color:#34d399;">Verified: <strong>{v_cnt}</strong></span>
              <span style="color:#fbbf24;">Review: <strong>{r_cnt}</strong></span>
            </div>
            <a href="contact_sheet_{cat}.html" class="btn btn-secondary" style="width:100%; justify-content:center; margin-top:6px;">View Contact Sheet ({c_tot} images) →</a>
          </div>
        </div>
        """)

    html_parts.append("</div>")
    html_parts.append(get_html_tail())

    out_file = SHEETS_OUTPUT_DIR / "index.html"
    with open(out_file, "w", encoding="utf-8") as f:
        f.write("".join(html_parts))

    return out_file


def generate_all_contact_sheets() -> Dict[str, Any]:
    """Renders all 10 category sheets, the HIGH-confidence shortlist sheet, and the master gallery index."""
    records = load_metadata()
    print(f"\n📑 Generating contact sheets for {len(records)} images across 10 categories...")
    
    generated = {}
    for cat in CATEGORIES:
        out_p = render_category_contact_sheet(cat, records)
        generated[cat] = str(out_p)
        print(f"   ✓ Generated: {out_p.name}")

    shortlist_p = render_high_confidence_shortlist_sheet(records)
    generated["high_confidence_shortlist"] = str(shortlist_p)
    print(f"   ✓ Generated Eligible HIGH Shortlist Sheet: {shortlist_p.name}")

    index_p = render_master_index(records)
    generated["master_index"] = str(index_p)
    print(f"   ✓ Generated Master Gallery Index: {index_p.name}")
    print(f"🎉 Contact sheets available in: {SHEETS_OUTPUT_DIR}")
    return generated


if __name__ == "__main__":
    generate_all_contact_sheets()
