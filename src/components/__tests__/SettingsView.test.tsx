import { render, screen } from "@testing-library/react";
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
          gemini_api_key: { configured: false, masked: "", source: "none" },
          openai_api_key: { configured: false, masked: "", source: "none" },
          thecardapi_platform: "all",
          auto_price_snapshot: "true",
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
    expect(screen.getByLabelText("The Card API Key")).toBeInTheDocument();
  });
});
