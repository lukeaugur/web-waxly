import { describe, expect, it } from "vitest";
import { cardsToCsv, parseCardsCsv } from "../csv";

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
      "yugioh,Blue-Eyes White Dragon,10.00",
      "football,Patrick Mahomes,420.00",
    ].join("\n");

    const result = parseCardsCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(2);
  });

  it("supports pokémon/pkmn aliases and status round-trip", () => {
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
    expect(result.rows[1].card.status).toBe("in_deck");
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
});
