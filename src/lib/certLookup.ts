import { fetchWithTimeout } from "./http";

export interface CertLookupResult {
  certNumber: string;
  company: string;
  verifyUrl: string;
  matched: boolean;
  name?: string;
  setName?: string;
  cardNumber?: string;
  year?: number | null;
  gradeValue?: string;
  population?: number | null;
}

export function buildCertVerifyUrl(certNumber: string, company?: string): string {
  const cleanCert = encodeURIComponent(certNumber.trim());
  switch (company?.toUpperCase()) {
    case "CGC":
      return `https://www.cgccards.com/certlookup/${cleanCert}/`;
    case "BGS":
      return `https://www.beckett.com/grading/card-lookup?item_id=${cleanCert}`;
    case "SGC":
      return `https://www.gosgc.com/cert-code-lookup?cert=${cleanCert}`;
    case "PSA":
    default:
      return `https://www.psacard.com/cert/${cleanCert}`;
  }
}

interface PsaCertApiResponse {
  PSACert?: {
    CertNumber?: string;
    Year?: string;
    Brand?: string;
    CardNumber?: string;
    Subject?: string;
    CardGrade?: string;
    TotalPopulation?: number;
  };
}

interface GemRateCertResponse {
  subject?: string;
  player?: string;
  set?: string;
  cardNumber?: string;
  year?: number | string | null;
  grade?: string;
  population?: number;
}

async function lookupGemRateCert(params: {
  certNumber: string;
  company: string;
  verifyUrl: string;
  apiKey: string;
  fetchFn?: typeof fetch;
}): Promise<CertLookupResult | null> {
  try {
    const url = `https://api.gemrate.com/v1/cert/${encodeURIComponent(
      params.company.toLowerCase()
    )}/${encodeURIComponent(params.certNumber)}`;
    const res = await fetchWithTimeout(url, {
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        Accept: "application/json",
      },
      fetchFn: params.fetchFn,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as GemRateCertResponse;
    const name = (data.subject ?? data.player ?? "").trim();
    if (!name) return null;
    const parsedYear = data.year ? Number(data.year) : null;
    return {
      certNumber: params.certNumber,
      company: params.company,
      verifyUrl: params.verifyUrl,
      matched: true,
      name,
      setName: data.set?.trim() || undefined,
      cardNumber: data.cardNumber?.trim() || undefined,
      year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : null,
      gradeValue: data.grade?.trim() || undefined,
      population: typeof data.population === "number" ? data.population : null,
    };
  } catch {
    return null;
  }
}

export async function lookupSlabCert(params: {
  certNumber: string;
  company?: string;
  psaApiToken?: string;
  gemrateApiKey?: string;
  fetchFn?: typeof fetch;
}): Promise<CertLookupResult> {
  const certNumber = params.certNumber.trim();
  const company = (params.company || "PSA").toUpperCase();
  const verifyUrl = buildCertVerifyUrl(certNumber, company);

  const gemrateKey = params.gemrateApiKey?.trim() || process.env.GEMRATE_API_KEY?.trim() || "";
  if (gemrateKey) {
    const gemResult = await lookupGemRateCert({
      certNumber,
      company,
      verifyUrl,
      apiKey: gemrateKey,
      fetchFn: params.fetchFn,
    });
    if (gemResult) return gemResult;
  }

  const token = params.psaApiToken?.trim() || process.env.PSA_API_TOKEN?.trim() || "";
  if (company !== "PSA" || !token) {
    return { certNumber, company, verifyUrl, matched: false };
  }

  try {
    const res = await fetchWithTimeout(
      `https://api.psacard.com/publicapi/cert/GetByCertNumber/${encodeURIComponent(certNumber)}`,
      {
        headers: {
          Authorization: `bearer ${token}`,
          Accept: "application/json",
        },
        fetchFn: params.fetchFn,
      }
    );
    if (!res.ok) {
      return { certNumber, company, verifyUrl, matched: false };
    }

    const data = (await res.json()) as PsaCertApiResponse;
    const cert = data.PSACert;
    if (!cert || !cert.Subject) {
      return { certNumber, company, verifyUrl, matched: false };
    }

    const parsedYear = cert.Year ? Number(cert.Year) : null;
    const gradeMatch = cert.CardGrade?.match(/(\d{1,2}(?:\.\d)?)/);

    return {
      certNumber,
      company: "PSA",
      verifyUrl,
      matched: true,
      name: cert.Subject.trim(),
      setName: cert.Brand?.trim() || undefined,
      cardNumber: cert.CardNumber?.trim() || undefined,
      year: parsedYear && Number.isFinite(parsedYear) ? parsedYear : null,
      gradeValue: gradeMatch ? gradeMatch[1] : cert.CardGrade?.trim(),
      population: typeof cert.TotalPopulation === "number" ? cert.TotalPopulation : null,
    };
  } catch {
    return { certNumber, company, verifyUrl, matched: false };
  }
}
