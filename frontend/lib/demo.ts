/**
 * Seeded demo accounts for the public demo deployment. Only used when NEXT_PUBLIC_SHOW_DEMO === "true";
 * the emails mirror the backend's demo seed (no secrets here).
 */
export const DEMO_EMAILS = [
  "priya@demo.offertrust.dev",
  "vera@globex.demo",
  "admin@acme.demo",
  "rahul@acme.demo",
  "reviewer1@offertrust.demo",
  "reviewer2@offertrust.demo",
  "super@offertrust.demo",
] as const;

/** One-click demo personas offered on the landing page, mapped to a seeded account. */
export const DEMO_PERSONAS = {
  candidate: DEMO_EMAILS[0],
  hr: DEMO_EMAILS[1],
  company: DEMO_EMAILS[2],
  admin: DEMO_EMAILS[6],
} as const;
export type DemoPersona = keyof typeof DEMO_PERSONAS;
export const DEMO_PERSONA_KEYS = Object.keys(DEMO_PERSONAS) as DemoPersona[];

/** True when the build opts into the public demo (chips, one-click sign-in). */
export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_SHOW_DEMO === "true";
}

/** Email for a `?demo=` value; null for anything that is not an exact, known persona key. */
export function demoEmailFor(value: string | null | undefined): string | null {
  if (!value || !Object.hasOwn(DEMO_PERSONAS, value)) return null;
  return DEMO_PERSONAS[value as DemoPersona];
}
