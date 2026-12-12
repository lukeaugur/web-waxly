import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OverviewView } from "../OverviewView";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
  usePathname: () => "/",
}));

const sampleCards = [
  {
    id: "1",
    userId: "test-user",
    collectionId: "col-1",
    category: "mtg" as const,
    name: "Black Lotus",
    setName: "Alpha",
    cardNumber: "232",
    year: 1993,
    condition: "MP" as const,
    status: "vaulted" as const,
    quantity: 1,
    costBasisCents: 100000,
    costBasisSource: "manual" as const,
    marketValueCents: 150000,
    listedPriceCents: 0,
    priceLocked: false,
    priceConfidence: null,
    priceSampleCount: 0,
    athCents: 150000,
    prev30dCents: 0,
    lastPriceSyncAt: null,
    lastPriceSyncStatus: null,
    attributes: JSON.stringify({ finish: "nonfoil" }),
    imageUrl: null,
    gradeCompany: null,
    gradeValue: null,
    certNumber: null,
    buyThesis: null,
    notes: "",
    createdAt: 1,
    updatedAt: 1,
  },
];

describe("OverviewView", () => {
  it("renders navigation tabs, portfolio KPIs, and top value cards", () => {
    render(<OverviewView initialCards={sampleCards} collections={[]} />);

    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Collection" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Binders & Boxes" })).toBeInTheDocument();
    expect(screen.getAllByText("$1,500.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Black Lotus").length).toBeGreaterThan(0);
    expect(screen.getByText("Portfolio Value History")).toBeInTheDocument();
  });

  it("saves onboarding categories via PUT /api/settings and navigates to /collection", async () => {
    pushMock.mockClear();
    refreshMock.mockClear();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        if (String(input) === "/api/settings") {
          return new Response(JSON.stringify({ settings: {} }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      });

    render(<OverviewView initialCards={[]} collections={[]} needsCategoryOnboarding />);

    expect(screen.queryByRole("button", { name: /Add Card/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Scan Card/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Collection" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get Started" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Configuration/i })).toBeInTheDocument();
    expect(screen.getByText(/Setup Required/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "MTG" }));
    fireEvent.click(screen.getByRole("button", { name: /Save & Start Adding Cards/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/settings",
        expect.objectContaining({ method: "PUT" })
      );
      expect(pushMock).toHaveBeenCalledWith("/collection");
    });

    fetchSpy.mockRestore();
  });

  it("shows a visible error alert when onboarding save fails", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        if (String(input) === "/api/settings") {
          return new Response(JSON.stringify({ error: "Save failed" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      });

    render(<OverviewView initialCards={[]} collections={[]} needsCategoryOnboarding />);

    expect(screen.queryByRole("button", { name: /Add Card/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Scan Card/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Collection" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Get Started" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Configuration/i })).toBeInTheDocument();
    expect(screen.getByText(/Setup Required/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "MTG" }));
    fireEvent.click(screen.getByRole("button", { name: /Save & Start Adding Cards/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Save failed");
    });

    fetchSpy.mockRestore();
  });
});
