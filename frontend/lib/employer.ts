/** Helpers for the public employer Trust Profile page. */

/** Localised display label for a count bucket; unknown values fall back to a neutral dash. */
export function bucketLabel(bucket: string, t: { none: string; fewerThan5: string }): string {
  switch (bucket) {
    case "0":
      return t.none;
    case "fewer than 5":
      return t.fewerThan5;
    case "5-19":
    case "20-99":
      return bucket.replace("-", "–");
    case "100+":
      return bucket;
    default:
      return "—";
  }
}

const escapeAttr = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Only http(s) URLs may be embedded; anything else yields an empty snippet. */
function safeUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** HTML an employer pastes on its careers page: the badge image linking back to its Trust Profile. */
export function buildEmbedSnippet(profileUrl: string, badgeUrl: string): string {
  const href = safeUrl(profileUrl);
  const src = safeUrl(badgeUrl);
  if (!href || !src) return "";
  return `<a href="${escapeAttr(href)}"><img src="${escapeAttr(src)}" alt="Verified employer on OfferTrust" height="28"></a>`;
}

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;

/**
 * Turn what a person types ("https://www.Acme.com/careers", "hr@acme.com", "acme.com") into a bare domain.
 * Returns null when it is not a valid hostname, so nothing odd is ever put into a URL path.
 */
export function normalizeDomain(input: string): string | null {
  let v = input.trim().toLowerCase();
  v = v.replace(/^[a-z]+:\/\//, "");
  v = v.includes("@") ? v.split("@").pop()! : v;
  v = v.split(/[/?#:\s]/)[0].replace(/^www\./, "");
  return HOSTNAME.test(v) ? v : null;
}
