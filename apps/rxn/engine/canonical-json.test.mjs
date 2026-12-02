/**
 * Canonical JSON by RFC 8785 (JCS): the RFC's own vectors — its sorting example (§3.2.3), its serialization example
 * (§3.2.4) and the number samples of its Appendix B, each given as the IEEE 754 bits — and what it refuses.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { canonicalize, canonicalJson } from "./canonical-json.ts";

test("RFC 8785 §3.2.3: keys sorted by UTF-16 code units — «1» after «\\r», not first", () => {
  const value = JSON.parse('{"\\u20ac":"Euro Sign","\\r":"Carriage Return","\\ufb33":"Hebrew Letter Dalet With Dagesh","1":"One","\\ud83d\\ude00":"Emoji: Grinning Face","\\u0080":"Control","\\u00f6":"Latin Small Letter O With Diaeresis"}');
  /* The RFC's order: U+000D, «1», U+0080, «ö», «€», «😀» (a surrogate pair, D83D), U+FB33. */
  const order = ["\r", "1", "\u0080", "ö", "€", "😀", "דּ"];
  assert.equal(canonicalJson(value), `{${order.map((key) => `${JSON.stringify(key)}:${JSON.stringify(value[key])}`).join(",")}}`);
  assert.equal(canonicalJson({ b: 1, 10: 2, a: 3, 2: 4 }), '{"10":2,"2":4,"a":3,"b":1}');
  assert.deepEqual(canonicalize({ b: [1, { d: 2, c: undefined }], a: -0 }), { a: 0, b: [1, { d: 2 }] });
});

test("RFC 8785 §3.2.4: the serialization example, byte for byte", () => {
  const input = '{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001],"string":"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/","literals":[null,true,false]}';
  const expected = '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}';
  assert.equal(canonicalJson(JSON.parse(input)), expected);
  assert.equal(Buffer.from(canonicalJson(JSON.parse(input)), "utf8").toString("hex").slice(0, 32), Buffer.from(expected, "utf8").toString("hex").slice(0, 32));
});

/** Appendix B: IEEE 754 bits → the canonical number. */
const NUMBERS = [
  ["0000000000000000", "0"],
  ["8000000000000000", "0"],
  ["0000000000000001", "5e-324"],
  ["8000000000000001", "-5e-324"],
  ["7fefffffffffffff", "1.7976931348623157e+308"],
  ["ffefffffffffffff", "-1.7976931348623157e+308"],
  ["4340000000000000", "9007199254740992"],
  ["c340000000000000", "-9007199254740992"],
  ["4430000000000000", "295147905179352830000"],
  ["44b52d02c7e14af5", "9.999999999999997e+22"],
  ["44b52d02c7e14af6", "1e+23"],
  ["44b52d02c7e14af7", "1.0000000000000001e+23"],
  ["444b1ae4d6e2ef4e", "999999999999999700000"],
  ["444b1ae4d6e2ef4f", "999999999999999900000"],
  ["444b1ae4d6e2ef50", "1e+21"],
  ["3eb0c6f7a0b5ed8c", "9.999999999999997e-7"],
  ["3eb0c6f7a0b5ed8d", "0.000001"],
  ["41b3de4355555553", "333333333.3333332"],
  ["41b3de4355555554", "333333333.33333325"],
  ["41b3de4355555555", "333333333.3333333"],
  ["41b3de4355555556", "333333333.3333334"],
  ["41b3de4355555557", "333333333.33333343"],
  ["becbf647612f3696", "-0.0000033333333333333333"],
  ["43143ff3c1cb0959", "1424953923781206.2"],
];

test("RFC 8785 Appendix B: every number sample, from its IEEE 754 bits", () => {
  for (const [bits, expected] of NUMBERS) {
    const value = Buffer.from(bits, "hex").readDoubleBE(0);
    assert.equal(canonicalJson(value), expected, bits);
    assert.equal(canonicalJson([value]), `[${expected}]`, bits);
  }
});

test("refused: NaN and the infinities (Appendix B's last samples), a lone surrogate, undefined where JSON has no room for it", () => {
  for (const bits of ["7fffffffffffffff", "7ff0000000000000", "fff0000000000000"]) assert.throws(() => canonicalJson(Buffer.from(bits, "hex").readDoubleBE(0)), TypeError, bits);
  assert.throws(() => canonicalJson("\ud800"), TypeError);
  assert.throws(() => canonicalJson({ ["\udc00"]: 1 }), TypeError);
  assert.equal(canonicalJson("😀"), '"😀"', "a pair is one character");
  assert.throws(() => canonicalJson([1, undefined]), TypeError);
  assert.throws(() => canonicalJson(undefined), TypeError);
  assert.equal(canonicalJson({ a: undefined, b: [] }), '{"b":[]}');
});

test("refused: a Date, a Map, a Set, a class's instance — never written {} — while plain objects and Object.create(null) are taken", () => {
  for (const [value, name] of [[new Date(0), "Date"], [new Map([["a", 1]]), "Map"], [new Set([1]), "Set"], [new (class Point { x = 1; })(), "Point"], [/a/, "RegExp"], [new Uint8Array(2), "Uint8Array"]]) {
    assert.throws(() => canonicalJson(value), (error) => error instanceof TypeError && error.message.startsWith(`${name} is not canonical JSON`), name);
    assert.throws(() => canonicalJson({ at: [value] }), TypeError, `${name}, nested`);
  }
  /* Two different dates would otherwise hash the same: refused, not equal. */
  assert.throws(() => canonicalJson({ at: new Date(1) }), TypeError);
  const bare = Object.create(null);
  bare.b = 1;
  bare.a = 2;
  assert.equal(canonicalJson(bare), '{"a":2,"b":1}');
  assert.equal(canonicalJson({ at: new Date(0).toISOString() }), '{"at":"1970-01-01T00:00:00.000Z"}');
});
