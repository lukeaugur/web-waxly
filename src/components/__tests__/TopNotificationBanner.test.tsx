import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TopNotificationBanner, getBannerSignature } from "@/components/TopNotificationBanner";

describe("TopNotificationBanner", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders unread alert state with count, title preview, and View alerts CTA", () => {
    render(
      <TopNotificationBanner
        unreadCount={3}
        latestUnreadId="n-1"
        latestUnreadTitle="Black Lotus popped +25%"
        pathname="/"
      />
    );

    expect(screen.getByText("3 unread notifications")).toBeInTheDocument();
    expect(screen.getByText(/Black Lotus popped \+25%/)).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: "View alerts" });
    expect(cta).toHaveAttribute("href", "/notifications");
    expect(screen.getByRole("status")).toHaveAttribute("data-state", "unread");
  });

  it("renders caught-up empty state when there are zero unread notifications", () => {
    render(<TopNotificationBanner unreadCount={0} pathname="/collection" />);

    expect(screen.getByText("All caught up — no new notifications.")).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: "View history" });
    expect(cta).toHaveAttribute("href", "/notifications");
    expect(screen.getByRole("status")).toHaveAttribute("data-state", "empty");
  });

  it("persists dismissal in localStorage and re-opens when new unread notifications arrive", () => {
    const { rerender } = render(
      <TopNotificationBanner
        unreadCount={1}
        latestUnreadId="n-1"
        latestUnreadTitle="Charizard hit ATH"
        pathname="/"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification banner" }));
    expect(screen.getByRole("status", { hidden: true })).toHaveAttribute("data-state", "dismissed");
    expect(window.localStorage.getItem("waxly.topNotificationBanner.dismissedSignature")).toBe(
      getBannerSignature(1, "n-1")
    );

    // Same signature remains dismissed on re-render
    rerender(
      <TopNotificationBanner
        unreadCount={1}
        latestUnreadId="n-1"
        latestUnreadTitle="Charizard hit ATH"
        pathname="/collection"
      />
    );
    expect(screen.getByRole("status", { hidden: true })).toHaveAttribute("data-state", "dismissed");

    // New notification arrives -> banner re-appears
    rerender(
      <TopNotificationBanner
        unreadCount={2}
        latestUnreadId="n-2"
        latestUnreadTitle="Umbreon VMAX dropped"
        pathname="/collection"
      />
    );
    expect(screen.getByRole("status")).toHaveAttribute("data-state", "unread");
    expect(screen.getByText("2 unread notifications")).toBeInTheDocument();
  });

  it("shows Mark all read button on /notifications when unread notifications exist", async () => {
    const onMarkAllRead = vi.fn(async () => {});
    render(
      <TopNotificationBanner
        unreadCount={2}
        latestUnreadId="n-2"
        pathname="/notifications"
        onMarkAllRead={onMarkAllRead}
      />
    );

    const btn = screen.getByRole("button", { name: "Mark all read" });
    fireEvent.click(btn);
    await waitFor(() => expect(onMarkAllRead).toHaveBeenCalledTimes(1));
  });
});
