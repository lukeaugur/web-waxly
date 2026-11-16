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
});
