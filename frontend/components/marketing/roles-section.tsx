import { BadgeCheck, Building2, Scale, UserCheck, Users } from "lucide-react";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cardClass, SectionHeading } from "./section-heading";

const ROLES = [
  {
    label: "Candidate",
    icon: UserCheck,
    title: "Your offers. Your control.",
    points: [
      "Upload offers and track every status",
      "Approve or revoke who sees your pay",
      "Compare offers side by side",
    ],
  },
  {
    label: "HR",
    icon: Users,
    title: "Verify in seconds, not days.",
    points: [
      "Check a credential's issuer, status and integrity",
      "Ask for consent for exactly what you need",
      "See only what the candidate allows",
    ],
  },
  {
    label: "Company",
    icon: Building2,
    title: "Authentic offers, on record.",
    points: [
      "Issue signed, verifiable offers",
      "Confirm candidate-submitted letters",
      "Amend or withdraw with a full history",
    ],
  },
  {
    label: "Admin",
    icon: Scale,
    title: "Oversight backed by evidence.",
    points: ["Verify organizations", "Review fraud reports and appeals", "Inspect the audit trail"],
  },
] as const;

export function RolesSection() {
  return (
    <section id="roles" aria-labelledby="roles-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20">
      <SectionHeading id="roles-title" eyebrow="Who it's for" title="One network, clear workspaces." />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map((r) => (
          <li key={r.label} className={cardClass}>
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 bg-nav-active text-nav-active-ink">
                <r.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <Eyebrow as="span">{r.label}</Eyebrow>
            </div>
            <h3 className="mt-4 font-display text-xl leading-snug text-ink">{r.title}</h3>
            <ul className="mt-3 space-y-2">
              {r.points.map((p) => (
                <li key={p} className="flex gap-2 text-sm text-slate">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                  {p}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
