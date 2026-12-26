import { describe, expect, it } from "vitest";
import {
  cardsToCsv,
  escapeCsvCell,
  inspectCsvPreview,
  parseCardsCsv,
  suggestCsvColumnMappings,
} from "../csv";

describe("parseCardsCsv", () => {
  it("parses valid MTG and Sports rows with quoted fields", () => {
    const csv = [
      "category,name,set_name,card_number,year,condition,quantity,cost_basis,market_value,player,team,is_rookie,finish",
      'mtg,"Sheoldred, the Apocalypse",Dominaria United,107,2022,NM,2,$55.00,$78.00,,,,foil',
      "baseball,Shohei Ohtani,Topps Update,US1,2018,GRADED,1,180.00,295.00,Shohei Ohtani,Los Angeles Angels,true,",
    ].join("\n");

    const result = parseCardsCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.rows).toHaveLength(2);

    expect(result.rows[0].card.category).toBe("mtg");
    expect(result.rows[0].card.name).toBe("Sheoldred, the Apocalypse");
    expect(result.rows[0].card.costBasisCents).toBe(5500);
    expect(result.rows[0].card.attributes).toEqual({ finish: "foil" });

    expect(result.rows[1].card.category).toBe("baseball");
    expect(result.rows[1].card.attributes).toEqual({
      player: "Shohei Ohtani",
      team: "Los Angeles Angels",
      isRookie: true,
    });
  });

  it("reports line-level errors without crashing valid rows", () => {
    const csv = [
      "category,name,cost_basis",
      "invalid!cat,Blue-Eyes White Dragon,10.00",
      "football,Patrick Mahomes,420.00",
    ].join("\n");

    const result = parseCardsCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(2);
  });

  it("supports pokémon/pkmn aliases and maps legacy In Deck status to vaulted", () => {
    const csv = [
      "category,name,status,finish",
      "pokémon,Pikachu,for_trade,foil",
      "pkmn,Charizard,In Deck,nonfoil",
    ].join("\n");

    const result = parseCardsCsv(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].card.category).toBe("pokemon");
    expect(result.rows[0].card.status).toBe("for_trade");
    expect(result.rows[1].card.category).toBe("pokemon");
    expect(result.rows[1].card.status).toBe("vaulted");
  });

  it("exports cards to CSV and round-trips cleanly", () => {
    const exported = cardsToCsv(
      [
        {
          category: "mtg",
          name: "Sheoldred, the Apocalypse",
          setName: "Dominaria United",
          cardNumber: "107",
          year: 2022,
          condition: "NM",
          status: "listed",
          quantity: 2,
          costBasisCents: 5500,
          marketValueCents: 7800,
          collectionId: "col-1",
          attributes: JSON.stringify({ finish: "foil" }),
          notes: "Commander",
        },
      ],
      { "col-1": "Main Binder" }
    );

    const parsed = parseCardsCsv(exported);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].collectionName).toBe("Main Binder");
    expect(parsed.rows[0].card.status).toBe("listed");
    expect(parsed.rows[0].card.marketValueCents).toBe(7800);
  });

  it("auto-suggests and applies custom column mappings on import and export", () => {
    const rawCsv = [
      "Game,Card Title,Edition,Qty,Paid,Current Price,Extra Junk",
      "mtg,Black Lotus,Alpha,1,$5000.00,$12000.00,ignore me",
    ].join("\n");

    const preview = inspectCsvPreview(rawCsv);
    expect(preview.headers).toContain("Card Title");
    expect(preview.sampleValues["Card Title"]).toBe("Black Lotus");

    const suggested = suggestCsvColumnMappings(preview.headers);
    expect(suggested["Game"]).toBe("category");
    expect(suggested["Card Title"]).toBe("name");
    expect(suggested["Edition"]).toBe("set_name");
    expect(suggested["Qty"]).toBe("quantity");
    expect(suggested["Paid"]).toBe("cost_basis");
    expect(suggested["Current Price"]).toBe("market_value");
    expect(suggested["Extra Junk"]).toBe("");

    const parsed = parseCardsCsv(rawCsv, suggested);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].card.name).toBe("Black Lotus");
    expect(parsed.rows[0].card.setName).toBe("Alpha");
    expect(parsed.rows[0].card.costBasisCents).toBe(500000);
    expect(parsed.rows[0].card.marketValueCents).toBe(1200000);

    const customExport = cardsToCsv(
      [
        {
          category: "mtg",
          name: "Black Lotus",
          setName: "Alpha",
          cardNumber: "232",
          year: 1993,
          condition: "MP",
          status: "vaulted",
          quantity: 1,
          costBasisCents: 500000,
          marketValueCents: 1200000,
          collectionId: null,
          attributes: "{}",
          notes: "",
        },
      ],
      {},
      [
        { key: "name", header: "Card Title" },
        { key: "market_value", header: "Price USD" },
      ]
    );
    expect(customExport).toBe("Card Title,Price USD\nBlack Lotus,12000.00");
  });

  it("normalizes flexible condition/category aliases while rejecting invalid quantity/year junk", () => {
    const csv = [
      "Sport,Title,Cond,Qty,Yr",
      "nba,Victor Wembanyama,Near Mint,2,2023",
      "mlb,Shohei Ohtani,PSA 10,1,2018",
      "mtg,Bad Qty,NM,abc,1993",
      "mtg,Bad Year,NM,1,notayear",
    ].join("\n");

    const result = parseCardsCsv(csv, [
      { sourceHeader: "Sport", targetField: "category" },
      { sourceHeader: "Title", targetField: "name" },
      { sourceHeader: "Cond", targetField: "condition" },
      { sourceHeader: "Qty", targetField: "quantity" },
      { sourceHeader: "Yr", targetField: "year" },
    ]);

    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].card.category).toBe("basketball");
    expect(result.rows[0].card.condition).toBe("NM");
    expect(result.rows[0].card.quantity).toBe(2);
    expect(result.rows[1].card.category).toBe("baseball");
    expect(result.rows[1].card.condition).toBe("GRADED");

    expect(result.errors).toHaveLength(2);
    expect(result.errors[0].line).toBe(4);
    expect(result.errors[1].line).toBe(5);
  });

  it("neutralizes spreadsheet formula prefixes in strings without altering negative numbers", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+cmd|calc")).toBe("'+cmd|calc");
    expect(escapeCsvCell("@HYPERLINK")).toBe("'@HYPERLINK");
    expect(escapeCsvCell("-12.50")).toBe("-12.50");
    expect(escapeCsvCell(-12.5)).toBe("-12.5");
  });
});
