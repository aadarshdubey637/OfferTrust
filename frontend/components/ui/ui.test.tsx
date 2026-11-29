import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

describe("Button", () => {
  it("is disabled and announces busy while loading, and does not fire clicks", () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const b = screen.getByRole("button", { name: "Save" });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute("aria-busy", "true");
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });
  it("defaults to type=button so it never submits a form by accident", () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole("button")).toHaveAttribute("type", "button");
  });
});

describe("Field", () => {
  it("links the label to the input and exposes errors as an alert", () => {
    render(
      <Field label="Email" htmlFor="e" error="Enter a valid email" required>
        <Input id="e" aria-invalid />
      </Field>,
    );
    expect(screen.getByLabelText(/Email/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email");
  });
});
