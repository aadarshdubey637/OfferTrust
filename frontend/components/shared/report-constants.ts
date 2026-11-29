export const CATEGORIES: [string, string][] = [
  ["FAKE_OFFER", "Fake offer"],
  ["COMPANY_IMPERSONATION", "Company impersonation"],
  ["RECRUITER_IMPERSONATION", "Recruiter impersonation"],
  ["MISLEADING_COMPENSATION", "Misleading compensation"],
  ["DUPLICATE_DOCUMENT", "Duplicate document"],
  ["SUSPICIOUS_PROCESS", "Suspicious recruitment process"],
  ["OTHER", "Other"],
];
export const STATUS_TONE = {
  SUBMITTED: "brand",
  TRIAGED: "brand",
  INVESTIGATING: "warn",
  NEEDS_EVIDENCE: "warn",
  RESOLVED: "ok",
  DISMISSED: "neutral",
} as const;
