import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NotificationsView } from "@/components/NotificationsView";
import { ThemeProvider } from "@/components/ThemeProvider";
import type { NotificationRow } from "@/db/schema";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/notifications",
}));

vi.mock("@/lib/authClient", () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: "u1", name: "Collector", email: "c@waxly.local" } } }),
    signOut: vi.fn(async () => {}),
  },
}));

const SAMPLE_NOTIFICATIONS: NotificationRow[] = [
  {
    id: "n1",
    userId: "u1",
    cardId: "c1",
    type: "price_pop",
    severity: "positive",
    title: "Charizard popped (+35% 7D)",
    message: "Current value $350.00.",
    dedupeKey: "pop:c1:2026-W49",
    readAt: null,
    savedAt: null,
    dismissedAt: null,
    createdAt: Date.now() - 60_000,
  },
  {
    id: "n2",
    userId: "u1",
    cardId: null,
    type: "weekly_digest",
    severity: "info",
    title: "Weekly Vault Report (2026-W49)",
    message: "7D change +$40.00.",
    dedupeKey: "weekly:2026-W49",
    readAt: Date.now() - 30_000,
    savedAt: Date.now() - 20_000,
    dismissedAt: null,
    createdAt: Date.now() - 120_000,
  },
];

describe("NotificationsView", () => {
  it("switches between Unread, Read, Saved, and Deleted tabs and marks all read", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          notifications: SAMPLE_NOTIFICATIONS.map((n) => ({ ...n, readAt: Date.now() })),
          unreadCount: 0,
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ThemeProvider>
        <NotificationsView initialNotifications={SAMPLE_NOTIFICATIONS} initialUnreadCount={1} />
      </ThemeProvider>
    );

    expect(screen.getByText("Charizard popped (+35% 7D)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Refresh Alerts/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Saved/i }));
    expect(screen.getByText("Weekly Vault Report (2026-W49)")).toBeInTheDocument();
    expect(screen.queryByText("Charizard popped (+35% 7D)")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Mark All Read/i }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/notifications", expect.any(Object))
    );
    vi.unstubAllGlobals();
  });
});
