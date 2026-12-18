import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CardRow } from "@/db/schema";
import { CardDetailDrawer } from "../CardDetailDrawer";

const sampleCard: CardRow = {
  id: "card-1",
  userId: "test-user",
  collectionId: "col-1",
  category: "basketball",
  name: "Victor Wembanyama",
  setName: "Prizm",
  cardNumber: "136",
  year: 2023,
  condition: "GRADED",
  status: "vaulted",
  quantity: 1,
  costBasisCents: 15000,
  costBasisSource: "manual",
  marketValueCents: 22000,
  listedPriceCents: 0,
  priceLocked: false,
  priceConfidence: "high",
  priceSampleCount: 5,
  athCents: 22000,
  prev30dCents: 20000,
  lastPriceSyncAt: Date.parse("2026-11-18T12:00:00Z"),
  lastPriceSyncStatus: "updated",
  attributes: JSON.stringify({
    gradeCompany: "PSA",
    gradeValue: "10",
    certNumber: "88997766",
  }),
  imageUrl: null,
  gradeCompany: "PSA",
  gradeValue: "10",
  certNumber: "88997766",
  buyThesis: null,
  notes: "Silver Prizm RC",
  createdAt: 1,
  updatedAt: 2,
};

describe("CardDetailDrawer", () => {
  it("loads snapshots, renders sparkline, cert link, and triggers Re-Sync Price", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            card: sampleCard,
            snapshots: [
              {
                id: "s1",
                cardId: "card-1",
                marketValueCents: 18000,
                source: "manual",
                recordedAt: Date.parse("2026-11-10T12:00:00Z"),
              },
              {
                id: "s2",
                cardId: "card-1",
                marketValueCents: 22000,
                source: "api",
                recordedAt: Date.parse("2026-11-18T12:00:00Z"),
              },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "updated",
            card: { ...sampleCard, marketValueCents: 24500 },
            snapshots: [
              {
                id: "s1",
                cardId: "card-1",
                marketValueCents: 18000,
                source: "manual",
                recordedAt: Date.parse("2026-11-10T12:00:00Z"),
              },
              {
                id: "s2",
                cardId: "card-1",
                marketValueCents: 22000,
                source: "api",
                recordedAt: Date.parse("2026-11-18T12:00:00Z"),
              },
              {
                id: "s3",
                cardId: "card-1",
                marketValueCents: 24500,
                source: "api",
                recordedAt: Date.parse("2026-11-19T12:00:00Z"),
              },
            ],
          }),
          { status: 200 }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const onCardUpdated = vi.fn();
    render(
      <CardDetailDrawer
        card={sampleCard}
        collectionName="Grail Vault"
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onCardUpdated={onCardUpdated}
      />
    );

    expect(screen.getByText("Victor Wembanyama")).toBeInTheDocument();
    expect(screen.getByText("Verify Cert #88997766")).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByRole("img", { name: /Per-card price history sparkline/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Re-Sync Price/i }));

    await waitFor(() => {
      expect(onCardUpdated).toHaveBeenCalled();
      expect(screen.getByText(/Market value synced/i)).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });

  it("shows the below-85% image review notice when imageReviewNeeded is set and no image is attached", () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ snapshots: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CardDetailDrawer
        card={{
          ...sampleCard,
          imageUrl: null,
          attributes: JSON.stringify({ imageReviewNeeded: true, imageBestConfidence: 76 }),
        }}
        collectionName="Grail Vault"
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onCardUpdated={vi.fn()}
      />
    );

    expect(
      screen.getByText(/No automatic match reached 85% confidence \(best: 76%\)/i)
    ).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
