import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CheckList } from "@/components/dashboard/check-list";
import { CtcBar } from "@/components/dashboard/ctc-bar";
import { ShareIndicator } from "@/components/dashboard/share-indicator";
import { Stepper } from "@/components/dashboard/stepper";
import { HeroPanel } from "@/components/shared/hero-banner";
import { stepperFor } from "@/lib/candidate-dashboard";

describe("dashboard primitives", () => {
  it("ShareIndicator is a labelled, read-only image", () => {
    render(<ShareIndicator state="none" />);
    expect(screen.getByRole("img", { name: "Not shared" })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });
  it("Stepper writes out each state", () => {
    render(<Stepper model={stepperFor("OFFERED")} />);
    expect(screen.getByText("current step")).toBeInTheDocument();
    expect(screen.getByText("Declined")).toBeInTheDocument();
  });
  it("CheckList shows results as words", () => {
    render(<CheckList items={[{ key: "a", label: "Duplicate check", outcome: "None found" }]} />);
    expect(screen.getByText("None found")).toBeInTheDocument();
  });
  it("CtcBar shows a dash without compensation and a caption with it", () => {
    const { rerender } = render(<CtcBar split={null} max={0} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    rerender(<CtcBar split={{ total: 840000, fixed: 660000, variable: 180000 }} max={840000} />);
    expect(screen.getByText("8.4 LPA · 6.6 + 1.8")).toBeInTheDocument();
  });
  it("HeroPanel renders stats as a description list", () => {
    render(<HeroPanel title="Hi" stats={[{ label: "Pending", value: 2, highlight: true }]} statsLabel="Summary" />);
    expect(screen.getByRole("heading", { name: "Hi" })).toBeInTheDocument();
    expect(screen.getByText("2")).toHaveClass("text-gold");
  });
});
