import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BulkActionsBar } from "../BulkActionsBar";

describe("BulkActionsBar", () => {
  it("hides when 0 selected and opens Batch Edit dialog for multi-field updates", () => {
    const onBatchEdit = vi.fn();
    const onAction = vi.fn();
    const onClear = vi.fn();

    const { container, rerender } = render(
      <BulkActionsBar
        selectedCount={0}
        collections={[]}
        bulkBusy={false}
        onBatchEdit={onBatchEdit}
        onAction={onAction}
        onClear={onClear}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <BulkActionsBar
        selectedCount={3}
        collections={[
          {
            id: "b1",
            userId: "test-user",
            name: "Main Binder",
            type: "binder",
            description: "",
            createdAt: 1000,
          },
        ]}
        bulkBusy={false}
        onBatchEdit={onBatchEdit}
        onAction={onAction}
        onClear={onClear}
      />
    );

    expect(screen.getByText("3 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Batch Edit" }));
    expect(screen.getByText("Batch Edit (3 selected)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Binder / Box"), { target: { value: "b1" } });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "for_trade" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply Changes" }));

    expect(onBatchEdit).toHaveBeenCalledWith({
      collectionId: "b1",
      status: "for_trade",
    });

    fireEvent.click(screen.getByRole("button", { name: "Sync Prices" }));
    expect(onAction).toHaveBeenCalledWith("sync");

    fireEvent.click(screen.getByRole("button", { name: "Fill Images" }));
    expect(onAction).toHaveBeenCalledWith("fill_images");

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("allows triggering price resync from the Batch Edit dialog", () => {
    const onBatchEdit = vi.fn();

    render(
      <BulkActionsBar
        selectedCount={2}
        collections={[]}
        bulkBusy={false}
        onBatchEdit={onBatchEdit}
        onAction={vi.fn()}
        onClear={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Batch Edit" }));
    fireEvent.click(
      screen.getByLabelText("Resync market prices for selected cards after saving")
    );
    fireEvent.click(screen.getByRole("button", { name: "Resync Prices" }));

    expect(onBatchEdit).toHaveBeenCalledWith({}, { resyncPrices: true });
  });
});
