import { act, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AssistantCard } from "@/components/assistant/cards";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { FunnelBars, SegmentBar } from "@/components/dashboard/segment-bar";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";

describe("ProgressRing", () => {
  it("exposes the value as a meter and prints it", () => {
    render(<ProgressRing value={3} max={5} label="Checks passed" />);
    const meter = screen.getByRole("meter", { name: "Checks passed" });
    expect(meter).toHaveAttribute("aria-valuenow", "3");
    expect(meter).toHaveTextContent("3/5");
  });

  it("does not divide by zero", () => {
    render(<ProgressRing value={0} max={0} label="Empty" />);
    expect(screen.getByRole("meter")).toHaveTextContent("0/0");
  });
});

describe("SegmentBar and FunnelBars", () => {
  it("prints every label and count so colour is never the only signal", () => {
    render(
      <SegmentBar
        label="Status"
        segments={[
          { label: "Verified", value: 2, color: "bg-ok" },
          { label: "Pending", value: 1, color: "bg-warn" },
        ]}
      />,
    );
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("shows an empty message when there is nothing to chart", () => {
    render(<SegmentBar label="Status" segments={[{ label: "Verified", value: 0, color: "bg-ok" }]} />);
    expect(screen.getByText("Nothing to show yet.")).toBeInTheDocument();
  });

  it("lists every funnel step with its count", () => {
    render(
      <FunnelBars
        steps={[
          { label: "Requested", value: 4 },
          { label: "Approved", value: 2 },
        ]}
      />,
    );
    expect(screen.getByText("Requested")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});

describe("AssistantCard", () => {
  it("renders nothing for an unknown card type", () => {
    const { container } = render(<AssistantCard c={{ type: "mystery", html: "<b>x</b>" }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders text as plain text (no HTML injection)", () => {
    const { container } = render(
      <AssistantCard
        c={{ type: "report_draft", category: "FAKE_OFFER", description: "<img src=x onerror=alert(1)>" }}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent("<img src=x onerror=alert(1)>");
  });

  it("only links to same-site paths", () => {
    render(
      <AssistantCard
        c={{
          type: "pending_actions",
          items: [
            { label: "Review consent", href: "/candidate/consent" },
            { label: "Evil", href: "https://evil.example" },
          ],
        }}
      />,
    );
    expect(screen.getByRole("link", { name: /Review consent/ })).toHaveAttribute("href", "/candidate/consent");
    expect(screen.queryByRole("link", { name: /Evil/ })).toBeNull();
  });

  it("shows the in-hand estimate", () => {
    render(
      <AssistantCard
        c={{
          type: "in_hand",
          currency: "INR",
          annual_ctc: 1200000,
          monthly_in_hand: 80000,
          assumptions: ["Old regime"],
        }}
      />,
    );
    expect(screen.getByText("Estimated monthly in-hand")).toBeInTheDocument();
    expect(screen.getByText("Old regime")).toBeInTheDocument();
  });
});

describe("useDebouncedValue", () => {
  it("only updates after the delay", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: "a" } });
    rerender({ v: "ab" });
    expect(result.current).toBe("a");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(result.current).toBe("ab");
    vi.useRealTimers();
  });
});
