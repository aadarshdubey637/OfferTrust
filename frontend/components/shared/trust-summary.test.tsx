import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Check } from "@/lib/api/types";
import { TrustSummary, summarizeChecks } from "./trust-summary";

const check = (check_type: string, result: Check["result"], explanation = `${check_type} note`) =>
  ({ check_type, result, explanation, source: "SYSTEM", checked_at: "2026-11-29T00:00:00Z" }) as Check;

describe("TrustSummary", () => {
  const checks = [
    check("ORGANIZATION_IDENTITY", "PASS"),
    check("DOCUMENT_INTEGRITY", "PASS"),
    check("SENDER_IDENTITY", "WARN", "Sender domain differs from the company domain."),
    check("DUPLICATE", "FAIL", "Same document was uploaded before."),
    check("LIFECYCLE", "INFO"),
    check("AI_ADVISORY", "FAIL"),
  ];

  it("counts outcomes and ignores advisory AI notes", () => {
    const s = summarizeChecks(checks);
    expect(s.total).toBe(5);
    expect(s.counts).toEqual({ passed: 2, review: 1, failed: 1, other: 1 });
    expect(s.attention?.check_type).toBe("DUPLICATE");
  });

  it("prints the summary as text and points at the failed check first", () => {
    render(<TrustSummary checks={checks} />);
    expect(screen.getByText("2 of 5 checks passed")).toBeInTheDocument();
    expect(screen.getByText("Same document was uploaded before.")).toBeInTheDocument();
  });

  it("renders nothing without scored checks", () => {
    const { container } = render(<TrustSummary checks={[check("AI_ADVISORY", "INFO")]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
