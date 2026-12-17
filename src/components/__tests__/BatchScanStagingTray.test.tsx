import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BatchScanStagingTray } from "../BatchScanStagingTray";

describe("BatchScanStagingTray", () => {
  it("supports inline editing of name/set/number/condition, removal, and bulk commit", () => {
    const onUpdateItem = vi.fn();
    const onRemoveItem = vi.fn();
    const onCommit = vi.fn();
    const onBatchBinderChange = vi.fn();

    render(
      <BatchScanStagingTray
        items={[
          {
            id: "scan-1",
            name: "Black Lotus",
            setName: "Alpha",
            cardNumber: "232",
            condition: "NM",
            preGrade: { estimatedGrade: "PSA 9", summary: "Clean edges" },
          },
        ]}
        collections={[
          {
            id: "b1",
            userId: "test-user",
            name: "PC Vault",
            type: "binder",
            description: "",
            createdAt: 1000,
          },
        ]}
        defaultCategory="mtg"
        batchBinderId=""
        committing={false}
        onBatchBinderChange={onBatchBinderChange}
        onUpdateItem={onUpdateItem}
        onRemoveItem={onRemoveItem}
        onCommit={onCommit}
      />
    );

    expect(screen.getByText("Scan Staging Tray (1)")).toBeInTheDocument();
    expect(screen.getByText("PSA 9")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Staged card 1 name"), {
      target: { value: "Mox Sapphire" },
    });
    expect(onUpdateItem).toHaveBeenCalledWith("scan-1", { name: "Mox Sapphire" });

    fireEvent.change(screen.getByLabelText("Staged card 1 condition"), {
      target: { value: "LP" },
    });
    expect(onUpdateItem).toHaveBeenCalledWith("scan-1", { condition: "LP" });

    fireEvent.click(screen.getByText("Commit All (1) to Vault"));
    expect(onCommit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByLabelText("Remove queued card 1"));
    expect(onRemoveItem).toHaveBeenCalledWith("scan-1");
  });

  it("renders merge preview badges and auto-attach artwork toggle", () => {
    const onAutoAttachArtworkChange = vi.fn();

    render(
      <BatchScanStagingTray
        items={[
          {
            id: "scan-1",
            category: "mtg",
            name: "Sol Ring",
            setName: "Foundations",
            cardNumber: "1",
            condition: "NM",
          },
        ]}
        collections={[]}
        defaultCategory="mtg"
        batchBinderId=""
        committing={false}
        previewById={{
          "scan-1": {
            willMerge: true,
            existingQuantity: 3,
            imageUrl: "https://cards.scryfall.io/normal/front/sol-ring.jpg",
          },
        }}
        autoAttachArtwork
        onAutoAttachArtworkChange={onAutoAttachArtworkChange}
        onBatchBinderChange={vi.fn()}
        onUpdateItem={vi.fn()}
        onRemoveItem={vi.fn()}
        onCommit={vi.fn()}
      />
    );

    expect(screen.getByText("+1 Qty (has 3)")).toBeInTheDocument();
    const toggle = screen.getByLabelText("Auto-attach artwork");
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(onAutoAttachArtworkChange).toHaveBeenCalledWith(false);
  });
});
