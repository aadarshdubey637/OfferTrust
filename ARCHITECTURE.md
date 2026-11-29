# Architecture

Modular monolith: FastAPI → services (all business rules) → SQLAlchemy models (PostgreSQL; SQLite for local/tests).
Endpoints only parse/authorize/serialize. `app/repositories/common.py` plus query code inside services form the data-access layer
(a deliberate simplification: no per-entity repository classes).

```
app/core        config, security (JWT, scrypt, HMAC), auth deps, permissions, storage, keystore (Ed25519), ratelimit, database
app/models      ORM tables (+ append-only guards)          app/schemas   Pydantic v2 request/response models
app/services    user, organization, offer, document, extraction, duplicate, verification, credential, consent, fraud, compensation, audit, notification
app/integrations  ai (provider abstraction), ocr (Tesseract), storage (malware scan), company_verification (DNS TXT challenge)
app/api/v1      routers      app/tasks   background document processing      migrations/   Alembic
```

## Key flows
* **Document pipeline:** upload → validate (ext+MIME+magic+parse, page/size/encryption/active-content) → malware hook → private random-key storage →
  SHA-256 → text layer → OCR fallback → rule extraction (+optional AI, evidence must be a literal quote) → validation → candidate confirmation
  (corrections stored apart from originals) → fingerprints/duplicates → verification engine. Runs via FastAPI `BackgroundTasks`; the worker is idempotent
  (only `STORED`/`FAILED` documents run, bounded attempts, time budget). Upgrade path: enqueue the same function on Celery/RQ + Redis.
* **Verification engine:** each signal is a separate `offer_verification_checks` row (organization identity, issuer confirmation, offer reference,
  candidate match, document integrity, duplicate, inconsistency, prompt-injection, lifecycle, AI advisory). `aggregate()` is a fixed rule table.
  VERIFIED = verified org + issuer confirmation/issuance + integrity + no unacknowledged warning. Admins cannot force VERIFIED. REJECTED/DISPUTED are sticky.
* **Two independent state machines:** lifecycle (OFFERED…EXPIRED) and verification (PENDING…UNCONFIRMED), explicit transition tables, every change evented + audited.
* **Credentials:** canonical-JSON payload signed with Ed25519 (key id in payload; keys outside DB; retired public keys + revoked key ids supported).
  Validity is evaluated live: signature, key, status/expiry/revocation, issuer standing, offer lifecycle, record/document integrity.
* **Consent:** grants are offer-, grantee-user- and purpose-bound, expirable, revocable, narrowable-only. `consent_service.authorize()` is the single
  choke-point; it row-locks grants and logs each access in the same transaction as the disclosure.
* **Fraud:** reports → admin case → human decision (VERIFIED_ISSUE needs cited evidence) → flag with review date → appeal by a *different* admin.
  Signals (repeat reports, reused contact hash, reused document) are leads only.

## Decisions & limits
Rate limiter is in-process (swap `core/ratelimit._store` for Redis for multi-instance). Notifications are in-app only. Storage is local disk behind an
interface (S3/Supabase = new `ObjectStorage` implementation). Compensation is not field-encrypted at rest (rely on DB/disk encryption).
