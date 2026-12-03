import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { RouteLoadingSkeleton } from "@/components/RouteLoadingSkeleton";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/collection",
}));

vi.mock("@/lib/authClient", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "u1", name: "Collector", email: "c@waxly.local" } } }),
    signOut: vi.fn(async () => {}),
  },
}));

describe("RouteLoadingSkeleton & RouteErrorBoundary", () => {
  it("renders accessible loading status", () => {
    render(<RouteLoadingSkeleton label="Loading collection..." />);
    expect(screen.getByRole("status", { name: "Loading collection..." })).toBeInTheDocument();
  });

  it("renders error message and triggers reset on Try again", () => {
    const reset = vi.fn();
    render(
      <RouteErrorBoundary
        error={new Error("Database unavailable")}
        reset={reset}
        title="Collection unavailable"
      />
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Collection unavailable")).toBeInTheDocument();
    expect(screen.getByText("Database unavailable")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
