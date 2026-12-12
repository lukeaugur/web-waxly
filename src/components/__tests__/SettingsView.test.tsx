import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SettingsView } from "../SettingsView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

describe("SettingsView", () => {
  it("renders clean Pricing, AI Scanner, and Alerts tabs without liquidation fee inputs", () => {
    render(
      <SettingsView
        initialSettings={{
          thecardapi_api_key: { configured: true, masked: "tca_••••1234", source: "db" },
          tradingcardapi_api_key: { configured: false, masked: "", source: "none" },
          justtcg_api_key: { configured: false, masked: "", source: "none" },
          compsniper_api_key: { configured: false, masked: "", source: "none" },
          gemrate_api_key: { configured: false, masked: "", source: "none" },
          serper_api_key: { configured: false, masked: "", source: "none" },
          gemini_api_key: { configured: false, masked: "", source: "none" },
          openai_api_key: { configured: false, masked: "", source: "none" },
          vision_ai_provider: "none",
          vision_ai_api_key: { configured: false, masked: "", source: "none" },
          vision_ai_model: "",
          vision_ai_base_url: "",
          thecardapi_platform: "all",
          auto_price_snapshot: "true",
          daily_price_sync_enabled: "true",
          notify_weekly_digest_enabled: "true",
          notify_price_pop_percent: "25",
          notify_price_drop_percent: "15",
          notify_stale_days: "30",
          notify_discord_webhook_url: "",
          notify_ntfy_topic_url: "",
          notify_pushover_user_key: { configured: false, masked: "", source: "none" },
          notify_pushover_api_token: { configured: false, masked: "", source: "none" },
          last_price_sync_at: "",
          last_price_sync_summary: "",
          enabled_categories: "",
          custom_categories: "",
        }}
      />
    );

    expect(screen.getByRole("heading", { name: "Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Pricing" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "AI Scanner" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Alerts" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Net Liquidation Fee Percent")).not.toBeInTheDocument();
    expect(screen.getByText(/Built-In Free Sources Active/i)).toBeInTheDocument();

    const cardApiPill = screen.getByRole("button", { name: "The Card API" });
    fireEvent.click(cardApiPill);
    expect(cardApiPill).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Configured \(tca_••••1234\)/)).toBeInTheDocument();
  });

  it("opens Games tab with Step 1 banner and hides non-setup nav links when needsSetup is true", () => {
    render(
      <SettingsView
        needsSetup
        initialSettings={{
          thecardapi_api_key: { configured: false, masked: "", source: "none" },
          tradingcardapi_api_key: { configured: false, masked: "", source: "none" },
          justtcg_api_key: { configured: false, masked: "", source: "none" },
          compsniper_api_key: { configured: false, masked: "", source: "none" },
          gemrate_api_key: { configured: false, masked: "", source: "none" },
          serper_api_key: { configured: false, masked: "", source: "none" },
          gemini_api_key: { configured: false, masked: "", source: "none" },
          openai_api_key: { configured: false, masked: "", source: "none" },
          vision_ai_provider: "none",
          vision_ai_api_key: { configured: false, masked: "", source: "none" },
          vision_ai_model: "",
          vision_ai_base_url: "",
          thecardapi_platform: "all",
          auto_price_snapshot: "true",
          daily_price_sync_enabled: "true",
          notify_weekly_digest_enabled: "true",
          notify_price_pop_percent: "25",
          notify_price_drop_percent: "15",
          notify_stale_days: "30",
          notify_discord_webhook_url: "",
          notify_ntfy_topic_url: "",
          notify_pushover_user_key: { configured: false, masked: "", source: "none" },
          notify_pushover_api_token: { configured: false, masked: "", source: "none" },
          last_price_sync_at: "",
          last_price_sync_summary: "",
          enabled_categories: "",
          custom_categories: "",
        }}
      />
    );

    expect(screen.getByText(/Step 1:/i)).toBeInTheDocument();
    expect(screen.getByText(/Active Card Games & Sports/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add Card/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Collection" })).not.toBeInTheDocument();
  });
});
