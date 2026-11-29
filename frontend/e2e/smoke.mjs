// End-to-end smoke test of the main workflows against a running stack with demo data (real browser, real API).
// Usage: BASE=http://localhost:3000 CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe" npm run e2e
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD || "DemoPass!2026";
const chrome = process.env.CHROME_PATH;
const browser = await chromium.launch({ executablePath: chrome || undefined, channel: chrome ? undefined : "chrome", headless: true });
const results = [];

async function step(name, fn) {
  try {
    await fn();
    results.push([name, true]);
    console.log("PASS", name);
  } catch (e) {
    results.push([name, false]);
    console.log("FAIL", name, "-", e.message.split("\n")[0]);
  }
}

// Sign in once per user and reuse the session: the API rate-limits logins (10 per 5 minutes), which is a real security control.
const sessions = {};
async function login(email) {
  if (!sessions[email]) {
    const first = await browser.newContext();
    const r = await first.request.post(`${BASE}/api/auth/login`, { data: { email, password: PW } });
    assert.ok(r.ok(), `login ${email}`);
    sessions[email] = await first.storageState();
    await first.close();
  }
  return browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: sessions[email] });
}

await step("signed-out visitors are redirected to login", async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/candidate/dashboard`);
  assert.match(page.url(), /\/login/);
  await ctx.close();
});

await step("wrong password is rejected with a clear message", async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill("priya@demo.offertrust.dev");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Incorrect email or password").waitFor();
  await ctx.close();
});

await step("candidate dashboard shows real offers and verification state", async () => {
  const ctx = await login("priya@demo.offertrust.dev");
  const page = await ctx.newPage();
  await page.goto(`${BASE}/candidate/dashboard`);
  await page.getByText("Senior Software Engineer").first().waitFor();
  await ctx.close();
});

await step("role isolation: a candidate cannot open the admin area", async () => {
  const ctx = await login("priya@demo.offertrust.dev");
  const page = await ctx.newPage();
  await page.goto(`${BASE}/admin/dashboard`);
  await page.getByText("available for your role").waitFor();
  await ctx.close();
});

await step("command palette opens with Ctrl+K and navigates", async () => {
  const ctx = await login("priya@demo.offertrust.dev");
  const page = await ctx.newPage();
  await page.goto(`${BASE}/candidate/dashboard`);
  await page.keyboard.press("Control+K");
  await page.getByRole("combobox", { name: "Search" }).fill("credentials");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/candidate\/credentials/);
  await ctx.close();
});

await step("public verification page shows no private data", async () => {
  const ctx = await login("priya@demo.offertrust.dev");
  const cid = (await (await ctx.request.get(`${BASE}/api/proxy/credentials`)).json()).items[0].credential_id;
  const page = await (await browser.newContext()).newPage();
  await page.goto(`${BASE}/verify/${cid}`);
  await page.getByText("This credential is currently valid").waitFor();
  const text = (await page.locator("body").innerText()).toLowerCase();
  assert.ok(!text.includes("priya") && !text.includes("annual ctc") && !text.includes("@demo"), "no private data on the public page");
  await ctx.close();
});

await step("HR can answer public claims but not read compensation without consent", async () => {
  const cand = await login("priya@demo.offertrust.dev");
  const cid = (await (await cand.request.get(`${BASE}/api/proxy/credentials`)).json()).items[0].credential_id;
  const hr = await login("vera@globex.demo");
  const r = await hr.request.post(`${BASE}/api/proxy/credentials/verify`, {
    data: { credential_id: cid, requested_claims: ["ISSUER", "DATES"], verification_context: "recruitment" },
  });
  const body = await r.json();
  assert.ok(body.claims.ISSUER, "issuer claim answered");
  assert.equal(body.denied_claims.DATES, "CONSENT_REQUIRED", "dates need consent");
  await hr.close();
  await cand.close();
});

await step("assistant opens and answers a quick prompt", async () => {
  const ctx = await login("priya@demo.offertrust.dev");
  const page = await ctx.newPage();
  await page.goto(`${BASE}/candidate/dashboard`);
  await page.getByRole("button", { name: "Open OfferBuddy assistant" }).click();
  await page.getByRole("button", { name: "Check my offer status" }).click();
  await page.getByRole("status").or(page.getByText("QA Engineer").nth(1)).first().waitFor({ timeout: 60000 });
  await ctx.close();
});

await browser.close();
const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
