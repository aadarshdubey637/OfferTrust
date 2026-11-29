# API integration map (all via /api/proxy → FastAPI /api/v1)

| Screen | Endpoints |
|---|---|
| Login / register | `POST /auth/login` (via `/api/auth/login`), `POST /auth/register`, `GET /me` |
| Candidate dashboard / offers | `GET /offers`, `GET /offers/{id}`, `GET /notifications`, `GET /consents` |
| Upload wizard | `POST /offers`, `POST /offers/{id}/documents`, `GET /documents/{id}/status` (polled), `GET /documents/{id}/extraction`, `POST /documents/{id}/confirm-extraction`, `GET /organizations?q=` |
| Offer detail | `GET /offers/{id}/verification|timeline|documents`, `POST /offers/{id}/accept|decline|joined|withdraw|amend|confirm|credentials`, `GET /documents/{id}/download` |
| Credentials / public check | `GET /credentials`, `POST /credentials/{id}/revoke`, `GET /public/credentials/{id}` (+`/qr`) |
| Consent center | `GET /consents`, `POST /consents/{id}/approve|reject|revoke`, `GET /consents/{id}/access-history` |
| Compare & benchmarks | `GET /compensation/comparison|benchmarks` |
| Reports & appeals | `POST|GET /fraud-reports`, `POST /fraud-reports/{id}/evidence`, `GET /appeals`, `POST /investigations/{id}/appeals` |
| HR workspace | `POST /credentials/verify`, `POST /hr/consent-requests`, `POST /hr/candidate-consent-requests`, `GET /hr/consent-requests|authorized-claims`, `GET /verification-requests` |
| Company | `GET|POST /organizations`, `POST|GET /organizations/{id}/verification`, `GET|POST /organizations/{id}/members`, `POST /offers` (issue) |
| Admin | `GET /admin/dashboard|pending-verifications|pending-organizations|audit-logs|flags|fraud-signals`, `POST /admin/offers/{id}/review`, `POST /admin/organizations/{id}/verification-decision`, `POST /investigations`, `GET|POST /investigations/{id}[/evidence|notes|decision]`, `GET …/summary`, `POST /appeals/{id}/decision`, `POST /admin/flags/{id}/renew` |
| Analytics | `GET /transparency/verified-offers`, `GET /coordinator/dashboard` |

Backend addition made for the frontend: `GET /credentials` (list credentials the caller may manage).
