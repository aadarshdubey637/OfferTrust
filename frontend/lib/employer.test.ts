import { describe, expect, it } from "vitest";
import { en } from "./i18n/en";
import { hi } from "./i18n/hi";
import { bucketLabel, buildEmbedSnippet } from "./employer";

describe("buildEmbedSnippet", () => {
  it("builds the badge link for http(s) URLs", () => {
    expect(
      buildEmbedSnippet(
        "https://app.example/employers/acme.example",
        "https://api.example/api/v1/public/employers/acme.example/badge.svg",
      ),
    ).toBe(
      '<a href="https://app.example/employers/acme.example"><img src="https://api.example/api/v1/public/employers/acme.example/badge.svg" alt="Verified employer on OfferTrust" height="28"></a>',
    );
  });

  it("refuses non-http schemes and garbage", () => {
    expect(buildEmbedSnippet("javascript:alert(1)", "https://api.example/b.svg")).toBe("");
    expect(buildEmbedSnippet("https://app.example/p", "data:image/svg+xml,<svg/>")).toBe("");
    expect(buildEmbedSnippet("not a url", "https://api.example/b.svg")).toBe("");
  });

  it("cannot break out of the attribute", () => {
    const s = buildEmbedSnippet('https://app.example/p?"><script>', "https://api.example/b.svg");
    expect(s).not.toContain("<script>");
    expect(s.match(/"/g)?.length).toBe(8);
  });
});

describe("bucketLabel", () => {
  it.each([
    ["0", en.employer.none],
    ["fewer than 5", en.employer.fewerThan5],
    ["5-19", "5–19"],
    ["20-99", "20–99"],
    ["100+", "100+"],
    ["7", "—"],
  ])("%s -> %s", (bucket, label) => {
    expect(bucketLabel(bucket, en.employer)).toBe(label);
  });

  it("is localised", () => {
    expect(bucketLabel("fewer than 5", hi.employer)).toBe(hi.employer.fewerThan5);
  });
});
