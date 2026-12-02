import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

import { askCode, useAsks } from "./consent.ts";
import { hearCodes, verifyWithCodes } from "./mfa.ts";

/**
 * The second step's code against Privy's own check, stood in for by its client's loop as 0.80.0 runs it: it says once
 * that a code is needed, waits for each code, refuses a wrong one as `missing_or_invalid_mfa` before it waits for the
 * next, and after its fourth attempt refuses with `mfa_verification_max_attempts_reached` and listens no more. RXN's
 * window is counted: how many times it asked, and whether a question is still standing when Privy has stopped.
 */

class PrivyError extends Error {
  constructor(type, message) {
    super(message);
    this.type = type;
  }
}

/** Privy's `mfaPromises` and its `verifyMfa`, as its client's loop drives them: `right` is the one code it takes. */
function privy(right, attempts = 4) {
  const promises = Object.assign(new EventEmitter(), { rootPromise: { current: null }, submitPromise: { current: null } });
  const verify = async () => {
    for (let at = 0; at < attempts; at++) {
      if (at === 0) promises.emit("mfaRequired");
      else promises.submitPromise.current?.reject(new PrivyError("missing_or_invalid_mfa", "MFA verification failed, retry."));
      const code = await new Promise((resolve, reject) => {
        promises.rootPromise.current = { resolve, reject };
      });
      if (code.mfaCode === right) {
        promises.submitPromise.current?.resolve(undefined);
        return true;
      }
    }
    const error = new PrivyError("mfa_verification_max_attempts_reached", "Max MFA verification attempts reached");
    promises.submitPromise.current?.reject(error);
    throw error;
  };
  return { promises, verify };
}

/** RXN's window as the person meets it: each question answered with the next code typed; a question still open is counted. */
function window_(typed) {
  const seen = { asked: 0, open: 0, withdrawn: 0 };
  const ask = (wrong, signal) =>
    new Promise((resolve) => {
      seen.asked += 1;
      seen.open += 1;
      const close = (value, why) => {
        seen.open -= 1;
        if (why === "withdrawn") seen.withdrawn += 1;
        resolve(value);
      };
      if (seen.asked > typed.length) {
        // The person sees a code window and waits: it closes only if it is withdrawn.
        signal.addEventListener("abort", () => close(null, "withdrawn"), { once: true });
        return;
      }
      setTimeout(() => close(typed[seen.asked - 1], "typed"), 0);
    });
  return { ask, seen };
}

const submit = (code) => ({ mfaMethod: "totp", mfaCode: code, relyingParty: "rxn.gg" });
const declined = () => Object.assign(new Error("Declined."), { code: 4001 });

test("four wrong codes: Privy stops — and so does RXN's window: no fifth question, no window left standing, the action refused", async () => {
  const { promises, verify } = privy("123456");
  const { ask, seen } = window_(["111111", "222222", "333333", "444444", "123456"]);
  await assert.rejects(verifyWithCodes(promises, verify, ask, submit, declined), (error) => error.type === "mfa_verification_max_attempts_reached");
  assert.equal(seen.asked, 4, "asked four times, as Privy waited four times — never a fifth time into the void");
  assert.equal(seen.open, 0, "no code window is left on screen");
  assert.equal(promises.listenerCount("mfaRequired"), 0);
});

test("a wrong code, then the right one: passed — the window asked twice and closed", async () => {
  const { promises, verify } = privy("123456");
  const { ask, seen } = window_(["999999", "123456"]);
  await verifyWithCodes(promises, verify, ask, submit, declined);
  assert.deepEqual([seen.asked, seen.open], [2, 0]);
});

test("Privy gives up while the code is still asked (its own time ran out): the question is withdrawn, not left dead", async () => {
  const promises = Object.assign(new EventEmitter(), { rootPromise: { current: null }, submitPromise: { current: null } });
  const verify = async () => {
    promises.emit("mfaRequired");
    await new Promise((resolve) => setTimeout(resolve, 5));
    throw new PrivyError("mfa_timeout", "Timed out waiting for MFA code");
  };
  const { ask, seen } = window_([]);
  await assert.rejects(verifyWithCodes(promises, verify, ask, submit, declined));
  assert.deepEqual([seen.asked, seen.open, seen.withdrawn], [1, 0, 1]);
});

test("the person closes the window: Privy is told no, and nothing is asked again", async () => {
  const { promises, verify } = privy("123456");
  const { ask, seen } = window_([null]);
  await assert.rejects(verifyWithCodes(promises, verify, ask, submit, declined), (error) => error.code === 4001);
  assert.deepEqual([seen.asked, seen.open], [1, 0]);
});

test("RXN's own window: a code question withdrawn closes where it stands and answers «no code»; one withdrawn while it waits is never shown", async () => {
  const gone = new AbortController();
  const asked = askCode("second", null, false, gone.signal);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(useAsks.getState().asked?.kind, "code", "on screen");
  gone.abort();
  assert.equal(await asked, null);
  assert.equal(useAsks.getState().asked, null, "closed");
  const early = new AbortController();
  early.abort();
  assert.equal(await askCode("second", null, true, early.signal), null);
  assert.equal(useAsks.getState().asked, null, "never shown");
});

/** Privy's frame holding a signature until a code comes, as its client's loop runs it: no check of RXN's own behind it. */
function frameAsks(promises, right, attempts = 4) {
  return (async () => {
    for (let at = 0; at < attempts; at++) {
      if (at === 0) promises.emit("mfaRequired");
      else promises.submitPromise.current?.reject(new PrivyError("missing_or_invalid_mfa", "MFA verification failed, retry."));
      const code = await new Promise((resolve, reject) => {
        promises.rootPromise.current = { resolve, reject };
      });
      if (code.mfaCode === right) {
        promises.submitPromise.current?.resolve(undefined);
        return "signed";
      }
    }
    promises.submitPromise.current?.reject(new PrivyError("mfa_verification_max_attempts_reached", "Max MFA verification attempts reached"));
    return "refused";
  })();
}

test("Privy's frame asks on its own: RXN's window hears it, a wrong code is said, the right one lets the signature go", async () => {
  const { promises } = privy("123456");
  const { ask, seen } = window_(["000000", "123456"]);
  const stop = hearCodes(promises, ask, submit, declined);
  assert.equal(await frameAsks(promises, "123456"), "signed");
  stop();
  assert.deepEqual([seen.asked, seen.open], [2, 0]);
});

test("while RXN's own check is answering, the frame's listener stands aside — one question, not two", async () => {
  const { promises, verify } = privy("123456");
  const { ask, seen } = window_(["123456"]);
  const stop = hearCodes(promises, ask, submit, declined);
  await verifyWithCodes(promises, verify, ask, submit, declined);
  stop();
  assert.deepEqual([seen.asked, seen.open], [1, 0]);
});

test("Privy stops waiting for the frame's code: the window is withdrawn, not left standing", async () => {
  const { promises } = privy("123456");
  const { ask, seen } = window_([]);
  const stop = hearCodes(promises, ask, submit, declined, 30);
  promises.emit("mfaRequired");
  await new Promise((resolve) => setTimeout(resolve, 80));
  stop();
  assert.deepEqual([seen.asked, seen.open, seen.withdrawn], [1, 0, 1]);
});

test("one press, one code: Privy saying again that it waits while its code is asked opens no second window", async () => {
  const { promises } = privy("123456");
  const { ask, seen } = window_(["123456"]);
  const stop = hearCodes(promises, ask, submit, declined);
  const signed = frameAsks(promises, "123456");
  // The frame says it again before the person typed — a retry of the same signature, a second signature of the same press.
  promises.emit("mfaRequired");
  promises.emit("mfaRequired");
  assert.equal(await signed, "signed");
  await new Promise((resolve) => setTimeout(resolve, 5));
  stop();
  assert.deepEqual([seen.asked, seen.open], [1, 0], "one question for one press");
});

test("a code Privy's frame took is said to the page — the same press's own key rides on it; a refused one is not", async () => {
  const right = privy("123456");
  const passed = [];
  const typedRight = window_(["123456"]);
  const stop = hearCodes(right.promises, typedRight.ask, submit, declined, 300_000, () => passed.push("passed"));
  assert.equal(await frameAsks(right.promises, "123456"), "signed");
  await new Promise((resolve) => setTimeout(resolve, 0));
  stop();
  assert.deepEqual(passed, ["passed"]);

  const wrong = privy("123456");
  const typedWrong = window_(["111111", "222222", "333333", "444444"]);
  const stopWrong = hearCodes(wrong.promises, typedWrong.ask, submit, declined, 300_000, () => passed.push("again"));
  assert.equal(await frameAsks(wrong.promises, "123456"), "refused");
  await new Promise((resolve) => setTimeout(resolve, 0));
  stopWrong();
  assert.deepEqual(passed, ["passed"], "four wrong codes pass nothing");
});

test("RXN's window says what a code is for — the signature as it is shown, or the key — and nothing when nothing is known", async () => {
  const shown = { kind: "withdraw", amount: "25 USDC", to: "0x2222222222222222222222222222222222222222", detail: "through Relay", moves: true };
  const one = askCode("second", null, false, undefined, { kind: "sign", shown });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(useAsks.getState().asked?.purpose, { kind: "sign", shown });
  useAsks.getState().asked.answer(null);
  assert.equal(await one, null);
  const key = askCode("second", null, false, undefined, { kind: "key" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(useAsks.getState().asked?.purpose, { kind: "key" });
  useAsks.getState().asked.answer(null);
  await key;
  const bare = askCode("second", null, false);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(useAsks.getState().asked?.purpose, null);
  useAsks.getState().asked.answer(null);
  await bare;
});
