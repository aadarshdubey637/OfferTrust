"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Offers } from "@/lib/api/endpoints";
import { Offer } from "@/lib/api/types";
import { useAction } from "@/lib/hooks/queries";

/** Company confirmation dialog for a candidate-submitted offer. */
export function ConfirmSheet({
  open,
  onClose,
  offer,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  offer: Offer;
  onDone: () => void;
}) {
  const [result, setResult] = useState<"CONFIRMED" | "DENIED" | "CANNOT_CONFIRM">("CONFIRMED");
  const [title, setTitle] = useState(offer.job_title);
  const [ref, setRef] = useState(offer.offer_reference ?? "");
  const [reason, setReason] = useState("");
  const m = useAction(
    () => {
      const fields: Record<string, string> = {};
      if (result === "CONFIRMED") {
        if (title) fields.job_title = title;
        if (ref) fields.offer_reference = ref;
      }
      return Offers.confirm(offer.id, {
        result,
        confirmed_fields: Object.keys(fields).length ? fields : undefined,
        reason: reason || undefined,
      });
    },
    { success: "Response recorded", onSuccess: onDone },
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Respond as issuer"
      description="State the fields YOU have on record. They are compared with what the candidate submitted. Compensation is never exposed by this action."
    >
      <div className="space-y-4">
        <Field label="Your response">
          <Select value={result} onChange={(e) => setResult(e.target.value as typeof result)}>
            <option value="CONFIRMED">We issued this offer</option>
            <option value="DENIED">We did NOT issue this offer</option>
            <option value="CANNOT_CONFIRM">We cannot confirm it</option>
          </Select>
        </Field>
        {result === "CONFIRMED" && (
          <>
            <Field label="Job title on your record" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Offer reference on your record">
              <Input value={ref} onChange={(e) => setRef(e.target.value)} />
            </Field>
          </>
        )}
        <Field label="Reason / note">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={result === "DENIED" ? "danger" : "primary"}
            loading={m.isPending}
            onClick={() => m.mutate(undefined)}
          >
            Submit response
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Company amendment dialog (creates a new version). */
export function AmendSheet({
  open,
  onClose,
  offer,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  offer: Offer;
  onDone: () => void;
}) {
  const [f, setF] = useState({
    job_title: offer.job_title,
    location: offer.location ?? "",
    joining_date: offer.joining_date ?? "",
    annual_ctc: offer.compensation?.annual_ctc?.toString() ?? "",
    reason: "",
  });
  const m = useAction(
    () => {
      const body: Record<string, unknown> = { reason: f.reason, job_title: f.job_title };
      if (f.location) body.location = f.location;
      if (f.joining_date) body.joining_date = f.joining_date;
      if (f.annual_ctc)
        body.compensation = {
          annual_ctc: Number(f.annual_ctc),
          currency: offer.compensation?.currency ?? offer.currency ?? "INR",
        };
      return Offers.amend(offer.id, body);
    },
    { success: "Offer amended — a new version was created", onSuccess: onDone },
  );
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Amend offer"
      description="Creates a new version. Existing credentials are superseded and the previous version stays in the history."
    >
      <div className="space-y-4">
        <Field label="Job title">
          <Input value={f.job_title} onChange={set("job_title")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location">
            <Input value={f.location} onChange={set("location")} />
          </Field>
          <Field label="Joining date">
            <Input type="date" value={f.joining_date} onChange={set("joining_date")} />
          </Field>
        </div>
        <Field label="Annual CTC">
          <Input type="number" min={0} value={f.annual_ctc} onChange={set("annual_ctc")} />
        </Field>
        <Field
          label="Reason for amendment"
          required
          error={f.reason.length > 0 && f.reason.length < 5 ? "At least 5 characters" : undefined}
        >
          <Textarea value={f.reason} onChange={set("reason")} maxLength={500} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={f.reason.length < 5} loading={m.isPending} onClick={() => m.mutate(undefined)}>
            Save amendment
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
