import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SetCatalogManager } from "../SetCatalogManager";

describe("SetCatalogManager", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders grouped sets, expands related promo sets, and caches on click", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            totalCount: 2,
            installedCount: 0,
            sets: [
              {
                id: "mtg:fdn",
                category: "mtg",
                setCode: "fdn",
                name: "Foundations",
                brand: "Wizards of the Coast",
                eraOrSeries: "Foundations",
                setType: "flagship",
                parentSetCode: "",
                isDigitalOnly: false,
                releaseYear: 2024,
                cardCount: 270,
                installed: false,
                isCustom: false,
                lastSyncedAt: null,
                updatedAt: 1000,
              },
              {
                id: "mtg:pfdn",
                category: "mtg",
                setCode: "pfdn",
                name: "Foundations Promos",
                brand: "Wizards of the Coast",
                eraOrSeries: "Foundations",
                setType: "promo",
                parentSetCode: "fdn",
                isDigitalOnly: false,
                releaseYear: 2024,
                cardCount: 15,
                installed: false,
                isCustom: false,
                lastSyncedAt: null,
                updatedAt: 1000,
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, cardCount: 270 }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            totalCount: 2,
            installedCount: 1,
            sets: [
              {
                id: "mtg:fdn",
                category: "mtg",
                setCode: "fdn",
                name: "Foundations",
                brand: "Wizards of the Coast",
                eraOrSeries: "Foundations",
                setType: "flagship",
                parentSetCode: "",
                isDigitalOnly: false,
                releaseYear: 2024,
                cardCount: 270,
                installed: true,
                isCustom: false,
                lastSyncedAt: 2000,
                updatedAt: 2000,
              },
            ],
          }),
          { status: 200 }
        )
      );

    render(<SetCatalogManager />);

    await waitFor(() => {
      expect(screen.getAllByText("Foundations").length).toBeGreaterThan(0);
    });

    // Promo child is nested under parent until expanded
    expect(screen.queryByText("Foundations Promos")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /1 related/i }));
    expect(screen.getByText("Foundations Promos")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Cache Checklist" })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Cached Foundations \(270 cards\)/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/catalog/sets",
      expect.objectContaining({ method: "POST" })
    );
  });
});
