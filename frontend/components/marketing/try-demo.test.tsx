import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/lib/i18n/language-provider";
import { demoEmailFor } from "@/lib/demo";
import { TryDemo } from "./try-demo";

const renderIt = () =>
  render(
    <LanguageProvider>
      <TryDemo />
    </LanguageProvider>,
  );

afterEach(() => vi.unstubAllEnvs());

describe("TryDemo", () => {
  it("renders four one-click demo links in demo mode", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_DEMO", "true");
    renderIt();
    const links = screen.getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/login?demo=candidate",
      "/login?demo=hr",
      "/login?demo=company",
      "/login?demo=admin",
    ]);
    expect(screen.getByRole("heading", { name: "Try it live — no signup" })).toBeTruthy();
  });

  it("renders nothing outside demo mode", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_DEMO", "false");
    const { container } = renderIt();
    expect(container.innerHTML).toBe("");
  });
});

describe("demoEmailFor", () => {
  it("maps known personas and ignores anything else", () => {
    expect(demoEmailFor("candidate")).toBe("priya@demo.offertrust.dev");
    expect(demoEmailFor("admin")).toBe("super@offertrust.demo");
    for (const bad of [null, "", "toString", "__proto__", "Candidate", "https://evil.example"]) {
      expect(demoEmailFor(bad)).toBeNull();
    }
  });
});
