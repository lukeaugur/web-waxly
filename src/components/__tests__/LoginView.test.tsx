import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoginView } from "@/components/LoginView";
import { ThemeProvider } from "@/components/ThemeProvider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/authClient", () => ({
  authClient: {
    signIn: {
      social: vi.fn(async () => ({ data: {}, error: null })),
      email: vi.fn(async () => ({ data: {}, error: null })),
    },
    signUp: {
      email: vi.fn(async () => ({ data: {}, error: null })),
    },
  },
}));

describe("LoginView", () => {
  it("renders Google sign-in button, email/password form, and test user fill button", () => {
    render(
      <ThemeProvider>
        <LoginView googleEnabled showDevTestHint />
      </ThemeProvider>,
    );

    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeEnabled();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Fill Test User" }));
    expect(screen.getByLabelText("Email")).toHaveValue("test@waxly.local");
  });
});
