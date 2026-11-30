import { api } from "./client";
import type * as T from "./types";

type Q = Record<string, string | number | boolean | null | undefined>;

export const Auth = {
  register: (b: { email: string; password: string; full_name?: string; role: "CANDIDATE" | "HR" }) =>
    api.post<T.User>("/auth/register", b),
};
export const Me = {
  get: () => api.get<T.User>("/me"),
  profile: () => api.get<T.Profile>("/me/profile"),
  updateProfile: (b: Partial<T.Profile>) => api.patch<T.Profile>("/me/profile", b),
};
export const Offers = {
  list: (q?: Q) => api.get<T.Page<T.Offer>>("/offers", q),
  get: (id: string) => api.get<T.Offer>(`/offers/${id}`),
  create: (b: Record<string, unknown>) => api.post<T.Offer>("/offers", b),
  update: (id: string, b: Record<string, unknown>) => api.patch<T.Offer>(`/offers/${id}`, b),
  verification: (id: string) => api.get<T.VerificationInfo>(`/offers/${id}/verification`),
  timeline: (id: string) => api.get<T.TimelineItem[]>(`/offers/${id}/timeline`),
  documents: (id: string) => api.get<T.OfferDocument[]>(`/offers/${id}/documents`),
  upload: (id: string, file: File) => {
    const f = new FormData();
    f.append("file", file);
    return api.upload<T.OfferDocument>(`/offers/${id}/documents`, f);
  },
  confirm: (id: string, b: Record<string, unknown>) => api.post<T.Offer>(`/offers/${id}/confirm`, b),
  amend: (id: string, b: Record<string, unknown>) => api.post<T.Offer>(`/offers/${id}/amend`, b),
  action: (id: string, action: "withdraw" | "accept" | "decline" | "joined", reason?: string) =>
    api.post<T.Offer>(`/offers/${id}/${action}`, { reason }),
  issueCredential: (id: string) =>
    api.post<{
      credential_id: string;
      verification_level: string;
      issued_at: string;
      expires_at: string;
      verification_url: string;
    }>(`/offers/${id}/credentials`),
};
export const Documents = {
  status: (id: string) => api.get<T.OfferDocument>(`/documents/${id}/status`),
  extraction: (id: string) => api.get<T.Extraction>(`/documents/${id}/extraction`),
  confirm: (
    id: string,
    b: { decisions: { field_name: string; action: string; value?: string }[]; confirm_all_remaining: boolean },
  ) => api.post<T.Extraction>(`/documents/${id}/confirm-extraction`, b),
  downloadUrl: (id: string) => `/api/proxy/documents/${id}/download`,
};
export const Credentials = {
  list: (q?: Q) => api.get<T.Page<T.CredentialSummary>>("/credentials", q),
  get: (id: string) =>
    api.get<{ credential: Record<string, unknown>; signature: Record<string, string>; disclaimer: string }>(
      `/credentials/${id}`,
    ),
  status: (id: string) => api.get<T.CredentialStatus>(`/credentials/${id}/status`),
  revoke: (id: string, b: { reason_code: string; reason?: string }) =>
    api.post<T.CredentialStatus>(`/credentials/${id}/revoke`, b),
  verify: (b: {
    credential_id: string;
    requested_claims: string[];
    verification_context: string;
    organization_id?: string;
  }) => api.post<T.VerifyResponse>("/credentials/verify", b),
  publicGet: (id: string) => api.get<T.PublicCredential>(`/public/credentials/${encodeURIComponent(id)}`),
  qrUrl: (id: string) => `/api/proxy/public/credentials/${encodeURIComponent(id)}/qr`,
};
export const Consents = {
  list: (q?: Q) => api.get<T.Page<T.Consent>>("/consents", q),
  approve: (id: string, b?: { permissions?: string[]; expires_in_days?: number }) =>
    api.post<T.Consent>(`/consents/${id}/approve`, b ?? {}),
  reject: (id: string) => api.post<T.Consent>(`/consents/${id}/reject`),
  revoke: (id: string, reason?: string) => api.post<T.Consent>(`/consents/${id}/revoke`, { reason }),
  history: (id: string) => api.get<T.AccessLog[]>(`/consents/${id}/access-history`),
  grant: (b: Record<string, unknown>) => api.post<T.Consent>("/consents", b),
};
export const Hr = {
  request: (b: Record<string, unknown>) => api.post<T.Consent>("/hr/consent-requests", b),
  requestCandidate: (b: Record<string, unknown>) =>
    api.post<{ status: string; note: string }>("/hr/candidate-consent-requests", b),
  requests: (q?: Q) => api.get<T.Page<T.Consent>>("/hr/consent-requests", q),
  authorized: (q?: Q) => api.get<T.AuthorizedClaims[]>("/hr/authorized-claims", q),
  verificationRequests: (q?: Q) => api.get<T.Page<T.VerificationRequest>>("/verification-requests", q),
};
export const Orgs = {
  list: (q?: Q) => api.get<T.Page<T.Organization>>("/organizations", q),
  get: (id: string) => api.get<T.Organization>(`/organizations/${id}`),
  create: (b: Record<string, unknown>) => api.post<T.Organization>("/organizations", b),
  verification: (id: string) => api.get<T.OrgVerification>(`/organizations/${id}/verification`),
  submitVerification: (id: string, b: Record<string, unknown>) =>
    api.post<Record<string, unknown>>(`/organizations/${id}/verification`, b),
  members: (id: string) => api.get<T.Page<T.Member>>(`/organizations/${id}/members`),
  addMember: (id: string, b: Record<string, unknown>) => api.post<T.Member>(`/organizations/${id}/members`, b),
};
export const Notifications = {
  list: (q?: Q) => api.get<T.Page<T.Notification>>("/notifications", q),
  read: (id: string) => api.post<T.Notification>(`/notifications/${id}/read`),
};
export const Fraud = {
  list: (q?: Q) => api.get<T.Page<T.FraudReport>>("/fraud-reports", q),
  get: (id: string) => api.get<{ report: T.FraudReport; evidence: T.Evidence[] }>(`/fraud-reports/${id}`),
  create: (b: Record<string, unknown>) => api.post<T.FraudReport>("/fraud-reports", b),
  addEvidence: (id: string, b: Record<string, unknown>) => api.post<T.Evidence>(`/fraud-reports/${id}/evidence`, b),
  triage: (id: string, b: Record<string, unknown>) => api.post<T.FraudReport>(`/fraud-reports/${id}/triage`, b),
  appeals: (q?: Q) => api.get<T.Page<T.Appeal>>("/appeals", q),
  submitAppeal: (caseId: string, grounds: string) =>
    api.post<T.Appeal>(`/investigations/${caseId}/appeals`, { grounds }),
};
export const Admin = {
  dashboard: () => api.get<T.AdminDashboard>("/admin/dashboard"),
  pendingOffers: (q?: Q) => api.get<T.Page<T.Offer>>("/admin/pending-verifications", q),
  pendingOrgs: (q?: Q) => api.get<T.Page<T.Organization>>("/admin/pending-organizations", q),
  decideOrg: (id: string, b: Record<string, unknown>) =>
    api.post<T.Organization>(`/admin/organizations/${id}/verification-decision`, b),
  reviewOffer: (id: string, b: Record<string, unknown>) =>
    api.post<{ offer_id: string; verification_status: string }>(`/admin/offers/${id}/review`, b),
  cases: (q?: Q) => api.get<T.Page<T.Case>>("/investigations", q),
  openCase: (report_id: string) => api.post<T.Case>("/investigations", { report_id }),
  caseDetail: (id: string) => api.get<T.CaseDetail>(`/investigations/${id}`),
  caseEvidence: (id: string, b: Record<string, unknown>) => api.post<T.Evidence>(`/investigations/${id}/evidence`, b),
  caseNote: (id: string, note: string) => api.post<{ status: string }>(`/investigations/${id}/notes`, { note }),
  caseSummary: (id: string) =>
    api.get<{ summary: string; source: string; advisory_only: boolean; notice: string }>(
      `/investigations/${id}/summary`,
    ),
  decide: (id: string, b: Record<string, unknown>) => api.post<T.Decision>(`/investigations/${id}/decision`, b),
  decideAppeal: (id: string, b: Record<string, unknown>) => api.post<T.Appeal>(`/appeals/${id}/decision`, b),
  flags: (q?: Q) => api.get<T.Page<T.Flag>>("/admin/flags", q),
  renewFlag: (id: string, reason: string) => api.post<T.Flag>(`/admin/flags/${id}/renew`, { reason }),
  signals: (q?: Q) => api.get<T.Page<T.Signal>>("/admin/fraud-signals", q),
  reviewSignal: (id: string, status: string) => api.post<T.Signal>(`/admin/fraud-signals/${id}/review`, { status }),
  audit: (q?: Q) =>
    api.get<T.Page<T.AuditEntry> & { chain?: { valid: boolean; checked: number } }>("/admin/audit-logs", q),
};
export const Assistant = {
  chat: (b: {
    message: string;
    history: { role: "user" | "assistant"; content: string }[];
    conversation_id?: string;
    language: "auto" | "en" | "hi";
  }) => api.post<T.AssistantReply>("/assistant/chat", b),
};
export const Analytics = {
  transparency: () => api.get<T.Transparency>("/transparency/verified-offers"),
  coordinator: () => api.get<T.Transparency>("/coordinator/dashboard"),
  trends: (months = 6) => api.get<T.TransparencyTrends>("/transparency/trends", { months }),
  comparison: (q?: Q) => api.get<T.Comparison>("/compensation/comparison", q),
  directory: (q?: Q) => api.get<T.DirectoryPage>("/directory/verified-offers", q),
  benchmark: (q: Q) => api.get<T.Benchmark>("/compensation/benchmarks", q),
};
export const Ledger = {
  checkpoint: () => api.get<T.LedgerCheckpoint>("/public/ledger/checkpoint"),
  verify: (cp: T.LedgerCheckpoint) =>
    api.post<T.LedgerVerdict>("/public/ledger/verify", {
      sequence: cp.sequence,
      head_hash: cp.head_hash,
      anchored_at: cp.anchored_at,
      key_id: cp.key_id,
      signature: cp.signature,
    }),
};
export const Employers = {
  publicProfile: (domain: string) =>
    api.get<T.EmployerProfile>(`/public/employers/${encodeURIComponent(domain.toLowerCase())}`),
  /** Same-origin badge URL (via the BFF proxy) for previews inside the app. */
  badgePreviewUrl: (domain: string) =>
    `/api/proxy/public/employers/${encodeURIComponent(domain.toLowerCase())}/badge.svg`,
};
export const ScamCheck = {
  /** Screen a PDF without an account. The file is processed in memory on the server and not stored. */
  run: (file: File, senderEmail?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (senderEmail?.trim()) form.append("sender_email", senderEmail.trim());
    return api.upload<T.ScamCheckResult>("/public/scam-check", form);
  },
};
