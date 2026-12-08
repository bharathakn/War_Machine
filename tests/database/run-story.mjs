import assert from "node:assert/strict";
import { story } from "./story.mjs";
const result = await story({print:false});
try {
  assert.deepEqual(result.shares,[201250n,258750n]);
  assert.equal(result.u.pool,16710000n);
  assert.equal((await result.owner.query("select * from app.integrity_problems()")).rowCount,0);
  console.log("Worked example reconciled to ₹1,67,100.");
} finally {await result.d.end(); await result.owner.end();}
