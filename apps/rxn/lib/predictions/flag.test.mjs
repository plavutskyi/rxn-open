import { test } from "node:test";
import assert from "node:assert/strict";

import { predictions2On, PREDICTIONS2_FLAG } from "./flag.ts";

// The clean Predictions tab's switch: on only when the deployment's word says on.

test("RXN_PREDICTIONS2: on by 1, true, yes or on in any case; off unset, empty or any other word", () => {
  assert.equal(PREDICTIONS2_FLAG, "RXN_PREDICTIONS2");
  for (const word of ["1", "true", "yes", "on", " ON ", "True"]) assert.equal(predictions2On({ RXN_PREDICTIONS2: word }), true, word);
  for (const word of [undefined, "", "0", "false", "no", "off", "trade", "2"]) assert.equal(predictions2On({ RXN_PREDICTIONS2: word }), false, String(word));
  assert.equal(predictions2On({}), false, "off wherever a deployment does not name it");
});
