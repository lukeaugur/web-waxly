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

  it("supports live TheCardAPI lookup for Sports categories", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sales: [
            {
              id: "sale-1",
              title: "2024 Topps Chrome Shohei Ohtani #1",
              priceCents: 2450,
              platform: "ebay",
            },
          ],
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

    const searchInput = screen.getByPlaceholderText(/Search baseball card/i);
    fireEvent.change(searchInput, { target: { value: "2024 Topps Chrome Ohtani" } });
    fireEvent.click(screen.getByRole("button", { name: "Lookup" }));

    await waitFor(() => {
      expect(screen.getByText("2024 Topps Chrome Shohei Ohtani #1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("2024 Topps Chrome Shohei Ohtani #1"));
    expect(screen.getByPlaceholderText("Shohei Ohtani")).toHaveValue(
      "2024 Topps Chrome Shohei Ohtani #1"
    );
    expect(screen.getByPlaceholderText("107")).toHaveValue("1");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pricing/thecardapi?q=2024%20Topps%20Chrome%20Ohtani",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });
});
