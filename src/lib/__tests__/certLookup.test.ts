import { describe, expect, it, vi } from "vitest";
import { buildCertVerifyUrl, lookupSlabCert } from "../certLookup";
import { parseSlabBarcode } from "../scanner";

describe("parseSlabBarcode", () => {
  it("parses numeric slab barcodes and PSA/CGC/BGS URLs", () => {
    expect(parseSlabBarcode("12345678")).toEqual({ certNumber: "12345678" });
    expect(parseSlabBarcode("https://www.psacard.com/cert/99887766")).toEqual({
      certNumber: "99887766",
      company: "PSA",
    });
    expect(parseSlabBarcode("https://www.cgccards.com/certlookup/4455667788/")).toEqual({
      certNumber: "4455667788",
      company: "CGC",
    });
    expect(parseSlabBarcode("not-a-cert")).toBeNull();
  });
});

describe("buildCertVerifyUrl", () => {
  it("builds verification URLs for grading companies", () => {
    expect(buildCertVerifyUrl("12345678", "PSA")).toBe("https://www.psacard.com/cert/12345678");
    expect(buildCertVerifyUrl("12345678", "CGC")).toBe(
      "https://www.cgccards.com/certlookup/12345678/"
    );
    expect(buildCertVerifyUrl("12345678", "BGS")).toBe(
      "https://www.beckett.com/grading/card-lookup?item_id=12345678"
    );
  });
});

describe("lookupSlabCert", () => {
  it("returns verifyUrl fallback when no PSA API token is set", async () => {
    const res = await lookupSlabCert({ certNumber: "12345678", company: "PSA", psaApiToken: "" });
    expect(res.matched).toBe(false);
    expect(res.verifyUrl).toBe("https://www.psacard.com/cert/12345678");
  });

  it("parses PSA Public API response when token is provided", async () => {
    const fetchFn = vi.fn(async () =>
      new Response(
        JSON.stringify({
          PSACert: {
            CertNumber: "12345678",
            Year: "2023",
            Brand: "TOPPS CHROME",
            CardNumber: "150",
            Subject: "VICTOR WEMBANYAMA",
            CardGrade: "GEM MT 10",
            TotalPopulation: 420,
          },
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const res = await lookupSlabCert({
      certNumber: "12345678",
      company: "PSA",
      psaApiToken: "test-token",
      fetchFn,
    });

    expect(res.matched).toBe(true);
    expect(res.name).toBe("VICTOR WEMBANYAMA");
    expect(res.setName).toBe("TOPPS CHROME");
    expect(res.cardNumber).toBe("150");
    expect(res.year).toBe(2023);
    expect(res.gradeValue).toBe("10");
    expect(res.population).toBe(420);
  });
});
