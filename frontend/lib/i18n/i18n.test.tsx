import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { LanguageChooser, LanguageToggle } from "@/components/shared/language-switch";
import { en } from "./en";
import { hi } from "./hi";
import { LANG_KEY, LanguageProvider, useT } from "./language-provider";

/** Every key path of a nested dictionary, with array lengths, e.g. "nav.links.0". */
function shape(v: unknown, prefix = ""): string[] {
  if (typeof v === "string") return [prefix];
  if (v && typeof v === "object") {
    return Object.entries(v).flatMap(([k, child]) => shape(child, prefix ? `${prefix}.${k}` : k));
  }
  return [`${prefix}:invalid`];
}

function Title() {
  return <h1>{useT().hero.title}</h1>;
}

function renderPublic() {
  return render(
    <LanguageProvider>
      <LanguageToggle />
      <Title />
      <LanguageChooser />
    </LanguageProvider>,
  );
}

describe("dictionaries", () => {
  it("hi has exactly the keys of en, all non-empty", () => {
    expect(shape(hi)).toEqual(shape(en));
    const values = (d: unknown): string[] =>
      typeof d === "string" ? [d] : Object.values(d as object).flatMap((x) => values(x));
    expect(values(hi).every((s) => s.trim().length > 0)).toBe(true);
  });
});

describe("LanguageProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "en";
  });

  it("defaults to English and switches to Hindi, persisting the choice", () => {
    renderPublic();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(en.hero.title);
    fireEvent.click(screen.getByRole("button", { name: "हिंदी", pressed: false }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(hi.hero.title);
    expect(localStorage.getItem(LANG_KEY)).toBe("hi");
    expect(document.documentElement.lang).toBe("hi");
    fireEvent.click(screen.getByRole("button", { name: "English", pressed: false }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(en.hero.title);
    expect(localStorage.getItem(LANG_KEY)).toBe("en");
  });

  it("restores a stored choice", () => {
    localStorage.setItem(LANG_KEY, "hi");
    renderPublic();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(hi.hero.title);
  });

  it("shows the first-visit chooser until a choice is made", () => {
    renderPublic();
    const chooser = screen.getByRole("complementary", { name: /Choose your language/ });
    fireEvent.click(chooser.querySelector("button[lang='hi']") as HTMLButtonElement);
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(localStorage.getItem(LANG_KEY)).toBe("hi");
  });

  it("closing the chooser keeps English and hides it", () => {
    renderPublic();
    fireEvent.click(screen.getByRole("button", { name: /Close/ }));
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(localStorage.getItem(LANG_KEY)).toBe("en");
  });

  it("does not show the chooser when a choice is stored", () => {
    localStorage.setItem(LANG_KEY, "en");
    renderPublic();
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
