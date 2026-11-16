import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollectionModal } from "../CollectionModal";

describe("CollectionModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a collection and calls onCreated", async () => {
    const onCreated = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ collection: { id: "col-1" } }), { status: 201 })
    );

    render(<CollectionModal onClose={vi.fn()} onCreated={onCreated} />);

    fireEvent.change(screen.getByPlaceholderText(/Modern Binder/i), {
      target: { value: "Vintage Vault" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledTimes(1);
    });
  });

  it("shows error message when API returns failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Duplicate name" }), { status: 400 })
    );

    render(<CollectionModal onClose={vi.fn()} onCreated={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText(/Modern Binder/i), {
      target: { value: "Vintage Vault" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getByText("Duplicate name")).toBeInTheDocument();
    });
  });
});
