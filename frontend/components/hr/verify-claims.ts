export const PUBLIC_CLAIMS: [string, string][] = [
  ["ISSUER", "Issuer & standing"],
  ["CREDENTIAL_VALIDITY", "Credential validity"],
  ["OFFER_STATUS", "Offer status (active?)"],
  ["DOCUMENT_INTEGRITY", "Document integrity"],
  ["REVOCATION", "Revocation & expiry"],
  ["COMPENSATION_DISCLOSURE_AUTHORIZED", "Is compensation disclosure authorized?"],
];
export const GATED: [string, string, string][] = [
  ["ROLE", "Job title", "VIEW_ROLE"],
  ["DATES", "Offer dates", "VIEW_DATES"],
  ["LIFECYCLE_STATUS", "Lifecycle & verification status", "VIEW_OFFER_STATUS"],
  ["COMPENSATION", "Compensation breakdown", "VIEW_COMPENSATION"],
  ["CANDIDATE_MATCH", "Candidate match confirmed", "VIEW_OFFER_EXISTENCE"],
  ["COMPANY_DETAILS", "Company details", "VIEW_COMPANY"],
];
export const CONTEXTS = ["recruitment", "background_check", "onboarding", "admission", "compliance"];
