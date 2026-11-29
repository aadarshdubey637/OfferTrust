"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/shared/page";
import { PERMISSION_LABEL, SUPPORTED_PERMISSIONS } from "@/components/shared/widgets";
import { Button, LinkButtonClass } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Hr } from "@/lib/api/endpoints";
import { useAction } from "@/lib/hooks/queries";
import { useActiveOrg } from "@/lib/hooks/org";

export default function CandidateCheck() {
  const { active } = useActiveOrg();
  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState<string[]>(["VIEW_OFFER_EXISTENCE", "VIEW_COMPANY"]);
  const [purpose, setPurpose] = useState("Check for competing offers before extending ours");
  const [days, setDays] = useState("30");
  const [sent, setSent] = useState(false);
  const send = useAction(
    () =>
      Hr.requestCandidate({
        candidate_email: email.trim(),
        permissions: perms,
        purpose,
        expires_in_days: Number(days),
        organization_id: active?.id,
      }),
    { onSuccess: () => setSent(true) },
  );
  const toggle = (p: string) => setPerms((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]));
  return (
    <>
      <PageHeader
        title="Candidate check"
        subtitle="Ask a candidate whether they hold other offers — and, if they agree, see authorized details such as compensation."
      />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader
            eyebrow="Consent"
            title="Request consent across all offers"
            description="The candidate chooses what to share. You see nothing until they approve."
          />
          <CardBody>
            {sent ? (
              <div role="status" className="space-y-3">
                <p className="rounded-lg bg-ok-soft p-4 text-sm text-ok">
                  Request recorded. If this candidate is registered, they&apos;ll be notified and can approve, narrow or
                  decline it.
                </p>
                <div className="flex gap-2">
                  <Link href="/hr/consent" className={LinkButtonClass("primary", "sm")}>
                    Track in consent requests
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSent(false);
                      setEmail("");
                    }}
                  >
                    New request
                  </Button>
                </div>
              </div>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  send.mutate(undefined);
                }}
              >
                <Field label="Candidate email" htmlFor="ce" required>
                  <Input
                    id="ce"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="candidate@example.com"
                  />
                </Field>
                <fieldset>
                  <legend className="mb-2 text-[13px] font-medium">Information you are asking for</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {SUPPORTED_PERMISSIONS.map((p) => (
                      <label key={p} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-brand"
                          checked={perms.includes(p)}
                          onChange={() => toggle(p)}
                        />
                        {PERMISSION_LABEL[p]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label="Purpose (shown to the candidate)" required>
                  <Textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={500} />
                </Field>
                <Field label="Access duration">
                  <Select value={days} onChange={(e) => setDays(e.target.value)}>
                    <option value="7">7 days</option>
                    <option value="14">14 days</option>
                    <option value="30">30 days</option>
                    <option value="90">90 days</option>
                  </Select>
                </Field>
                <Button
                  type="submit"
                  size="lg"
                  disabled={!email || perms.length === 0 || purpose.length < 10}
                  loading={send.isPending}
                >
                  <Search className="h-4 w-4" /> Send consent request
                </Button>
              </form>
            )}
          </CardBody>
        </Card>
        <Card className="h-fit">
          <CardHeader eyebrow="Privacy" title="How it works" />
          <CardBody className="space-y-2.5 text-sm text-slate">
            <p>1. You ask for specific information and state your purpose.</p>
            <p>2. The candidate reviews the request and can approve only part of it.</p>
            <p>
              3. Approved information appears under <span className="font-medium text-ink">Consent requests</span>.
              Every view is logged.
            </p>
            <p>4. Access ends when it expires or the candidate revokes it.</p>
            <p className="rounded-lg bg-muted p-3 text-xs">
              For privacy, this form gives the same response whether or not the email belongs to a registered candidate.
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
