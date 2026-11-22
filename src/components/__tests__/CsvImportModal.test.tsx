import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CsvImportModal } from "../CsvImportModal";

describe("CsvImportModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("displays imported count and line-level errors from API", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          imported: 1,
          errors: [{ line: 3, message: 'Unsupported category "digimon"' }],
        }),
        { status: 200 }
      )
    );

    render(<CsvImportModal onClose={vi.fn()} onImported={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Import Cards" }));

    await waitFor(() => {
      expect(screen.getByText("Imported 1 card(s).")).toBeInTheDocument();
      expect(screen.getByText(/Line 3: Unsupported category "digimon"/)).toBeInTheDocument();
    });
  });

  it("supports left-to-right custom field mapping", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ imported: 1, merged: 0, errors: [] }), { status: 200 })
    );

    render(<CsvImportModal onClose={vi.fn()} onImported={vi.fn()} />);

    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, {
      target: { value: "Game,Title,WeirdCol\nmtg,Sol Ring,foo" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Customize Fields" }));

    const titleSelect = screen.getByLabelText("Map column Title") as HTMLSelectElement;
    expect(titleSelect.value).toBe("name");

    const weirdSelect = screen.getByLabelText("Map column WeirdCol") as HTMLSelectElement;
    expect(weirdSelect.value).toBe("");
    fireEvent.change(weirdSelect, { target: { value: "notes" } });

    fireEvent.click(screen.getByRole("button", { name: "Import Cards" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      columnMapping?: Record<string, string>;
    };
    expect(body.columnMapping).toEqual({
      Game: "category",
      Title: "name",
      WeirdCol: "notes",
    });
  });
});
