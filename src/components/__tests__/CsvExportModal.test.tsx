import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CsvExportModal } from "../CsvExportModal";

describe("CsvExportModal", () => {
  it("supports standard export and customizable field mapping", () => {
    const onExport = vi.fn();
    const onClose = vi.fn();

    const { unmount } = render(
      <CsvExportModal cardCount={12} onClose={onClose} onExport={onExport} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Download Standard CSV" }));
    expect(onExport).toHaveBeenCalledWith();
    expect(onClose).toHaveBeenCalled();

    unmount();
    onExport.mockClear();
    onClose.mockClear();

    render(<CsvExportModal cardCount={12} onClose={onClose} onExport={onExport} />);
    fireEvent.click(screen.getByRole("button", { name: "Customize Fields" }));

    fireEvent.change(screen.getByLabelText("Export header for Card Name"), {
      target: { value: "Card Title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Download Custom CSV" }));

    expect(onExport).toHaveBeenCalledTimes(1);
    const cols = onExport.mock.calls[0]?.[0] as Array<{ key: string; header: string }>;
    expect(cols.find((c) => c.key === "name")?.header).toBe("Card Title");
  });
});
