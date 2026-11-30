// Automated accessibility scan (axe-core: WCAG 2.0/2.1 A + AA and best practices) across every main page and role.
// Usage: BASE=http://localhost:3000 CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" npm run a11y
// Needs the API and web app running with the demo data seeded. Exits 1 if any violation is found.
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const axeSrc = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.BASE || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD || "DemoPass!2026";
const PAGES = {
  public: ["/", "/login", "/register", "/verify"],
  "priya@demo.offertrust.dev": [
    "/candidate/dashboard", "/candidate/offers", "/candidate/upload", "/candidate/credentials", "/candidate/consent",
    "/candidate/compare", "/candidate/reports", "/candidate/directory", "/account/notifications", "/account/profile",
  ],
  "vera@globex.demo": ["/hr/dashboard", "/hr/verification", "/hr/candidates", "/hr/consent", "/hr/requests"],
  "admin@acme.demo": ["/company/dashboard", "/company/offers", "/company/offers/create", "/company/verification", "/company/members"],
  "reviewer1@offertrust.demo": [
    "/admin/dashboard", "/admin/verifications", "/admin/organizations", "/admin/fraud", "/admin/investigations",
    "/admin/appeals", "/admin/blacklist", "/admin/analytics", "/admin/audit",
  ],
};

const chrome = process.env.CHROME_PATH;
const browser = await chromium.launch({ executablePath: chrome || undefined, channel: chrome ? undefined : "chrome", headless: true });
let total = 0;
// `--mobile` (or A11Y_WIDTH=375) scans the phone layout and also fails pages that scroll sideways.
const WIDTH = Number(process.env.A11Y_WIDTH || (process.argv.includes("--mobile") ? 375 : 1440));
const VIEWPORT = { width: WIDTH, height: WIDTH < 600 ? 812 : 900 };
for (const [who, urls] of Object.entries(PAGES)) {
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  if (who !== "public") {
    const r = await ctx.request.post(`${BASE}/api/auth/login`, { data: { email: who, password: PW } });
    if (!r.ok()) {
      console.error(`login failed for ${who}`);
      process.exit(2);
    }
  }
  const page = await ctx.newPage();
  for (const url of urls) {
    await page.goto(BASE + url, { waitUntil: "networkidle", timeout: 90000 });
    await page.waitForTimeout(1000);
    await page.evaluate(axeSrc);
    const res = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
    total += res.violations.length;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) {
      total += 1;
      console.log(`FAIL ${url}
   layout: page scrolls sideways by ${overflow}px at ${WIDTH}px`);
    }
    console.log(`${res.violations.length === 0 ? "PASS" : "FAIL"} ${url}`);
    for (const v of res.violations) console.log(`   ${v.impact} ${v.id}: ${v.help} -> ${v.nodes[0]?.target?.join(" ")}`);
  }
  await ctx.close();
}
await browser.close();
console.log(total === 0 ? "\nNo accessibility violations found." : `\n${total} violation(s) found.`);
process.exit(total === 0 ? 0 : 1);
