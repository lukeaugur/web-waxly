import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataSyncView } from "@/components/DataSyncView";
import { ThemeProvider } from "@/components/ThemeProvider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/data",
}));

vi.mock("@/lib/authClient", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "u1", name: "Test", email: "test@waxly.local" } } }),
    signOut: vi.fn(async () => {}),
  },
}));

describe("DataSyncView", () => {
  it("renders CSV Import/Export and Vault Backup tabs with sold export toggle", () => {
    render(
      <ThemeProvider>
        <DataSyncView ownedCardCount={12} soldCardCount={3} />
      </ThemeProvider>,
    );

    expect(screen.getByRole("tab", { name: /CSV Import & Export/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Vault Backup/i })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Set Catalogs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Sync & Images|Price Sync/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open CSV Importer/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Include sold \(archived\) cards \(3\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Vault Backup/i }));
    expect(screen.getByText(/Vault Backup & Restore/i)).toBeInTheDocument();
  });
});
