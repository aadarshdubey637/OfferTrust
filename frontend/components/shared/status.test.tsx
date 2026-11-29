import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LifecycleBadge, OrgBadge, VerificationBadge, VERIFICATION } from "@/components/shared/status";

describe("status badges (never colour alone)", () => {
  it.each(Object.keys(VERIFICATION))("%s renders visible text and an icon", (status) => {
    const { container } = render(<VerificationBadge status={status} />);
    expect(container.textContent?.trim().length).toBeGreaterThan(2);
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("uses neutral wording: an unconfirmed offer is not called fake", () => {
    render(<VerificationBadge status="UNCONFIRMED" />);
    expect(screen.getByText("Unconfirmed")).toBeInTheDocument();
    expect(VERIFICATION.UNCONFIRMED.hint.toLowerCase()).not.toContain("fake");
  });

  it("explains the status on hover via a title", () => {
    const { container } = render(<VerificationBadge status="NEEDS_REVIEW" />);
    expect(container.querySelector("[title]")?.getAttribute("title")).toMatch(/evidence/i);
  });

  it("falls back to a readable label for unknown statuses", () => {
    render(<LifecycleBadge status="SOMETHING_NEW" />);
    expect(screen.getByText("Something New")).toBeInTheDocument();
  });

  it("organization status shows text too", () => {
    render(<OrgBadge status="VERIFIED" />);
    expect(screen.getByText("Verified organization")).toBeInTheDocument();
  });
});
