# Security

| Area | Control |
|---|---|
| AuthN | JWT HS256 (local) or Supabase (HS256 secret / JWKS). Signature, `iss`, `aud`, `exp`, `iat`, `sub` verified; `alg=none` rejected; roles are read **only** from the DB (token role claims ignored); disabled accounts blocked on every request; Supabase users JIT-provisioned as CANDIDATE. Passwords: scrypt. |
| AuthZ | Role dependencies + resource checks. Non-owners get **404** (no existence leak). Org membership + per-member permissions. Self-registration limited to CANDIDATE/HR; roles change only via SUPER_ADMIN (cannot self-change). |
| Privacy | Compensation in a separate table; visible only to the candidate, the issuing org (issued offers) or a verifier with live consent. Admins never see compensation or download PDFs. Public credential endpoint exposes 12 whitelisted fields. Duplicate results show status/count only; identities only via audited admin lookup. Reported contacts stored as HMAC hashes. Benchmarks are k-anonymous (k≥5). |
| Uploads | Size cap, page cap, ext+MIME+`%PDF-` magic, parse check, encrypted/active-content (JS, Launch, embedded files) rejected, ClamAV hook, random 192-bit storage keys, never served statically, `nosniff` + `no-store` downloads, per-user upload rate limit. |
| AI | Provider abstraction; off by default. Document text is untrusted: injection patterns skip AI and raise a review flag; strict system prompt; schema-validated output; evidence must be a literal quote; PII redacted before sending; AI has no DB/tools and can never change status, consent, roles, credentials or decisions. |
| Crypto | Ed25519 credential signatures, key ids, rotation via retired public keys, key-revocation list; SHA-256 document and record hashes (record hash excludes compensation). Not a legally certified signature. |
| Audit | Append-only, hash-chained `audit_logs` (`/admin/audit-logs?verify=true`). Metadata scrubbed of tokens/salary/contact. ORM listeners + PostgreSQL triggers block UPDATE/DELETE on audit, verification-event, lifecycle-event, access-log and revocation tables. |
| API | Request IDs, secure headers (CSP, HSTS in prod), CORS allowlist, uniform error shape, body-size guard, pagination caps, rate limits (login, register, upload, verify, public, consent request, fraud report). |
| Secrets | Env only; production refuses to start with default `SECRET_KEY` or missing `CREDENTIAL_SIGNING_KEY`; no service-role key is used by the app. |

**Known limitations:** a DB superuser can rewrite the audit chain (anchor the head hash externally for stronger guarantees); rate limiting is per-process;
no antivirus unless `CLAMAV_HOST` is set; no email-domain proof for individuals; no field-level encryption; no MFA; JWT revocation relies on short TTL + account disable;
Row-Level Security policies are not defined (access is enforced in the service layer). Credentials are informational, not legal certificates.
