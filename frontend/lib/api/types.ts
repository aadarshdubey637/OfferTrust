// Types mirror the FastAPI OpenAPI schemas (backend/app/schemas). The backend is the source of truth.
export type Role =
  "CANDIDATE" | "HR" | "COMPANY_ADMIN" | "PLACEMENT_COORDINATOR" | "VERIFICATION_ADMIN" | "SUPER_ADMIN";

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface User {
  id: string;
  email: string;
  role: Role;
  status: string;
  created_at: string;
}
export interface Profile {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  headline: string | null;
  location: string | null;
}

export type VerificationStatus =
  | "PENDING"
  | "PROCESSING"
  | "NEEDS_REVIEW"
  | "ISSUER_CONFIRMATION_PENDING"
  | "EVIDENCE_REVIEW"
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "REJECTED"
  | "DISPUTED"
  | "UNCONFIRMED"
  | "EXPIRED";
export type LifecycleStatus = "OFFERED" | "ACCEPTED" | "DECLINED" | "WITHDRAWN" | "JOINED" | "AMENDED" | "EXPIRED";
export type OrgVerificationStatus = "UNVERIFIED" | "PENDING" | "VERIFIED" | "REJECTED" | "SUSPENDED" | "EXPIRED";

export interface Compensation {
  currency: string | null;
  annual_ctc: number | null;
  fixed_compensation: number | null;
  variable_compensation: number | null;
  bonus: number | null;
  benefits: string[] | null;
  stock_components?: Record<string, unknown> | null;
}

export interface Offer {
  id: string;
  offertrust_id: string;
  candidate_id: string;
  organization_id: string | null;
  organization_name: string | null;
  candidate_name: string | null;
  claimed_company_name: string | null;
  source: "CANDIDATE_SUBMITTED" | "ISSUER_ISSUED";
  job_title: string;
  department: string | null;
  location: string | null;
  employment_type: string | null;
  currency: string | null;
  offer_reference: string | null;
  issue_date: string | null;
  joining_date: string | null;
  expiry_date: string | null;
  current_offer_status: LifecycleStatus;
  verification_status: VerificationStatus;
  version: number;
  created_at: string;
  updated_at: string;
  viewer_relationship: "CANDIDATE" | "ISSUER_ORG" | "ADMIN";
  compensation: Compensation | null;
}

export interface Check {
  check_type: string;
  result: "PASS" | "FAIL" | "WARN" | "PENDING" | "UNKNOWN" | "INFO";
  source: string;
  explanation: string | null;
  details: Record<string, unknown> | null;
  checked_at: string;
}
export interface VerificationInfo {
  offer_id: string;
  offertrust_id: string;
  verification_status: VerificationStatus;
  lifecycle_status: LifecycleStatus;
  checks: Check[];
  credential_eligible: boolean;
  credential_ineligibility_reasons: string[];
  duplicate: {
    duplicate_status: string;
    requires_review: boolean;
    match_count: number;
    privacy_safe_message: string;
  } | null;
}
export interface TimelineItem {
  kind: "LIFECYCLE" | "VERIFICATION";
  event_type: string;
  previous_state: string | null;
  new_state: string | null;
  reason: string | null;
  actor_id: string | null;
  version: number | null;
  audit_id: number | null;
  created_at: string;
}

export interface OfferDocument {
  id: string;
  offer_id: string;
  display_name: string | null;
  document_hash: string;
  file_size: number;
  page_count: number;
  processing_status: "STORED" | "PROCESSING" | "AWAITING_CONFIRMATION" | "CONFIRMED" | "NEEDS_REVIEW" | "FAILED";
  processing_error: string | null;
  text_source: string | null;
  uploaded_at: string;
}
export interface ExtractedField {
  id: string;
  field_name: string;
  value: string | null;
  confidence: number;
  source: string;
  source_page: number | null;
  evidence_ref: string | null;
  evidence_text: string | null;
  validation_state: "VALID" | "INVALID" | "NEEDS_CONFIRMATION";
  candidate_value: string | null;
  confirmation_state: "PENDING" | "CONFIRMED" | "CORRECTED" | "REJECTED";
  confirmed_at: string | null;
}
export interface Extraction {
  document: OfferDocument;
  fields: ExtractedField[];
  needs_confirmation: boolean;
}

export interface CredentialSummary {
  credential_id: string;
  offer_id: string;
  offertrust_id: string;
  job_title: string;
  issuer_name: string;
  credential_status: "ACTIVE" | "REVOKED" | "EXPIRED" | "SUPERSEDED";
  valid: boolean;
  verification_level: string;
  issued_at: string;
  expires_at: string;
}
export interface PublicCredential {
  credential_id: string;
  valid: boolean;
  issuer_name: string;
  issuer_verification_state: string;
  offer_validity: string;
  integrity_state: string;
  credential_status: string;
  revocation_state: string;
  issued_at: string;
  expires_at: string;
  verification_level: string;
  disclaimer: string;
}
export interface CredentialStatus {
  credential_id: string;
  credential_status: string;
  valid: boolean;
  signature_valid: boolean;
  issuer_verification_state: string;
  offer_validity: string;
  integrity_state: string;
  expires_at: string;
  supersedes: boolean;
}

export type ConsentPermission =
  | "VIEW_OFFER_EXISTENCE"
  | "VIEW_COMPANY"
  | "VIEW_ROLE"
  | "VIEW_OFFER_STATUS"
  | "VIEW_COMPENSATION"
  | "VIEW_DATES"
  | "VIEW_DOCUMENT";
export interface Consent {
  id: string;
  scope: "OFFER" | "ALL_OFFERS";
  offer_id: string | null;
  grantee_org_id: string;
  grantee_user_id: string;
  permissions: ConsentPermission[];
  purpose: string;
  status: "REQUESTED" | "ACTIVE" | "REJECTED" | "REVOKED" | "EXPIRED";
  initiated_by: string;
  requested_at: string;
  decided_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
}
export interface AccessLog {
  id: string;
  accessor_user_id: string;
  permissions_used: string[];
  outcome: string;
  reason: string | null;
  created_at: string;
}
export interface AuthorizedClaims {
  offertrust_id: string;
  granted_permissions: string[];
  claims: Record<string, unknown>;
}
export interface VerifyResponse {
  request_id: string;
  credential_id: string;
  context: string;
  claims: Record<string, Record<string, unknown>>;
  denied_claims: Record<string, string>;
  evaluated_at: string;
}
export interface VerificationRequest {
  id: string;
  verifier_org_id: string | null;
  credential_ref: string;
  context: string | null;
  requested_claims: string[];
  granted_claims: string[];
  denied_claims: Record<string, string>;
  outcome: string;
  created_at: string;
}

export interface Organization {
  id: string;
  legal_name: string;
  display_name: string;
  official_domain: string | null;
  website: string | null;
  industry: string | null;
  organization_status: string;
  verification_status: OrgVerificationStatus;
  verification_expires_at: string | null;
  created_at: string;
}
export interface Member {
  user_id: string;
  email: string;
  role: "ADMIN" | "HR";
  permissions: string[];
  created_at: string;
}
export interface OrgVerificationRecord {
  id: string;
  method: string;
  verification_status: OrgVerificationStatus;
  evidence_references: string[];
  explanation: string | null;
  reviewer_id: string | null;
  created_at: string;
}
export interface OrgVerification {
  organization_id: string;
  verification_status: OrgVerificationStatus;
  history: OrgVerificationRecord[];
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  resource_type: string | null;
  resource_id: string | null;
  is_read: boolean;
  created_at: string;
}

export type FraudCategory =
  | "FAKE_OFFER"
  | "COMPANY_IMPERSONATION"
  | "RECRUITER_IMPERSONATION"
  | "MISLEADING_COMPENSATION"
  | "DUPLICATE_DOCUMENT"
  | "SUSPICIOUS_PROCESS"
  | "OTHER";
export interface FraudReport {
  id: string;
  category: FraudCategory;
  status: "SUBMITTED" | "TRIAGED" | "INVESTIGATING" | "NEEDS_EVIDENCE" | "RESOLVED" | "DISMISSED";
  description: string;
  reported_org_id: string | null;
  reported_offer_id: string | null;
  reported_entity_label: string | null;
  created_at: string;
  updated_at: string;
}
export interface Evidence {
  id: string;
  report_id: string;
  kind: string;
  description: string;
  content: string | null;
  content_hash: string | null;
  submitted_by: string;
  created_at: string;
}
export interface Case {
  id: string;
  case_number: string;
  report_id: string;
  status: "OPEN" | "DECIDED" | "APPEALED" | "CLOSED";
  assigned_to: string | null;
  created_at: string;
  closed_at: string | null;
}
export interface Decision {
  id: string;
  case_id: string;
  decided_by: string;
  decision: "VERIFIED_ISSUE" | "NO_ISSUE" | "INSUFFICIENT_EVIDENCE" | "REFERRED";
  reason: string;
  evidence_ids: string[];
  flag_applied: boolean;
  review_due_at: string | null;
  superseded: boolean;
  created_at: string;
}
export interface Appeal {
  id: string;
  case_id: string;
  decision_id: string;
  appellant_id: string;
  grounds: string;
  status: "SUBMITTED" | "UPHELD" | "OVERTURNED";
  reviewer_id: string | null;
  decision_reason: string | null;
  created_at: string;
  decided_at: string | null;
}
export interface CaseDetail {
  case: Case;
  report: FraudReport;
  evidence: Evidence[];
  timeline: { id: string; actor_id: string | null; event_type: string; note: string | null; created_at: string }[];
  decisions: Decision[];
  appeals: Appeal[];
}
export interface Flag {
  id: string;
  entity_type: string;
  entity_ref: string;
  case_id: string;
  decision_id: string;
  reason: string;
  active: boolean;
  review_due_at: string | null;
  created_at: string;
  deactivated_at: string | null;
}
export interface Signal {
  id: string;
  signal_type: string;
  subject_kind: string;
  subject_key: string;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  occurrences: number;
  independent_sources: number;
  explanation: string;
  status: string;
  updated_at: string;
}
export interface AuditEntry {
  id: number;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  outcome: string;
  request_id: string | null;
  created_at: string;
  entry_hash: string;
}
export interface AdminDashboard {
  offers_total: number;
  offers_needing_review: number;
  offers_awaiting_issuer: number;
  organizations_pending: number;
  reports_open: number;
  cases_open: number;
  appeals_pending: number;
  active_flags: number;
  flags_due_for_review: number;
  generated_at: string;
}
export interface TransparencyTrends {
  months: {
    month: string;
    offers_created: number;
    verified: number;
    issuer_issued: number;
    candidate_submitted: number;
  }[];
  by_role: { role: string; verified_offers: number }[];
  suppressed_groups_below: number;
  generated_at: string;
}
export interface Transparency {
  offers_by_verification_status: Record<string, number>;
  offers_by_lifecycle_status: Record<string, number>;
  verified_offers_by_company_and_role: { company: string; role: string; verified_offers: number }[];
  suppressed_groups_below: number;
}
export interface Comparison {
  offers: (Compensation & {
    offer_id: string;
    offertrust_id: string;
    job_title: string;
    currency: string | null;
    variable_share_of_ctc: number | null;
    verification_status: string;
    rank_in_currency?: number;
    delta_vs_highest?: number;
    pct_of_highest?: number;
  })[];
  currencies: string[];
  note: string;
}
export interface DirectoryEntry {
  organization_id: string;
  company: string;
  domain: string | null;
  role: string;
  locations: string[];
  employment_types: string[];
  verified_offers: number;
  latest_verified: string;
  compensation: { currency: string; p25: number; median: number; p75: number; sample_size: number } | null;
}
export interface DirectoryPage extends Page<DirectoryEntry> {
  privacy_note: string;
}
export interface AssistantReply {
  reply: string;
  cards: Record<string, unknown>[];
  conversation_id: string;
  mode: "ai" | "unavailable" | "refused" | "quick";
}
export interface Benchmark {
  job_title: string;
  currency: string;
  suppressed: boolean;
  sample_size: number | null;
  reason?: string;
  p25?: number;
  median?: number;
  p75?: number;
  basis?: string;
}

/** Signed checkpoint of the public audit hash chain (no personal data). */
export interface LedgerCheckpoint {
  sequence: number;
  head_hash: string;
  anchored_at: string;
  key_id: string;
  signature: string;
  algorithm?: string;
  public_key?: string;
}

export interface LedgerVerdict {
  status: "INTACT" | "TAMPERED" | "UNKNOWN_SEQUENCE" | "INVALID_SIGNATURE";
  sequence: number;
}

/** k-anonymous count bucket: exact small counts are never exposed. */
export type CountBucket = "0" | "fewer than 5" | "5-19" | "20-99" | "100+";

/** Public Trust Profile of a currently verified employer (no people, pay or fraud data). */
export interface EmployerProfile {
  display_name: string;
  legal_name: string;
  domain: string;
  verified_since: string;
  valid_until: string | null;
  offers_issued_bucket: CountBucket;
  verified_offers_bucket: CountBucket;
  profile_url: string;
  badge_url: string;
}

/** Result of the public scam check (guidance only, never proof). */
export interface ScamCheckResult {
  level: "HIGH_CONCERN" | "REVIEW" | "NO_RED_FLAGS_FOUND";
  flags: { code: string; severity: "HIGH" | "MEDIUM" | "LOW"; message: string }[];
  pages_checked: number;
  disclaimer: string;
}
