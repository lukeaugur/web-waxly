import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebcamScannerModal } from "../WebcamScannerModal";

describe("WebcamScannerModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows a helpful error when webcam API is unavailable", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ aiEnabled: false }), { status: 200 })
    );

    Object.defineProperty(navigator, "mediaDevices", {
      value: undefined,
      configurable: true,
    });

    render(<WebcamScannerModal onClose={vi.fn()} onScanned={vi.fn()} />);

    await waitFor(() => {
      expect(
        screen.getByText(/Webcam access requires localhost or HTTPS/i)
      ).toBeInTheDocument();
    });
  });
});
