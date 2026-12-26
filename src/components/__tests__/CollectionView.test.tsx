import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CollectionView } from "../CollectionView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/collection",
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
    priceConfidence: "high" as const,
    priceSampleCount: 5,
    athCents: 150000,
    prev30dCents: 140000,
    lastPriceSyncAt: Date.now() - 3_600_000,
    lastPriceSyncStatus: "updated" as const,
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
  {
    id: "2",
    userId: "test-user",
    collectionId: null,
    category: "baseball" as const,
    name: "Shohei Ohtani",
    setName: "Topps Update",
    cardNumber: "US1",
    year: 2018,
    condition: "GRADED" as const,
    status: "for_trade" as const,
    quantity: 2,
    costBasisCents: 10000,
    costBasisSource: "manual" as const,
    marketValueCents: 20000,
    listedPriceCents: 0,
    priceLocked: false,
    priceConfidence: null,
    priceSampleCount: 0,
    athCents: 20000,
    prev30dCents: 0,
    lastPriceSyncAt: Date.now() - 120_000,
    lastPriceSyncStatus: "no_data" as const,
    attributes: JSON.stringify({ player: "Shohei Ohtani", isRookie: true }),
    imageUrl: null,
    gradeCompany: null,
    gradeValue: null,
    certNumber: null,
    buyThesis: null,
    notes: "",
    createdAt: 2,
    updatedAt: 2,
  },
];

const sampleCollections = [
  {
    id: "col-1",
    userId: "test-user",
    name: "Main Binder",
    type: "binder" as const,
    description: "",
    createdAt: 1,
  },
];

describe("CollectionView", () => {
  it("filters by category, binder, condition, and search", () => {
    render(<CollectionView initialCards={sampleCards} collections={sampleCollections} />);

    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.getByText("Shohei Ohtani")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "MTG" }));
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.queryByText("Shohei Ohtani")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All" }));
    fireEvent.change(screen.getByLabelText("Filter by binder"), {
      target: { value: "unassigned" },
    });
    expect(screen.queryByText("Black Lotus")).not.toBeInTheDocument();
    expect(screen.getByText("Shohei Ohtani")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Filter by binder"), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByLabelText("Filter by condition"), {
      target: { value: "MP" },
    });
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();
    expect(screen.queryByText("Shohei Ohtani")).not.toBeInTheDocument();
  });

  it("shows market value sync status and opens card details when clicking card name", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ card: sampleCards[0], snapshots: [] }), { status: 200 }))
    );

    render(<CollectionView initialCards={sampleCards} collections={sampleCollections} />);

    expect(screen.getByText(/Synced • 1h ago/)).toBeInTheDocument();
    expect(screen.getByText(/No new sales • 2m ago/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Black Lotus" }));
    expect(
      await screen.findByRole("dialog", { name: "Card details for Black Lotus" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Edit Card/i }));
    expect(await screen.findByRole("dialog", { name: "Edit Card" })).toBeInTheDocument();
    expect(screen.getByText(/Market value last synced on/i)).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it("displays quantity-adjusted totals and stages inline quantity & cost edits with save/cancel and undo", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cards/2" && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>;
        return new Response(
          JSON.stringify({ card: { ...sampleCards[1], ...body } }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ unreadCardIds: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CollectionView initialCards={sampleCards} collections={sampleCollections} />);

    // Shohei Ohtani has Qty 2, cost $100 ea ($200 total), market $200 ea ($400 total)
    expect(screen.getByText("$200.00")).toBeInTheDocument();
    expect(screen.getByText("Total $400.00")).toBeInTheDocument();

    // Stepping "+" stages behind Save / Cancel (no PATCH yet)
    fireEvent.click(screen.getByRole("button", { name: "Increase quantity for Shohei Ohtani" }));
    expect(screen.getByRole("button", { name: "Save quantity for Shohei Ohtani" })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/api/cards/2", expect.anything());

    // Cancel reverts without saving
    fireEvent.click(screen.getByRole("button", { name: "Cancel quantity edit for Shohei Ohtani" }));
    expect(screen.getByLabelText("Quantity for Shohei Ohtani")).toHaveValue("2");

    // Keyboard entry + Save commits with inline-qty header and shows Undo toast
    fireEvent.change(screen.getByLabelText("Quantity for Shohei Ohtani"), {
      target: { value: "3" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save quantity for Shohei Ohtani" }));
    expect(await screen.findByText("Total $600.00")).toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent(/qty 2 → 3/i);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cards/2",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ "X-Waxly-Edit-Source": "inline-qty" }),
      })
    );

    // Undo restores previous quantity
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Total $400.00")).toBeInTheDocument();

    // Inline cost edit handles partial decimals without throwing, saves with inline-cost header, and shows Undo toast
    fireEvent.click(screen.getByRole("button", { name: "Edit cost for Shohei Ohtani" }));
    fireEvent.change(screen.getByLabelText("Cost basis for Shohei Ohtani"), {
      target: { value: "125." },
    });
    fireEvent.change(screen.getByLabelText("Cost basis for Shohei Ohtani"), {
      target: { value: "125.50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save cost for Shohei Ohtani" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/\$100\.00 → \$125\.50/);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cards/2",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ "X-Waxly-Edit-Source": "inline-cost" }),
        body: JSON.stringify({ costBasisCents: 12550 }),
      })
    );

    // Total mode divides total lot cost by quantity with live per-card preview
    fireEvent.click(screen.getByRole("button", { name: "Edit cost for Shohei Ohtani" }));
    fireEvent.click(screen.getByRole("button", { name: "Total" }));
    fireEvent.change(screen.getByLabelText("Cost basis for Shohei Ohtani"), {
      target: { value: "150.00" },
    });
    expect(screen.getByText("= $75.00 ea")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save cost for Shohei Ohtani" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cards/2",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ costBasisCents: 7500 }),
        })
      );
    });

    vi.unstubAllGlobals();
  });

  it("renders only enabled/owned category filters or a link to configure games when none exist", () => {
    render(
      <CollectionView
        initialCards={sampleCards}
        collections={sampleCollections}
        activeCategories={["mtg", "baseball", "marvel"]}
      />
    );

    expect(screen.getByRole("button", { name: "MTG" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baseball" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marvel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pokémon" })).not.toBeInTheDocument();

    cleanup();
    render(<CollectionView initialCards={[]} collections={[]} activeCategories={[]} />);
    const link = screen.getByRole("link", { name: /Configure games & sports/i });
    expect(link).toHaveAttribute("href", "/settings");
  });

  it("opens CardDetailDrawer immediately when initialDetailCard is provided", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ card: sampleCards[0], snapshots: [] }), { status: 200 }))
    );

    render(
      <CollectionView
        initialCards={sampleCards}
        collections={sampleCollections}
        initialDetailCard={sampleCards[0]}
      />
    );

    expect(
      await screen.findByRole("dialog", { name: "Card details for Black Lotus" })
    ).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it("opens a confirmation dialog before deleting a card and updates state on confirm", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cards/1" && init?.method === "DELETE") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.startsWith("/api/cards?")) {
        return new Response(JSON.stringify({ cards: [sampleCards[1]], total: 1 }), { status: 200 });
      }
      return new Response(JSON.stringify({ unreadCardIds: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CollectionView
        initialCards={sampleCards}
        initialTotal={2}
        collections={sampleCollections}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete Black Lotus" }));
    expect(screen.getByText("Delete card?")).toBeInTheDocument();

    // Cancel closes without deleting
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Delete card?")).not.toBeInTheDocument();
    expect(screen.getByText("Black Lotus")).toBeInTheDocument();

    // Confirm deletes and refreshes
    fireEvent.click(screen.getByRole("button", { name: "Delete Black Lotus" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete card" }));

    await waitFor(() => {
      expect(screen.queryByText("Black Lotus")).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/cards/1", { method: "DELETE" });

    vi.unstubAllGlobals();
  });

  it("toggles triage quick-filter chips", () => {
    render(<CollectionView initialCards={sampleCards} collections={sampleCollections} />);

    const missingImgBtn = screen.getByRole("button", { name: "Missing Image" });
    expect(missingImgBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(missingImgBtn);
    expect(missingImgBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(missingImgBtn).toHaveAttribute("aria-pressed", "false");
  });
});
