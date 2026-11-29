# API specification

Interactive spec: `/docs` (OpenAPI at `/openapi.json`). Base `/api/v1`. Auth: `Authorization: Bearer <JWT>` from `POST /auth/login`.
Errors: `{"error": {"code", "message", "request_id", "details"}}`. Lists: `?limit=&offset=` → `{items,total,limit,offset}`; offers support `status`, `verification_status`, `q`, `sort`.
Non-owners receive 404 for resources they may not see.

| Group | Endpoints (role) |
|---|---|
| Auth | `POST /auth/register` (public; CANDIDATE/HR), `POST /auth/login` |
| Profile | `GET /me`, `GET|PATCH /me/profile` |
| Organizations | `POST /organizations` (HR), `GET /organizations`, `GET /organizations/{id}`, `POST|GET /organizations/{id}/verification` (member), `POST|GET /organizations/{id}/members` (org admin) |
| Offers | `POST|GET /offers`, `GET|PATCH /offers/{id}`, `POST /offers/{id}/documents` (multipart PDF), `GET /offers/{id}/documents|verification|timeline`, `POST /offers/{id}/confirm` (verified-org member), `amend`, `withdraw`, `accept`, `decline`, `joined`, `POST /offers/{id}/credentials` |
| Documents | `GET /documents/{id}/status|extraction|download`, `POST /documents/{id}/confirm-extraction` |
| Credentials | `GET /credentials/{cid}`, `GET /credentials/{cid}/status`, `POST /credentials/{cid}/revoke`, `POST /credentials/verify` (verified-org HR, minimal claims) |
| Public | `GET /public/credentials/{cid}`, `POST /public/credentials/verify`, `GET /public/credentials/{cid}/qr` (rate-limited) |
| Consent | `POST /consents`, `GET /consents`, `GET /consents/{id}`, `POST /consents/{id}/approve|reject|revoke`, `GET /consents/{id}/access-history` (candidate) |
| HR | `POST /hr/candidate-consent-requests` (all of a candidate's offers), `POST|GET /hr/consent-requests`, `GET /hr/authorized-claims`, `GET /verification-requests[/{id}]` |
| Fraud | `POST|GET /fraud-reports`, `GET /fraud-reports/{id}`, `POST /fraud-reports/{id}/evidence`, `POST /fraud-reports/{id}/triage` (admin) |
| Investigations | `POST|GET /investigations`, `GET /investigations/{id}`, `POST …/evidence|notes|decision`, `GET …/summary` (admin); `POST …/appeals` (affected party) |
| Appeals | `GET /appeals`, `POST /appeals/{id}/decision` (different admin) |
| Analytics | `GET /compensation/comparison` (candidate), `GET /compensation/benchmarks`, `GET /transparency/verified-offers`, `GET /directory/verified-offers` (browsable, k>=2, no candidate data), `GET /coordinator/dashboard` (coordinator/admin) |
| Admin | `GET /admin/dashboard|pending-verifications|pending-organizations|investigations|audit-logs|fraud-signals`, `POST /admin/organizations/{id}/verification-decision`, `POST /admin/offers/{id}/review`, `GET /admin/offers/{id}/duplicate-matches`, `GET /admin/flags`, `POST /admin/flags/{id}/renew`, `POST /admin/users/{id}/role|status` (super admin) |
| Ops | `GET /health`, `GET /ready` |

Verification claims for `POST /credentials/verify`: public-level `ISSUER, CREDENTIAL_VALIDITY, OFFER_STATUS, DOCUMENT_INTEGRITY, REVOCATION, COMPENSATION_DISCLOSURE_AUTHORIZED`;
consent-gated `ROLE, DATES, LIFECYCLE_STATUS, COMPENSATION, CANDIDATE_MATCH, COMPANY_DETAILS`. Denied claims return `CONSENT_REQUIRED`.
