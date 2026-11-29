import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AttentionCard } from "@/components/candidate/dashboard/attention-card";
import { Sidebar } from "@/components/layout/sidebar";
import { LanguageToggle } from "@/components/shared/language-switch";
import { NAV } from "@/lib/navigation";
import { appEn } from "./app-en";
import { appHi } from "./app-hi";
import { LANG_KEY, LanguageProvider } from "./language-provider";

vi.mock("next/navigation", () => ({ usePathname: () => "/candidate/dashboard" }));

/** Every key path of a nested dictionary; functions are leaves tagged with their arity. */
function shape(v: unknown, prefix = ""): string[] {
  if (typeof v === "string") return [prefix];
  if (typeof v === "function") return [`${prefix}()${v.length}`];
  if (v && typeof v === "object") {
    return Object.entries(v).flatMap(([k, child]) => shape(child, prefix ? `${prefix}.${k}` : k));
  }
  return [`${prefix}:invalid`];
}

function renderApp() {
  return render(
    <LanguageProvider>
      <LanguageToggle />
      <Sidebar role="CANDIDATE" />
      <AttentionCard loading={false} items={[]} />
    </LanguageProvider>,
  );
}

describe("app dictionaries", () => {
  it("app-hi has exactly the keys (and function arities) of app-en", () => {
    expect(shape(appHi)).toEqual(shape(appEn));
  });

  it("every navigation label and section title has a translation", () => {
    const items: Record<string, string> = appEn.nav.items;
    const sections: Record<string, string> = appEn.nav.sections;
    for (const role of Object.values(NAV)) {
      for (const s of role) {
        if (s.title) expect(sections[s.title]).toBeDefined();
        for (const it of s.items) expect(items[it.label]).toBeDefined();
      }
    }
  });

  it("parameterised strings handle singular and plural", () => {
    expect(appEn.candidate.attention.review(1)).toBe("1 offer needs review");
    expect(appEn.candidate.attention.review(2)).toBe("2 offers need review");
    expect(appHi.candidate.consent.waiting(1)).toContain("रहा है");
    expect(appHi.candidate.consent.waiting(3)).toContain("रहे हैं");
    expect(appEn.greeting(9, "Priya")).toBe("Good morning, Priya.");
    expect(appHi.greeting(20, "Priya")).toBe("शुभ संध्या, Priya।");
  });
});

describe("signed-in app language switch", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "en";
  });

  it("switching to Hindi changes a nav label and a dashboard heading", () => {
    renderApp();
    expect(screen.getByRole("link", { name: "My offers" })).toBeInTheDocument();
    expect(screen.getByText("What needs your attention")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "हिंदी" }));
    expect(screen.getByRole("link", { name: appHi.nav.items["My offers"] })).toBeInTheDocument();
    expect(screen.getByText(appHi.candidate.attention.title)).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("hi");
  });

  it("keeps the chosen language across provider remounts", () => {
    const first = renderApp();
    fireEvent.click(screen.getByRole("button", { name: "हिंदी" }));
    first.unmount();
    expect(document.documentElement.lang).toBe("hi"); // no reset to English on unmount
    renderApp();
    expect(localStorage.getItem(LANG_KEY)).toBe("hi");
    expect(screen.getByRole("link", { name: appHi.nav.items.Dashboard })).toBeInTheDocument();
  });
});
