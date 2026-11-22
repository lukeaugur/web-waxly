import { describe, expect, it } from "vitest";
import { isAuthorizedApiRequest, WAXLY_AUTH_COOKIE } from "../auth";

describe("Optional API access token guard", () => {
  it("allows all requests when WAXLY_ACCESS_TOKEN is unset", () => {
    const headers = new Headers();
    expect(isAuthorizedApiRequest(headers, "")).toBe(true);
    expect(isAuthorizedApiRequest(headers, undefined)).toBe(true);
  });

  it("enforces Bearer, x-waxly-token, or waxly_token cookie when configured", () => {
    expect(isAuthorizedApiRequest(new Headers(), "secret-123")).toBe(false);
    expect(
      isAuthorizedApiRequest(new Headers({ authorization: "Bearer wrong" }), "secret-123")
    ).toBe(false);
    expect(
      isAuthorizedApiRequest(new Headers({ authorization: "Bearer secret-123" }), "secret-123")
    ).toBe(true);
    expect(
      isAuthorizedApiRequest(new Headers({ "x-waxly-token": "secret-123" }), "secret-123")
    ).toBe(true);
    expect(
      isAuthorizedApiRequest(
        new Headers({ cookie: `other=1; ${WAXLY_AUTH_COOKIE}=secret-123` }),
        "secret-123"
      )
    ).toBe(true);
  });
});
