import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SyncStatusIndicator } from "../SyncStatusIndicator";

describe("SyncStatusIndicator", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("displays running sync progress and lets the user open the Sync Log and trigger a mass resync", async () => {
    let started = false;
    const completedJob = {
      id: "job-1",
      type: "price_sync",
      status: "completed",
      progress: 10,
      total: 10,
      resultJson: JSON.stringify({
        updated: 8,
        skipped: 2,
        failed: 0,
        errors: [],
      }),
      error: null,
      createdAt: Date.now() - 120_000,
      updatedAt: Date.now() - 60_000,
    };
    const runningJob = {
      id: "job-2",
      type: "price_sync",
      status: "running",
      progress: 3,
      total: 12,
      resultJson: "{}",
      error: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/jobs" && (!init || init.method === undefined || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            jobs: started ? [runningJob, completedJob] : [completedJob],
          }),
          { status: 200 }
        );
      }
      if (url === "/api/jobs" && init?.method === "POST") {
        started = true;
        return new Response(JSON.stringify({ job: runningJob }), { status: 202 });
      }
      return new Response("{}", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<SyncStatusIndicator />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Open sync log" })).toHaveTextContent("Synced 1m ago");
    });

    fireEvent.click(screen.getByRole("button", { name: "Open sync log" }));

    expect(screen.getByText("Sync & Activity Log")).toBeInTheDocument();
    expect(screen.getByText("8 updated, 2 skipped")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Resync All Prices" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/jobs",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ type: "price_sync", force: false }),
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText("3 / 12")).toBeInTheDocument();
    });
  });

  it("lets the user cancel an active sync job from the Sync Log dialog", async () => {
    let cancelled = false;
    const runningJob = {
      id: "job-cancel-1",
      type: "price_sync",
      status: "running",
      progress: 5,
      total: 20,
      resultJson: "{}",
      error: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/jobs" && (!init || init.method === undefined || init.method === "GET")) {
        return new Response(
          JSON.stringify({
            jobs: [cancelled ? { ...runningJob, status: "cancelled", error: "Cancelled by user" } : runningJob],
          }),
          { status: 200 }
        );
      }
      if (url === "/api/jobs" && init?.method === "PATCH") {
        cancelled = true;
        return new Response(
          JSON.stringify({
            job: { ...runningJob, status: "cancelled", error: "Cancelled by user" },
          }),
          { status: 200 }
        );
      }
      return new Response("{}", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<SyncStatusIndicator />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Open sync log" })).toHaveTextContent("Syncing 5/20");
    });

    fireEvent.click(screen.getByRole("button", { name: "Open sync log" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel Sync" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/jobs",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ id: "job-cancel-1", action: "cancel" }),
        })
      );
    });

    await waitFor(() => {
      expect(screen.getByText("cancelled")).toBeInTheDocument();
    });
  });

  it("lets the user trigger Auto-Fill Missing Images from the Sync & Activity Log dialog", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/jobs" && (!init || init.method === undefined || init.method === "GET")) {
        return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
      }
      if (url === "/api/jobs" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            job: {
              id: "job-img-1",
              type: "images_backfill",
              status: "running",
              progress: 0,
              total: 10,
              resultJson: "{}",
              error: null,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            },
          }),
          { status: 202 }
        );
      }
      return new Response("{}", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<SyncStatusIndicator />);
    fireEvent.click(screen.getByRole("button", { name: "Open sync log" }));
    fireEvent.click(screen.getByRole("button", { name: "Auto-Fill Missing Images" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/jobs",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ type: "images_backfill" }),
        })
      );
    });
  });

  it("expands a run row to display skipped cards with reasons and links", async () => {
    const job = {
      id: "job-report-1",
      type: "images_backfill",
      status: "completed",
      progress: 3,
      total: 3,
      resultJson: JSON.stringify({
        updated: 2,
        skipped: 1,
        skippedCards: [
          {
            cardId: "card-abc",
            name: "C.J. Stroud",
            reason: "Best match 82% (< 90%)",
          },
        ],
      }),
      error: null,
      createdAt: Date.now() - 60_000,
      updatedAt: Date.now() - 30_000,
    };

    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ jobs: [job] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<SyncStatusIndicator />);
    fireEvent.click(screen.getByRole("button", { name: "Open sync log" }));

    await waitFor(() => {
      expect(screen.getByText("2 updated, 1 skipped")).toBeInTheDocument();
    });

    // Collapsed initially
    expect(screen.queryByText("C.J. Stroud")).not.toBeInTheDocument();

    // Expand run details
    fireEvent.click(screen.getByRole("button", { name: /Image Backfill/i }));
    expect(screen.getByRole("link", { name: "C.J. Stroud" })).toHaveAttribute(
      "href",
      "/collection?cardId=card-abc"
    );
    expect(screen.getByText("Best match 82% (< 90%)")).toBeInTheDocument();
  });
});
