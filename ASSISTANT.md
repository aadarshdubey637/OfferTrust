# OfferBuddy tools and cards

All tools are READ-ONLY, run as the signed-in user, and are role-gated from the database role. Output is injection-screened and e-mail-redacted. The AI never decides anything.

| Tool | Roles | Card `type` |
|---|---|---|
| get_my_offers | candidate | offer_list |
| explain_verification | candidate, HR, company admin, admins | verification |
| compare_offers | candidate | comparison |
| get_offer_details | candidate, org, admins | offer_detail |
| explain_clauses | candidate | clauses |
| estimate_in_hand | candidate (INR only) | in_hand |
| get_pending_actions | candidate | pending_actions |
| prepare_fraud_report (draft only, never submits) | candidate | report_draft |
| get_verification_queue, get_offer_status | HR, company admin | none |
| summarize_case, find_similar_cases, fraud_stats | verification admin, super admin | none |

## Card contracts
* `clauses`: `{offertrust_id, clauses:[{topic, status: FOUND|NOT_FOUND, summary, source_excerpt}], note}`. Topics: probation, notice_period, bond, penalty, non_compete. Only text in the stored extracted fields is used.
* `in_hand`: `{currency, annual_ctc, annual_tax, annual_pf, annual_in_hand, monthly_in_hand, assumptions[], note}`. Deterministic calculator (`inhand_calculator.py`), new regime, approximate.
* `pending_actions`: `{items:[{label, href}]}`.
* `report_draft`: `{category, description, offer_reference, href, submitted:false}`.
* `offer_detail`: offer fields plus `annual_ctc`, `fixed`, `variable` only where the viewer may see them.

## Trends endpoint
`GET /api/v1/transparency/trends?months=6` (1 to 24, any signed-in user) returns `{months:[{month, offers_created, verified, issuer_issued, candidate_submitted}], by_role:[{role, verified_offers}], suppressed_groups_below, generated_at}`. Aggregates only; small role groups are hidden.

## Demo prompts (work without an AI key for the first six)
Check my offer status · Why this verification result? · Compare my offers · What needs my attention? · Estimate in hand pay · Explain the clauses · Draft a report for the offer that asked me for a fee.
