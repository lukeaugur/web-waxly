import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SettingsView } from "../SettingsView";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

describe("SettingsView", () => {
  it("renders API key configuration section and The Card API link", () => {
    render(
      <SettingsView
        initialSettings={{
          thecardapi_api_key: { configured: true, masked: "tca_••••1234", source: "db" },
          tradingcardapi_api_key: { configured: false, masked: "", source: "none" },
          justtcg_api_key: { configured: false, masked: "", source: "none" },
          gemini_api_key: { configured: false, masked: "", source: "none" },
          openai_api_key: { configured: false, masked: "", source: "none" },
          vision_ai_provider: "none",
          vision_ai_api_key: { configured: false, masked: "", source: "none" },
          vision_ai_model: "",
          vision_ai_base_url: "",
          thecardapi_platform: "all",
          custom_pricing_api_url: "",
          auto_price_snapshot: "true",
          daily_price_sync_enabled: "true",
          liquidation_fee_percent: "13.25",
          liquidation_shipping_cents: "150",
          notify_weekly_digest_enabled: "true",
          notify_price_pop_percent: "25",
          notify_price_drop_percent: "15",
          notify_stale_days: "30",
          last_price_sync_at: "",
          last_price_sync_summary: "",
        }}
      />
    );

    expect(screen.getByRole("heading", { name: "Configuration" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "API Keys" })).toBeInTheDocument();
    expect(screen.getByText(/Connected \(tca_••••1234\)/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Get API Key/i })).toHaveAttribute(
      "href",
      "https://www.thecardapi.com/pricing"
    );
    expect(screen.getByRole("link", { name: /Get JustTCG Key/i })).toHaveAttribute(
      "href",
      "https://justtcg.com/pricing"
    );
    expect(screen.getByLabelText("The Card API Key")).toBeInTheDocument();
    expect(screen.getByLabelText(/Custom Pricing Sidecar URL/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Trading Card API Key")).toBeInTheDocument();
    expect(screen.getByLabelText("JustTCG API Key")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Pricing & Fees/i }));
    expect(screen.getByRole("button", { name: /Sync All Cards Now/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Alerts & Notifications/i }));
    expect(screen.getByLabelText("Price Pop Alert Percent")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save Alert Settings/i })).toBeInTheDocument();
  });
});
