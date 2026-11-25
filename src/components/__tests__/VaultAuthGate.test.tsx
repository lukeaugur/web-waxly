import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { VaultAuthGate } from "../VaultAuthGate";

describe("VaultAuthGate", () => {
  it("renders unlock prompt when forceVisible and handles invalid vs valid token submission", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Invalid access token" }), { status: 401 })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<VaultAuthGate forceVisible />);

    const input = screen.getByLabelText("Vault access token");
    fireEvent.change(input, { target: { value: "wrong-token" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(screen.getByText("Invalid access token")).toBeInTheDocument();
    });

    fireEvent.change(input, { target: { value: "good-token" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    vi.unstubAllGlobals();
  });
});
