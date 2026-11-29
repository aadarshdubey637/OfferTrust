# Database design

PostgreSQL (UUID PKs; portable `Uuid`/`JSON`→JSONB; enums as VARCHAR+CHECK). Migrations: `backend/migrations` (Alembic; `alembic check` is clean).

* **Identity:** `users`, `profiles`
* **Organizations:** `organizations` (legal/display name, domain, verification status + expiry), `organization_members` (role + permission list), `organization_verification_records` (method, evidence, reviewer, explanation), `domain_challenges`
* **Offers:** `offers` (OfferTrust ID, lifecycle + verification status, version, record hash, review overrides), `offer_compensation` (restricted), `offer_versions` (snapshot per amendment)
* **Documents:** `offer_documents` (random storage id, SHA-256, processing status), `extracted_offer_fields` (original value, confidence, page, evidence, validation + candidate correction/confirmation), `offer_fingerprints` (exact SHA-256, normalized-text hash, SimHash64 full + numbers-masked, algorithm/version)
* **Verification:** `offer_verification_checks` (one row per signal per run), `offer_verification_events` (append-only), `offer_lifecycle_events` (append-only), `issuer_confirmations`
* **Credentials:** `offer_credentials`, `credential_signatures`, `credential_revocations` (append-only)
* **Consent:** `consent_grants`, `consent_access_logs` (append-only), `verification_requests`
* **Fraud:** `fraud_reports`, `fraud_evidence`, `investigation_cases`, `investigation_events`, `investigation_decisions`, `appeals`, `entity_flags`, `fraud_intelligence_signals`
* **Cross-cutting:** `notifications`, `audit_logs` (hash-chained, append-only)

Indexes cover OfferTrust ID, organization/candidate IDs, statuses, document/fingerprint hashes, credential ID, verification-request refs and timestamps.
