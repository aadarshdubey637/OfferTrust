"use client";

import { useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { OrgPicker } from "@/components/shared/org-picker";
import { PERMISSION_LABEL, SUPPORTED_PERMISSIONS } from "@/components/shared/widgets";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { describeError } from "@/lib/api/client";
import { Consents } from "@/lib/api/endpoints";
import type { Organization } from "@/lib/api/types";
import { useAction, useOffers } from "@/lib/hooks/queries";

const DURATIONS = [
  ["1", "24 hours"],
  ["7", "7 days"],
  ["30", "30 days"],
] as const;

const DEFAULT_PERMISSIONS = ["VIEW_OFFER_EXISTENCE", "VIEW_COMPANY", "VIEW_ROLE", "VIEW_OFFER_STATUS"];

/**
 * Lets a candidate proactively grant a named recruiter access, instead of waiting for a request.
 * The grant is explicit (organization, recruiter, fields, duration, purpose) and reviewed before it is sent.
 */
export function GrantAccessButton() {
  const qc = useQueryClient();
  const offers = useOffers({ limit: 100 });
  const [open, setOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [org, setOrg] = useState<Organization | null>(null);
  const [email, setEmail] = useState("");
  const [offerId, setOfferId] = useState("");
  const [perms, setPerms] = useState<string[]>(DEFAULT_PERMISSIONS);
  const [days, setDays] = useState("7");
  const [purpose, setPurpose] = useState("");

  const valid = !!org && /^\S+@\S+\.\S+$/.test(email.trim()) && perms.length > 0 && purpose.trim().length >= 3;
  const reset = () => {
    setOpen(false);
    setReviewing(false);
    setOrg(null);
    setEmail("");
    setOfferId("");
    setPerms(DEFAULT_PERMISSIONS);
    setDays("7");
    setPurpose("");
  };
  const grant = useAction(
    () =>
      Consents.grant({
        organization_id: org!.id,
        grantee_email: email.trim().toLowerCase(),
        offer_id: offerId || undefined,
        permissions: perms,
        purpose: purpose.trim(),
        expires_in_days: Number(days),
      }),
    {
      success: "Access granted",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["consents"] });
        reset();
      },
    },
  );
  const toggle = (p: string) => setPerms((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]));
  const offerLabel = offers.data?.items.find((o) => o.id === offerId)?.job_title;

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" /> Grant access
      </Button>
      <Dialog
        open={open}
        onClose={reset}
        title={reviewing ? "Review and confirm" : "Grant a recruiter access"}
        description="You choose who sees what, and for how long. You can revoke it at any time."
      >
        {reviewing ? (
          <div className="space-y-4">
            <dl className="divide-y divide-line rounded-xl border border-line text-sm">
              {[
                ["Organization", org?.display_name],
                ["Recruiter", email.trim()],
                ["Offers", offerLabel ?? "All my offers"],
                ["Fields", perms.map((p) => PERMISSION_LABEL[p] ?? p).join(", ")],
                ["Access lasts", DURATIONS.find(([d]) => d === days)?.[1]],
                ["Purpose", purpose.trim()],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                  <dt className="text-slate">{k}</dt>
                  <dd className="text-right font-medium text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            {grant.error && (
              <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">
                {describeError(grant.error)}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReviewing(false)}>
                Back
              </Button>
              <Button loading={grant.isPending} onClick={() => grant.mutate()}>
                Confirm grant
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Organization" required hint={org ? `Selected: ${org.display_name}` : undefined}>
              <OrgPicker
                value={org?.id ?? null}
                onChange={(_, o) => setOrg(o ?? null)}
                placeholder="Search the recruiter's company"
                emptyHint="No registered organization matches. Only members of a registered organization can receive access."
              />
            </Field>
            <Field label="Recruiter's work email" required hint="They must be a member of that organization.">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </Field>
            <Field label="Which offers">
              <Select value={offerId} onChange={(e) => setOfferId(e.target.value)}>
                <option value="">All my offers</option>
                {offers.data?.items.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.job_title} ({o.offertrust_id})
                  </option>
                ))}
              </Select>
            </Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-ink">What they can see</legend>
              <div className="space-y-1.5">
                {SUPPORTED_PERMISSIONS.map((p) => (
                  <label key={p} className="flex items-center gap-2 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={perms.includes(p)}
                      onChange={() => toggle(p)}
                      className="h-4 w-4 accent-brand"
                    />
                    {PERMISSION_LABEL[p]}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Access lasts">
              <Select value={days} onChange={(e) => setDays(e.target.value)}>
                {DURATIONS.map(([d, l]) => (
                  <option key={d} value={d}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Purpose" required>
              <Textarea
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                maxLength={300}
                placeholder="For example: background check for my application"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={reset}>
                Cancel
              </Button>
              <Button disabled={!valid} onClick={() => setReviewing(true)}>
                Review
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
