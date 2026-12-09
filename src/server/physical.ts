import "server-only";
import type { Connection } from "./db";
import type { Payload } from "@/contracts/commands";
import type { Line, Recipe } from "@/domain/commands/recipes";

import { HttpError } from "./http";

export async function physicalQuantity(
  db: Connection,
  book: string,
  type: string,
  p: Payload,
  recipe: Recipe,
) {
  if (!p.asset) return;
  const {
    rows: [section],
  } = await db.query(
    "select type,quantity_unit from app.sections where book_id=$1 and id=$2",
    [book, p.asset],
  );
  if (!section || section.type !== "physical") {
    if (p.units) throw new HttpError(422, "QUANTITY_REQUIRES_PHYSICAL_SECTION");
    return;
  }
  const movement = recipe.lines.find((l) => l.account === "asset_cost");
  if (movement && section.quantity_unit && !p.units)
    throw new HttpError(422, "HOLDING_QUANTITY_REQUIRED");
  if (!p.units) return;
  if (!movement && type === "setup.opening_asset")
    throw new HttpError(422, "QUANTITY_REQUIRES_OPENING_COST");
  if (movement)
    movement.quantity = type === "asset.withdraw" ? "-" + p.units : p.units;
  const valuation = recipe.values?.[0];
  if (valuation) {
    if (!movement) {
      const {
        rows: [v],
      } = await db.query(
        "select coalesce(sum(l.quantity),0)=$3::numeric as matches from app.entry_lines l join app.entries e on e.id=l.entry_id where l.section_id=$1 and e.occurred_on<=$2",
        [p.asset, p.occurredOn, p.units],
      );
      if (!v.matches)
        throw new HttpError(422, "QUANTITY_DIFFERS_FROM_RECORDED_MOVEMENTS");
    }
    valuation.quantity = p.units;
  }
}
export async function checkQuantityHistory(
  db: Connection,
  effects: (Line & { occurred_on: string })[],
) {
  for (const section of new Set(
    effects.filter((l) => l.quantity).map((l) => l.section_id!),
  )) {
    const change = effects.filter(
      (l) => l.section_id === section && l.quantity,
    );
    const result = await db.query(
      `with changes as (
   select e.occurred_on, l.quantity from app.entry_lines l join app.entries e on e.id=l.entry_id where l.section_id=$1 and l.quantity is not null
   union all select v.occurred_on,v.quantity from jsonb_to_recordset($2) as v(occurred_on date,quantity numeric)
  ), daily as (select occurred_on,sum(quantity) as n from changes group by occurred_on)
  select 1 from (select sum(n) over(order by occurred_on) as total from daily) balances where total<0 limit 1`,
      [section, JSON.stringify(change)],
    );
    if (result.rowCount) throw new HttpError(422, "EXCEEDS_RECORDED_QUANTITY");
  }
}
