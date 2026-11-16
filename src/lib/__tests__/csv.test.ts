import { describe, expect, it } from "vitest";
import { parseCardsCsv } from "../csv";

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
      "pokémon,Pikachu,10.00",
      "football,Patrick Mahomes,420.00",
    ].join("\n");

    const result = parseCardsCsv(csv);
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(2);
  });
});
