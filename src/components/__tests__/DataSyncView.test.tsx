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
  it("renders CSV Import/Export, Vault Backup, and Set Catalogs tabs", () => {
    render(
      <ThemeProvider>
        <DataSyncView cards={[]} collectionNamesById={{}} />
      </ThemeProvider>,
    );

    expect(screen.getByRole("tab", { name: /CSV Import & Export/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Vault Backup/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Set Catalogs/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Sync & Images/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open CSV Importer/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Vault Backup/i }));
    expect(screen.getByText(/Vault Backup & Restore/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Sync & Images/i }));
    expect(screen.getByText(/90% confidence or higher/i)).toBeInTheDocument();
  });
});
