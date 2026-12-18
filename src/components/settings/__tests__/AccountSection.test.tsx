import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountSection } from "../AccountSection";

const refreshMock = vi.fn();
const linkSocialMock = vi.fn();
const unlinkAccountMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

vi.mock("@/lib/authClient", () => ({
  authClient: {
    linkSocial: (...args: unknown[]) => linkSocialMock(...args),
    unlinkAccount: (...args: unknown[]) => unlinkAccountMock(...args),
  },
}));

describe("AccountSection", () => {
  beforeEach(() => {
    refreshMock.mockReset();
    linkSocialMock.mockReset();
    unlinkAccountMock.mockReset();
  });

  it("lets an email/password user connect their Google account while signed in", async () => {
    linkSocialMock.mockResolvedValue({ data: { url: "https://accounts.google.com" } });

    render(
      <AccountSection
        userName="Test Collector"
        userEmail="test@waxly.local"
        linkedAccounts={[{ id: "acc-cred", providerId: "credential" }]}
        googleEnabled
      />
    );

    expect(screen.getByText("Test Collector")).toBeInTheDocument();
    expect(screen.getByText("test@waxly.local")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Connect Google Account" }));

    await waitFor(() => {
      expect(linkSocialMock).toHaveBeenCalledWith({
        provider: "google",
        callbackURL: "/settings?tab=account",
      });
    });
  });

  it("lets a user with both credential and Google disconnect Google", async () => {
    unlinkAccountMock.mockResolvedValue({ data: { status: true } });

    render(
      <AccountSection
        userName="Test Collector"
        userEmail="test@waxly.local"
        linkedAccounts={[
          { id: "acc-cred", providerId: "credential" },
          { id: "acc-google", providerId: "google" },
        ]}
        googleEnabled
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));

    await waitFor(() => {
      expect(unlinkAccountMock).toHaveBeenCalledWith({ accountId: "acc-google" });
      expect(screen.getByText("Google account disconnected.")).toBeInTheDocument();
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
