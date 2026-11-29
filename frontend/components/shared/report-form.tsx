"use client";

import { CATEGORIES } from "@/components/shared/report-constants";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Fraud } from "@/lib/api/endpoints";
import { useAction } from "@/lib/hooks/queries";

const schema = z.object({
  category: z.string().min(1),
  description: z.string().min(20, "Describe what happened (at least 20 characters)").max(4000),
  offer_reference: z.string().max(40).optional(),
  reported_entity_label: z.string().max(300).optional(),
  reported_contact: z.string().max(200).optional(),
});
type V = z.infer<typeof schema>;

/** Dialog form to file a fraud report (category, description, optional offer reference). */
export function ReportForm({
  open,
  onClose,
  defaultOffer,
}: {
  open: boolean;
  onClose: () => void;
  defaultOffer?: string;
}) {
  const qc = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<V>({
    resolver: zodResolver(schema),
    defaultValues: { category: "FAKE_OFFER", offer_reference: defaultOffer ?? "" },
  });
  const create = useAction(
    (v: V) => {
      const body: Record<string, unknown> = { category: v.category, description: v.description };
      if (v.offer_reference) body.offer_reference = v.offer_reference.trim();
      if (v.reported_entity_label) body.reported_entity_label = v.reported_entity_label;
      if (v.reported_contact) body.reported_contact = v.reported_contact;
      return Fraud.create(body);
    },
    {
      success: "Report submitted. A reviewer will look at it.",
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["fraud-reports"] });
        reset();
        onClose();
      },
    },
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Report a suspicious offer"
      description="Reports are reviewed by people. Nobody is flagged automatically, and your identity is not shared with the reported party."
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-4" noValidate>
        <Field label="Category">
          <Select {...register("category")}>
            {CATEGORIES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="What happened?" error={errors.description?.message} required>
          <Textarea
            {...register("description")}
            placeholder="Describe the offer, who contacted you, and what seemed wrong."
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Related offer ID or credential ID" hint="OT-… or OTC-…">
            <Input {...register("offer_reference")} />
          </Field>
          <Field label="Company or recruiter name">
            <Input {...register("reported_entity_label")} />
          </Field>
        </div>
        <Field
          label="Contact used by the sender (optional)"
          hint="Phone or email. Stored only as a one-way hash for pattern detection."
        >
          <Input {...register("reported_contact")} />
        </Field>
        <p className="text-xs text-slate">
          At least one of: related offer, company/recruiter name or contact is needed so reviewers know who you are
          reporting.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={create.isPending}>
            Submit report
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
