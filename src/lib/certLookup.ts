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

export async function lookupSlabCert(params: {
  certNumber: string;
  company?: string;
  psaApiToken?: string;
  fetchFn?: typeof fetch;
}): Promise<CertLookupResult> {
  const certNumber = params.certNumber.trim();
  const company = (params.company || "PSA").toUpperCase();
  const verifyUrl = buildCertVerifyUrl(certNumber, company);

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
