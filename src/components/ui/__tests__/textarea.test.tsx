import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";

describe("UI CSS 2026 primitives", () => {
  it("renders Textarea with field-sizing-content and custom classes", () => {
    render(<Textarea aria-label="Card notes" className="min-h-20" />);
    const textarea = screen.getByRole("textbox", { name: "Card notes" });
    expect(textarea).toHaveAttribute("data-slot", "textarea");
    expect(textarea).toHaveClass("field-sizing-content", "min-h-20");
  });

  it("renders Badge without !important svg sizing", () => {
    render(
      <Badge variant="outline" data-testid="status-badge">
        Vaulted
      </Badge>,
    );
    const badge = screen.getByTestId("status-badge");
    expect(badge).toHaveClass("inline-flex");
    expect(badge.className).not.toContain("size-3!");
  });
});
