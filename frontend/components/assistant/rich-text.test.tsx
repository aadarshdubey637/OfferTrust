import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichText, toBlocks } from "./rich-text";

describe("assistant RichText", () => {
  it("renders **bold** as strong text without showing the asterisks", () => {
    render(<RichText text="I'm OfferBuddy, built into **OfferTrust**." />);
    expect(screen.getByText("OfferTrust").tagName).toBe("STRONG");
    expect(screen.queryByText(/\*\*/)).toBeNull();
  });

  it("groups bullet and numbered lines into lists", () => {
    expect(toBlocks("Here:\n- one\n- two\n\n1. first\n2. second")).toEqual([
      { kind: "p", text: "Here:" },
      { kind: "ul", items: ["one", "two"] },
      { kind: "ol", items: ["first", "second"] },
    ]);
  });

  it("never interprets HTML", () => {
    const { container } = render(<RichText text={"<img src=x onerror=alert(1)> **hi**"} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
  });
});
