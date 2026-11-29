"use client";

import { UserPlus, Users } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { Pill, Table, Td, Th } from "@/components/ui/misc";
import { Orgs } from "@/lib/api/endpoints";
import { formatDate, titleCase } from "@/lib/format";
import { useActiveOrg } from "@/lib/hooks/org";
import { useAction, useMembers } from "@/lib/hooks/queries";

export default function MembersPage() {
  const qc = useQueryClient();
  const { active } = useActiveOrg();
  const members = useMembers(active?.id);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("HR");
  const add = useAction(() => Orgs.addMember(active!.id, { email, role }), {
    success: "Member added",
    onSuccess: () => {
      setEmail("");
      qc.invalidateQueries({ queryKey: ["members"] });
    },
  });
  return (
    <>
      <PageHeader
        title="Members"
        subtitle="People who can act for your organization. Only existing HR accounts can be added; candidates never can."
      />
      {!active ? (
        <Card>
          <EmptyState title="No organization" message="Register your organization first." />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card>
            <CardHeader eyebrow="Team" title={`${active.display_name} members`} />
            {members.isLoading ? (
              <TableSkeleton rows={3} />
            ) : members.error ? (
              <ErrorState error={members.error} onRetry={() => members.refetch()} compact />
            ) : members.data!.items.length === 0 ? (
              <EmptyState icon={<Users className="h-6 w-6" />} title="No members" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Email</Th>
                    <Th>Role</Th>
                    <Th>Permissions</Th>
                    <Th>Added</Th>
                  </tr>
                </thead>
                <tbody>
                  {members.data!.items.map((m) => (
                    <tr key={m.user_id}>
                      <Td className="font-medium text-navy">{m.email}</Td>
                      <Td>
                        <Pill tone={m.role === "ADMIN" ? "brand" : "neutral"}>{titleCase(m.role)}</Pill>
                      </Td>
                      <Td className="text-[12.5px] text-slate">{m.permissions.map(titleCase).join(", ")}</Td>
                      <Td className="whitespace-nowrap text-slate">{formatDate(m.created_at)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
          <Card className="h-fit">
            <CardHeader eyebrow="Access" title="Add a member" description="They must already have an HR account." />
            <CardBody>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  add.mutate(undefined);
                }}
              >
                <Field label="Email" htmlFor="me" required>
                  <Input id="me" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label="Role">
                  <Select value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="HR">HR — issue, confirm, verify</option>
                    <option value="ADMIN">Admin — plus manage members & verification</option>
                  </Select>
                </Field>
                <Button type="submit" disabled={!email} loading={add.isPending}>
                  <UserPlus className="h-4 w-4" /> Add member
                </Button>
              </form>
            </CardBody>
          </Card>
        </div>
      )}
    </>
  );
}
