import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddEditCardModal } from "../AddEditCardModal";

describe("AddEditCardModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("switches between MTG and Sports fields and auto-fills from Scryfall", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              scryfallId: "scry-1",
              name: "Sol Ring",
              setName: "Commander Masters",
              cardNumber: "410",
              year: 2023,
              imageUrl: null,
              usdCents: 195,
              usdFoilCents: 350,
            },
          ],
        }),
        { status: 200 }
      )
    );

    render(
      <AddEditCardModal
        card={null}
        collections={[{ id: "c1", userId: "test-user", name: "Main Binder", type: "binder", description: "", createdAt: 1 }]}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    expect(screen.getByPlaceholderText(/Search Magic card name/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Search Magic card name/i), {
      target: { value: "Sol Ring" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lookup" }));

    await waitFor(() => {
      expect(screen.getByText("Sol Ring")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Sol Ring"));
    expect(screen.getByPlaceholderText("Sheoldred, the Apocalypse")).toHaveValue("Sol Ring");
    expect(screen.getByPlaceholderText("Dominaria United")).toHaveValue("Commander Masters");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/catalog/scryfall?q=Sol%20Ring",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );

    // Switch to Baseball -> Sports details appear
    fireEvent.change(screen.getByDisplayValue("Magic: The Gathering"), {
      target: { value: "baseball" },
    });
    expect(screen.getByText("Sports Details")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Player")).toBeInTheDocument();
  });

  it("submits a new card and invokes onSaved", async () => {
    const onSaved = vi.fn();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ card: { id: "new-1" } }), { status: 201 }));

    render(
      <AddEditCardModal card={null} collections={[]} onClose={vi.fn()} onSaved={onSaved} />
    );

    fireEvent.change(screen.getByPlaceholderText("Sheoldred, the Apocalypse"), {
      target: { value: "Mana Crypt" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cards",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("detects duplicates across paginated vault when enableRemoteDuplicateCheck is set", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          cards: [
            {
              id: "existing-1",
              collectionId: null,
              category: "mtg",
              name: "Mana Crypt",
              setName: "",
              cardNumber: "",
              condition: "NM",
              quantity: 2,
            },
          ],
        }),
        { status: 200 }
      )
    );

    render(
      <AddEditCardModal
        card={null}
        collections={[]}
        enableRemoteDuplicateCheck
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    fireEvent.change(screen.getByPlaceholderText("Sheoldred, the Apocalypse"), {
      target: { value: "Mana Crypt" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

    await waitFor(() => {
      expect(screen.getByText(/Matching card already in vault \(Qty 2\)/i)).toBeInTheDocument();
    });
  });

  it("identifies sports cards and applies disambiguated price match via SearXNG", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          configured: true,
          match: {
            year: 2024,
            setName: "Topps Chrome",
            cardNumber: "1",
            estimatedCents: 2450,
            sourceTitle: "2024 Topps Chrome Shohei Ohtani #1",
            sourceUrl: "https://www.sportscardspro.com/game/baseball/2024-topps-chrome/ohtani-1",
          },
          results: [],
        }),
        { status: 200 }
      )
    );

    render(
      <AddEditCardModal card={null} collections={[]} onClose={vi.fn()} onSaved={vi.fn()} />
    );

    fireEvent.change(screen.getByDisplayValue("Magic: The Gathering"), {
      target: { value: "baseball" },
    });

    fireEvent.change(screen.getByPlaceholderText("Shohei Ohtani"), {
      target: { value: "Shohei Ohtani" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lookup Price/i }));

    await waitFor(() => {
      expect(screen.getByText("2024 Topps Chrome Shohei Ohtani #1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Apply Match" }));
    expect(screen.getByDisplayValue("2024")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("107")).toHaveValue("1");
    expect(screen.getByDisplayValue("24.50")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pricing/identify",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("closes immediately when no changes are staged", () => {
    const onClose = vi.fn();
    render(
      <AddEditCardModal card={null} collections={[]} onClose={onClose} onSaved={vi.fn()} />
    );

    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Discard unsaved changes?")).not.toBeInTheDocument();
  });

  it("shows Unsaved changes indicator and confirms before discarding edits", async () => {
    const onClose = vi.fn();
    render(
      <AddEditCardModal card={null} collections={[]} onClose={onClose} onSaved={vi.fn()} />
    );

    fireEvent.change(screen.getByPlaceholderText("Sheoldred, the Apocalypse"), {
      target: { value: "Black Lotus" },
    });

    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("Discard unsaved changes?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    await waitFor(() => {
      expect(screen.queryByText("Discard unsaved changes?")).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Discard unsaved changes?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("prompts for sale price auto-filled from market value when status changes to sold", async () => {
    const onSaved = vi.fn();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ sale: { id: "s1" }, archived: true }), { status: 201 })
      );

    render(
      <AddEditCardModal
        card={{
          id: "card-99",
          userId: "u1",
          collectionId: null,
          category: "pokemon",
          name: "Pikachu ex",
          setName: "Surging Sparks",
          cardNumber: "238",
          year: 2024,
          condition: "NM",
          status: "vaulted",
          quantity: 1,
          costBasisCents: 5000,
          costBasisSource: "manual",
          marketValueCents: 12500,
          listedPriceCents: 0,
          priceLocked: false,
          priceConfidence: "high",
          priceSampleCount: 5,
          athCents: 12500,
          prev30dCents: 10000,
          lastPriceSyncAt: null,
          lastPriceSyncStatus: null,
          imageUrl: null,
          buyThesis: null,
          gradeCompany: null,
          gradeValue: null,
          certNumber: null,
          attributes: "{}",
          notes: "",
          createdAt: 1,
          updatedAt: 1,
        }}
        collections={[]}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "sold" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(screen.getByText("Record Card Sale")).toBeInTheDocument();
    const salePriceInput = screen.getByLabelText("Sale Price / Unit ($)");
    expect(salePriceInput).toHaveValue("125.00");

    fireEvent.change(salePriceInput, { target: { value: "140.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm Sale" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cards/card-99/sell",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"salePriceCents":14000'),
      })
    );
  });

  it("offers Scan Another Card or Done after saving a card opened from the scanner", async () => {
    const onSaved = vi.fn();
    const onScanAnother = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ card: { id: "new-1" } }), { status: 201 })
    );

    render(
      <AddEditCardModal
        card={null}
        fromScanner
        initialDraft={{
          category: "mtg",
          name: "Lightning Bolt",
          setName: "Alpha",
          cardNumber: "161",
          year: 1993,
          condition: "NM",
          marketValueCents: 1500,
          notes: "",
        }}
        collections={[]}
        onClose={vi.fn()}
        onSaved={onSaved}
        onScanAnother={onScanAnother}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

    await waitFor(() => {
      expect(screen.getByText("Card added to your collection")).toBeInTheDocument();
    });
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Scan Another Card" }));
    expect(onScanAnother).toHaveBeenCalledTimes(1);
  });
});
