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

  it("supports both-sides dropdown mapping with add-mapping and live validation", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/import/csv/presets")) {
        return new Response(JSON.stringify({ presets: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ imported: 1, merged: 0, errors: [] }), { status: 200 });
    });

    render(<CsvImportModal onClose={vi.fn()} onImported={vi.fn()} />);

    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, {
      target: { value: "Sport,Athlete,GradeLabel\nnba,Victor Wembanyama,PSA 10" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Customize Fields" }));

    // Row 1 auto-mapped Sport -> category; Row 3 GradeLabel -> ""
    const row1Source = screen.getByLabelText("Source CSV column row 1") as HTMLSelectElement;
    expect(row1Source.value).toBe("Sport");
    const row1Target = screen.getByLabelText("Waxly target field row 1") as HTMLSelectElement;
    expect(row1Target.value).toBe("category");

    // Change left side & right side on a newly added row to map Athlete -> name and GradeLabel -> condition
    const row2Target = screen.getByLabelText("Waxly target field row 2") as HTMLSelectElement;
    fireEvent.change(row2Target, { target: { value: "name" } });

    const row3Target = screen.getByLabelText("Waxly target field row 3") as HTMLSelectElement;
    fireEvent.change(row3Target, { target: { value: "condition" } });

    // Add a 4th mapping row reusing Athlete on the left -> player on the right
    fireEvent.click(screen.getByRole("button", { name: "Add Mapping" }));
    const row4Source = screen.getByLabelText("Source CSV column row 4") as HTMLSelectElement;
    const row4Target = screen.getByLabelText("Waxly target field row 4") as HTMLSelectElement;
    fireEvent.change(row4Source, { target: { value: "Athlete" } });
    fireEvent.change(row4Target, { target: { value: "player" } });

    fireEvent.click(screen.getByRole("button", { name: "Import Cards" }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url) === "/api/import/csv")
      ).toBe(true);
    });
    const importCall = fetchMock.mock.calls.find(([url]) => String(url) === "/api/import/csv");
    const body = JSON.parse(String(importCall?.[1]?.body ?? "{}")) as {
      columnMapping?: Array<{ sourceHeader: string; targetField: string }>;
    };
    expect(body.columnMapping).toEqual([
      { sourceHeader: "Sport", targetField: "category" },
      { sourceHeader: "Athlete", targetField: "name" },
      { sourceHeader: "GradeLabel", targetField: "condition" },
      { sourceHeader: "Athlete", targetField: "player" },
    ]);
  });
});
