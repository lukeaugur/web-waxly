/**
 * Shared HTTP & domain contracts between `web-waxly` and `services/waxly-pricer`.
 */

export interface PricerSaleRecord {
  id: string;
  title: string;
  price_cents: number;
  currency: string;
  sold_at: string;
  platform: string;
  grade: string | null;
  listing_url: string | null;
  image_url?: string | null;
}

export interface PricerSalesResponse {
  query: string;
  cached: boolean;
  source: string;
  sales: PricerSaleRecord[];
}

export interface ParsedCardQuery {
  raw: string;
  normalized: string;
  year: string | null;
  cardNumber: string | null;
  grade: string | null;
  tokens: string[];
}
