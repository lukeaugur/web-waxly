import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BulkActionsBar } from "../BulkActionsBar";

describe("BulkActionsBar", () => {
  it("hides when 0 selected and triggers bulk actions when cards are selected", () => {
    const onAction = vi.fn();
    const onClear = vi.fn();

    const { container, rerender } = render(
      <BulkActionsBar
        selectedCount={0}
        collections={[]}
        bulkBinder=""
        onBulkBinderChange={vi.fn()}
        bulkCondition="NM"
        onBulkConditionChange={vi.fn()}
        bulkStatus="vaulted"
        onBulkStatusChange={vi.fn()}
        bulkBusy={false}
        onAction={onAction}
        onClear={onClear}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <BulkActionsBar
        selectedCount={3}
        collections={[
          { id: "b1", userId: "test-user", name: "Vault", type: "binder", description: "", createdAt: 1000 },
        ]}
        bulkBinder="b1"
        onBulkBinderChange={vi.fn()}
        bulkCondition="NM"
        onBulkConditionChange={vi.fn()}
        bulkStatus="wanted"
        onBulkStatusChange={vi.fn()}
        bulkBusy={false}
        onAction={onAction}
        onClear={onClear}
      />
    );

    expect(screen.getByText("3 selected")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Move"));
    expect(onAction).toHaveBeenCalledWith("move");

    fireEvent.click(screen.getByText("Sync Prices"));
    expect(onAction).toHaveBeenCalledWith("sync");

    fireEvent.click(screen.getByText("Clear"));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
