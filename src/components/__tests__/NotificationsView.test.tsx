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
    expect(screen.getByRole("link", { name: "View Card" })).toHaveAttribute(
      "href",
      "/collection?cardId=c1"
    );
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

  it("supports Select All, multi-select bulk actions, and Purge All Deleted", async () => {
    const items: NotificationRow[] = [
      ...SAMPLE_NOTIFICATIONS,
      {
        id: "n3",
        userId: "u1",
        cardId: null,
        type: "stale_sync",
        severity: "warning",
        title: "Pikachu price sync stale",
        message: "Last synced 45 days ago.",
        dedupeKey: "stale:c2:2026-W49",
        readAt: null,
        savedAt: null,
        dismissedAt: null,
        createdAt: Date.now() - 10_000,
      },
      {
        id: "n4",
        userId: "u1",
        cardId: null,
        type: "missing_valuation",
        severity: "warning",
        title: "Blastoise missing valuation",
        message: "Market value is $0.00.",
        dedupeKey: "missing:c3",
        readAt: Date.now() - 50_000,
        savedAt: null,
        dismissedAt: Date.now() - 10_000,
        createdAt: Date.now() - 90_000,
      },
    ];

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ notifications: items, unreadCount: 2 }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ThemeProvider>
        <NotificationsView initialNotifications={items} initialUnreadCount={2} />
      </ThemeProvider>
    );

    // Select all unread notifications (n1 and n3) and bulk delete
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all notifications" }));
    expect(screen.getByText("2 of 2 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Delete$/i }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/notifications",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ action: "delete", notificationIds: ["n1", "n3"] }),
        })
      )
    );

    // Switch to Deleted tab and click Purge All Deleted
    fireEvent.click(screen.getByRole("tab", { name: /Deleted/i }));
    expect(
      screen.getByText("Deleted notifications are automatically removed after 30 days.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Purge All Deleted/i }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/notifications",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ action: "purge_deleted" }),
        })
      )
    );
    vi.unstubAllGlobals();
  });
});
