import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SetCatalogManager } from "../SetCatalogManager";

describe("SetCatalogManager", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders cached sets and installs a set on click", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            totalCount: 1,
            installedCount: 0,
            sets: [
              {
                id: "mtg:fdn",
                category: "mtg",
                setCode: "fdn",
                name: "Foundations",
                releaseYear: 2024,
                cardCount: 270,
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
            totalCount: 1,
            installedCount: 1,
            sets: [
              {
                id: "mtg:fdn",
                category: "mtg",
                setCode: "fdn",
                name: "Foundations",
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
      expect(screen.getByText("Foundations")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Cache Checklist" }));

    await waitFor(() => {
      expect(screen.getByText(/Cached Foundations \(270 cards\)/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/catalog/sets",
      expect.objectContaining({ method: "POST" })
    );
  });
});
