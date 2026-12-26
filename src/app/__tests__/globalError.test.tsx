import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import GlobalError from "../global-error";

describe("GlobalError", () => {
  it("renders error digest and invokes reset on Try again", () => {
    const reset = vi.fn();
    const err = Object.assign(new Error("boom"), { digest: "abc123" });

    render(<GlobalError error={err} reset={reset} />);
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("Ref: abc123")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
