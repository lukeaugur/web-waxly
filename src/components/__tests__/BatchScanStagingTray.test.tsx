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
});
