import { afterEach, describe, expect, it } from "vitest";
import type http from "node:http";
import type { AddressInfo } from "node:net";
import { openPricerDb } from "../db.js";
import { createPricerServer } from "../server.js";

describe("waxly-pricer HTTP server", () => {
  const servers: http.Server[] = [];
  const dbs: Array<{ close: () => void }> = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const s = servers.pop();
      await new Promise<void>((resolve) => (s ? s.close(() => resolve()) : resolve()));
    }
    while (dbs.length > 0) {
      dbs.pop()?.close();
    }
  });

  async function startTestServer() {
    const db = openPricerDb(":memory:");
    dbs.push(db);
    const server = createPricerServer(db);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  it("serves /health, /v1/imports/csv, /v1/market/sales, /v1/market/history, /v1/cache, and 400/404", async () => {
    const baseUrl = await startTestServer();

    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; service: string };
    expect(health.ok).toBe(true);
    expect(health.service).toBe("waxly-pricer");

    const badSales = await fetch(`${baseUrl}/v1/market/sales`);
    expect(badSales.status).toBe(400);

    const csvRes = await fetch(`${baseUrl}/v1/imports/csv`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "test.csv",
        csv: "title,price\n2024 Topps Chrome Paul Skenes #150,42.50",
      }),
    });
    expect(csvRes.status).toBe(201);

    const salesRes = await fetch(
      `${baseUrl}/v1/market/sales?q=${encodeURIComponent("2024 Topps Chrome Paul Skenes #150")}`
    );
    expect(salesRes.status).toBe(200);
    const sales = (await salesRes.json()) as { source: string; sales: Array<{ price_cents: number }> };
    expect(sales.source).toBe("csv-index");
    expect(sales.sales[0]?.price_cents).toBe(4250);

    const historyRes = await fetch(
      `${baseUrl}/v1/market/history?q=${encodeURIComponent("2024 Topps Chrome Paul Skenes #150")}`
    );
    expect(historyRes.status).toBe(200);

    const clearRes = await fetch(`${baseUrl}/v1/cache`, { method: "DELETE" });
    expect(clearRes.status).toBe(200);

    const notFoundRes = await fetch(`${baseUrl}/v1/unknown`);
    expect(notFoundRes.status).toBe(404);
  });
});
