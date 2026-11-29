"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { describeError } from "@/lib/api/client";
import * as E from "@/lib/api/endpoints";

type Q = Record<string, string | number | boolean | null | undefined>;

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: E.Me.get, staleTime: 60_000, retry: false });
export const useProfile = () => useQuery({ queryKey: ["profile"], queryFn: E.Me.profile });

export const useOffers = (q?: Q) =>
  useQuery({ queryKey: ["offers", q], queryFn: () => E.Offers.list(q), placeholderData: keepPreviousData });
export const useOffer = (id: string) =>
  useQuery({ queryKey: ["offer", id], queryFn: () => E.Offers.get(id), enabled: !!id });
export const useVerification = (id: string) =>
  useQuery({ queryKey: ["verification", id], queryFn: () => E.Offers.verification(id), enabled: !!id });
export const useTimeline = (id: string) =>
  useQuery({ queryKey: ["timeline", id], queryFn: () => E.Offers.timeline(id), enabled: !!id });
export const useOfferDocuments = (id: string) =>
  useQuery({ queryKey: ["documents", id], queryFn: () => E.Offers.documents(id), enabled: !!id });

export const useCredentials = (q?: Q) =>
  useQuery({ queryKey: ["credentials", q], queryFn: () => E.Credentials.list(q) });
export const useConsents = (q?: Q) => useQuery({ queryKey: ["consents", q], queryFn: () => E.Consents.list(q) });
export const useHrRequests = (q?: Q) => useQuery({ queryKey: ["hr-requests", q], queryFn: () => E.Hr.requests(q) });
export const useAuthorizedClaims = () =>
  useQuery({ queryKey: ["authorized-claims"], queryFn: () => E.Hr.authorized({ limit: 50 }) });
export const useVerificationRequests = (q?: Q) =>
  useQuery({ queryKey: ["verification-requests", q], queryFn: () => E.Hr.verificationRequests(q) });

export const useMyOrganizations = () =>
  useQuery({ queryKey: ["orgs", "mine"], queryFn: () => E.Orgs.list({ mine: true, limit: 50 }) });
export const useOrganization = (id?: string) =>
  useQuery({ queryKey: ["org", id], queryFn: () => E.Orgs.get(id!), enabled: !!id });
export const useOrgVerification = (id?: string) =>
  useQuery({ queryKey: ["org-verification", id], queryFn: () => E.Orgs.verification(id!), enabled: !!id });
export const useMembers = (id?: string) =>
  useQuery({ queryKey: ["members", id], queryFn: () => E.Orgs.members(id!), enabled: !!id });

export const useNotifications = (q?: Q) =>
  useQuery({ queryKey: ["notifications", q], queryFn: () => E.Notifications.list(q), refetchInterval: 45_000 });
export const useFraudReports = (q?: Q) => useQuery({ queryKey: ["fraud-reports", q], queryFn: () => E.Fraud.list(q) });
export const useAppeals = (q?: Q) => useQuery({ queryKey: ["appeals", q], queryFn: () => E.Fraud.appeals(q) });

export const useAdminDashboard = () => useQuery({ queryKey: ["admin", "dashboard"], queryFn: E.Admin.dashboard });
export const useCases = (q?: Q) => useQuery({ queryKey: ["cases", q], queryFn: () => E.Admin.cases(q) });
export const useCase = (id: string) => useQuery({ queryKey: ["case", id], queryFn: () => E.Admin.caseDetail(id) });
export const useFlags = (q?: Q) => useQuery({ queryKey: ["flags", q], queryFn: () => E.Admin.flags(q) });
export const useSignals = (q?: Q) => useQuery({ queryKey: ["signals", q], queryFn: () => E.Admin.signals(q) });
export const useDirectory = (q?: Q) =>
  useQuery({ queryKey: ["directory", q], queryFn: () => E.Analytics.directory(q), placeholderData: keepPreviousData });
/** Monthly recruitment trends (aggregate only). Not retried: a 404 means the endpoint is unavailable. */
export const useTrends = (months = 6) =>
  useQuery({ queryKey: ["transparency", "trends", months], queryFn: () => E.Analytics.trends(months), retry: false });
export const useTransparency = (coordinator = false) =>
  useQuery({
    queryKey: ["transparency", coordinator],
    queryFn: coordinator ? E.Analytics.coordinator : E.Analytics.transparency,
  });

/** Mutation helper: toasts errors/success and invalidates the given query prefixes. */
export function useAction<V, R>(
  fn: (v: V) => Promise<R>,
  opts: { success?: string; invalidate?: QueryKey[]; onSuccess?: (r: R) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      if (opts.success) toast.success(opts.success);
      opts.invalidate?.forEach((k) => qc.invalidateQueries({ queryKey: k }));
      opts.onSuccess?.(r);
    },
    onError: (e) => toast.error(describeError(e)),
  });
}
