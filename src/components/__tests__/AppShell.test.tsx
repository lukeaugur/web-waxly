import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/authClient", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "u1", name: "Test Collector", email: "test@waxly.local" } } }),
    signOut: vi.fn(async () => {}),
  },
}));

describe("AppShell", () => {
  it("renders navigation without the legacy banner image and includes theme toggle", () => {
    render(
      <ThemeProvider>
        <AppShell>
          <div>Dashboard body</div>
        </AppShell>
      </ThemeProvider>,
    );

    const brandLinks = screen.getAllByRole("link", { name: "Waxly" });
    expect(brandLinks[0]).toBeInTheDocument();
    expect(brandLinks[0]?.querySelector("svg")).toBeInTheDocument();
    expect(screen.queryByText(/Collector Vault/i)).not.toBeInTheDocument();
    expect(screen.queryByAltText(/lizard/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Collection" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Import & Backup" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Card" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scan Card" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Switch to (light|dark) mode/i })).toBeInTheDocument();
  });
});
