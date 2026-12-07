# AgriCycle CNN — Eligible HIGH-Confidence Human Review Queue

> **Human-in-the-Loop Gate:** No images are auto-approved. Every candidate below requires explicit human confirmation (via Review Studio or `review_tool.py approve`), verified open licence, and a valid physical image before entering `train/`, `validation/`, or `test/`.

## 1. Eligibility & Triage Summary

- **Eligible `NEEDS_REVIEW` + `HIGH` Candidates:** **0** (verified open licence + valid decodable image)
- **Total `HIGH` Evaluations Across Entire Registry:** 642 (`0` awaiting `NEEDS_REVIEW`, `593` already `VERIFIED`, `49` already `REJECTED` — preserved untouched)
- **Ineligible `HIGH` + `NEEDS_REVIEW` Blocked:** 0
- **Visual Contact Sheet (Eligible HIGH Only):** `reports/contact_sheets/high_confidence_shortlist.html`

## 2. Candidate Count Per Category

| Category | Eligible `HIGH` (`NEEDS_REVIEW`) |
| :--- | ---: |
| `paddy_straw` | 0 |
| `rice_husk` | 0 |
| `sugarcane_bagasse` | 0 |
| `coconut_husk` | 0 |
| `wheat_straw` | 0 |
| `groundnut_shells` | 0 |
| `corn_stover` | 0 |
| `areca_leaf` | 0 |
| `cotton_stalk` | 0 |
| `non_agricultural_waste` | 0 |
| **Total Eligible** | **0** |

## 3. Eligible Candidates Requiring Explicit Human Review

### `paddy_straw` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `rice_husk` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `sugarcane_bagasse` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `coconut_husk` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `wheat_straw` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `groundnut_shells` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `corn_stover` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `areca_leaf` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `cotton_stalk` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

### `non_agricultural_waste` (0 candidates)

_No eligible HIGH-confidence `NEEDS_REVIEW` candidates in this category._

## 4. Explicit Human Review Commands

```powershell
# Launch Review Studio (UI filter: Shortlisted High + Needs Review, or open HIGH Shortlist Sheet)
python agricycle-cnn/src/review_server.py 8050

# Or inspect this shortlist in terminal
python agricycle-cnn/src/review_tool.py queue --shortlist

# Explicit single-image approval (enforces VERIFIED_OPEN_LICENSE + valid image)
python agricycle-cnn/src/review_tool.py approve <filename> --distance medium-distance --setting field --notes "Human-verified agricultural residue"

# Explicit single-image rejection
python agricycle-cnn/src/review_tool.py reject <filename> --reason "Human rejection reason"
```
