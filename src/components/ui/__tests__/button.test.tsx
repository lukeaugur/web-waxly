import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

describe("shadcn Button & cn", () => {
  it("merges tailwind classes with cn", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("renders Button with variant and custom className", () => {
    render(
      <Button variant="outline" className="border-amber-400">
        Add Card
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Add Card" });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveClass("border-amber-400");
  });
});
