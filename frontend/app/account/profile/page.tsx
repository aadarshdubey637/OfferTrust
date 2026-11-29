"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ErrorState, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { Skeleton } from "@/components/ui/misc";
import { Me } from "@/lib/api/endpoints";
import { formatDate } from "@/lib/format";
import { useAction, useMe, useProfile } from "@/lib/hooks/queries";
import { ROLE_LABEL } from "@/lib/navigation";

export default function ProfilePage() {
  const qc = useQueryClient();
  const me = useMe();
  const profile = useProfile();
  const [f, setF] = useState({ full_name: "", phone: "", headline: "", location: "" });
  useEffect(() => {
    if (profile.data)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- populate the form once the profile loads
      setF({
        full_name: profile.data.full_name ?? "",
        phone: profile.data.phone ?? "",
        headline: profile.data.headline ?? "",
        location: profile.data.location ?? "",
      });
  }, [profile.data]);
  const save = useAction(
    () => Me.updateProfile(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v || null]))),
    { success: "Profile saved", onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }) },
  );
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <PageHeader title="Profile & settings" subtitle="Your name is used to match the candidate on offer documents." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader eyebrow="About you" title="Profile" />
          <CardBody>
            {profile.isLoading ? (
              <Skeleton className="h-48" />
            ) : profile.error ? (
              <ErrorState error={profile.error} onRetry={() => profile.refetch()} compact />
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  save.mutate(undefined);
                }}
              >
                <Field label="Full name" htmlFor="fn">
                  <Input id="fn" value={f.full_name} onChange={set("full_name")} maxLength={200} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Phone" htmlFor="ph">
                    <Input id="ph" value={f.phone} onChange={set("phone")} maxLength={40} />
                  </Field>
                  <Field label="Location" htmlFor="lo">
                    <Input id="lo" value={f.location} onChange={set("location")} maxLength={200} />
                  </Field>
                </div>
                <Field label="Headline" htmlFor="hl">
                  <Input id="hl" value={f.headline} onChange={set("headline")} maxLength={200} />
                </Field>
                <Button type="submit" loading={save.isPending}>
                  Save changes
                </Button>
              </form>
            )}
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader eyebrow="Sign-in" title="Account" />
            <CardBody className="space-y-3 text-sm">
              {me.data && (
                <>
                  <div>
                    <p className="text-xs text-slate">Email</p>
                    <p className="text-navy">{me.data.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate">Role</p>
                    <p className="text-navy">{ROLE_LABEL[me.data.role]}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate">Member since</p>
                    <p className="text-navy">{formatDate(me.data.created_at)}</p>
                  </div>
                </>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader eyebrow="Your data" title="Security & privacy" />
            <CardBody className="space-y-2 text-[13px] text-slate">
              <p>Your session token is kept in a secure, HTTP-only cookie and is never readable by page scripts.</p>
              <p>
                Password change, notification preferences and two-factor authentication aren&apos;t available yet
                because the backend doesn&apos;t support them.
              </p>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
