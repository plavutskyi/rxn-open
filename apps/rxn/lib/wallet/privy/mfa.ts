/**
 * Privy's own ask for the second step's code, answered in RXN's window. Privy's client says once that a code is needed
 * (`mfaRequired`), takes each code through `rootPromise` and answers each attempt through `submitPromise`: a wrong code
 * is refused as `missing_or_invalid_mfa` and the next one is asked; after its last attempt, or when it times out, it
 * refuses with anything else and listens no more. So does this: once Privy no longer listens, no code window is left
 * standing — the question is withdrawn and the action it was for is refused.
 *
 * Privy asks in two ways: when RXN itself has it check a code (`verifyWithCodes` — before money moves out, before a new
 * trading key, when Privy's API answers a signature with «MFA required»), and from its own frame, holding a signature
 * until a code comes (`hearCodes`). Both are answered by the same window, one question at a time.
 *
 * Pure: Privy's promises, the check itself and RXN's window come in. Relative imports only.
 */

type Settle = { resolve(value?: never): void; reject(error?: unknown): void };

/** What this needs of Privy's `mfaPromises`. */
export type MfaPromises = Readonly<{
  rootPromise: { current: Settle | null };
  submitPromise: { current: Settle | null };
  on(event: 'mfaRequired', listener: () => void): unknown;
  removeListener(event: 'mfaRequired', listener: () => void): unknown;
}>;

/** How Privy says one code was wrong and the next is waited for. */
const WRONG = 'missing_or_invalid_mfa';

/** How long Privy's client waits for a code once it has asked for one: its own five minutes. */
export const CODE_WAIT_MS = 300_000;

type AskCode = (wrong: boolean, signal: AbortSignal) => Promise<string | null>;
type Submit = (code: string) => unknown;

/** Checks of RXN's own running now: each answers its own asks, so the frame's listener stands aside. */
let checking = 0;

/**
 * One ask of Privy's answered: a code from RXN's window for each attempt, until Privy takes one (`passed`), the person
 * closes the window (`declined` — Privy is told no), Privy stops listening (`over`) or `signal` withdraws the question.
 */
async function answerCodes(promises: MfaPromises, askCode: AskCode, submit: Submit, declined: () => Error, signal: AbortSignal): Promise<'passed' | 'declined' | 'over' | 'withdrawn'> {
  for (let wrong = false; !signal.aborted; wrong = true) {
    const code = await askCode(wrong, signal);
    if (signal.aborted) return 'withdrawn';
    if (code === null) {
      promises.rootPromise.current?.reject(declined());
      return 'declined';
    }
    const attempt = new Promise<'passed' | 'wrong' | 'over'>((resolve) => {
      promises.submitPromise.current = { resolve: () => resolve('passed'), reject: (error) => resolve((error as { type?: unknown } | null)?.type === WRONG ? 'wrong' : 'over') };
    });
    promises.rootPromise.current?.resolve(submit(code) as never);
    const outcome = await attempt;
    if (outcome !== 'wrong') return outcome;
  }
  return 'withdrawn';
}

/**
 * Run Privy's check (`verify`), answering its asks for a code with RXN's window (`askCode`). Settles as the check does;
 * a window still asking when it settles is withdrawn.
 */
export async function verifyWithCodes(promises: MfaPromises, verify: () => Promise<unknown>, askCode: AskCode, submit: Submit, declined: () => Error): Promise<void> {
  const over = new AbortController();
  const heard = () => void answerCodes(promises, askCode, submit, declined, over.signal);
  checking += 1;
  promises.on('mfaRequired', heard);
  try {
    await verify();
  } finally {
    over.abort();
    checking -= 1;
    promises.removeListener('mfaRequired', heard);
  }
}

/**
 * Hear the asks Privy's frame makes on its own — a signature it holds until a code comes — and answer them in RXN's
 * window, as long as no check of RXN's own is answering already. One press asks one code: while one ask is being
 * answered, Privy saying again that it waits opens no second window (Privy keeps one ask at a time, and the window
 * standing answers it); and a code it took is said to the page (`passed`), so the same press's next signature of this
 * browser's own rides on it. The window is withdrawn when Privy stops waiting (its own five minutes) or stops
 * listening. Gives back what stops hearing.
 */
export function hearCodes(promises: MfaPromises, askCode: AskCode, submit: Submit, declined: () => Error, waitMs: number = CODE_WAIT_MS, passed: () => void = () => undefined): () => void {
  let answering = false;
  const heard = () => {
    if (checking > 0 || answering) return;
    answering = true;
    const over = new AbortController();
    const timer = setTimeout(() => over.abort(), waitMs);
    void answerCodes(promises, askCode, submit, declined, over.signal)
      .then((outcome) => {
        if (outcome === 'passed') passed();
      })
      .finally(() => {
        answering = false;
        clearTimeout(timer);
        over.abort();
      });
  };
  promises.on('mfaRequired', heard);
  return () => promises.removeListener('mfaRequired', heard);
}
