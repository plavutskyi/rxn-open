/**
 * RXN for Android: the store app is a Trusted Web Activity — Chrome showing rxn.gg on the whole
 * screen, no browser bar, no web view. Chrome lets it go without the bar only when rxn.gg names the app in its Digital
 * Asset Links (`/.well-known/assetlinks.json`): the package and the SHA-256 fingerprint of the certificate it is signed
 * with. This module turns the deployment's configuration into that list and nothing else. The package named here
 * (`ANDROID_PACKAGE`) is the app's id as its own Android project builds it.
 *
 * - The fingerprint is a **public** fact about the operator's certificate (`keytool -list -v`, `apksigner verify
 *   --print-certs`), never the keystore or its passwords. The operator sets it on the Vercel project when the first signed
 *   APK exists; until then the list is **empty** — valid JSON that grants nothing, so the
 *   app shows a thin bar with the address (Chrome's sign of an unverified app) and nothing else changes.
 * - **Production trusts the release certificate only.** A debug certificate enters the list only from its own variable
 *   and only off production, so a build signed for testing can be verified on a preview deployment without ever
 *   entering production's trust.
 * - Pure: tested with a made-up environment.
 */

/** The app's identity on every phone and in the store: fixed for good once the store has it. */
export const ANDROID_PACKAGE = 'gg.rxn.app';

/** The deployment's variables — public facts, set on the Vercel project `rxn`. */
export const ANDROID_ENV = {
  /** Comma or space separated SHA-256 fingerprints of the release certificate (two only while a key is replaced). */
  release: 'RXN_ANDROID_CERT_SHA256',
  /** A test build's certificate; honoured only when the deployment is not production. */
  debug: 'RXN_ANDROID_DEBUG_CERT_SHA256',
} as const;

/** What the statement lets the app do: open rxn.gg's pages as its own — the one relation a Trusted Web Activity needs. */
export const ANDROID_RELATION = 'delegate_permission/common.handle_all_urls';

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export type AssetLinkStatement = Readonly<{
  relation: readonly string[];
  target: Readonly<{ namespace: 'android_app'; package_name: string; sha256_cert_fingerprints: readonly string[] }>;
}>;

/**
 * Fingerprints as they were written — `AB:CD:…`, `abcd…` or `SHA256: AB:CD:…` — normalised to upper-case hex in pairs
 * with colons; anything else is dropped, never guessed.
 */
export function parseFingerprints(value: string | undefined | null): readonly string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const raw of value.replace(/SHA-?256\s*:?/gi, ' ').split(/[\s,;]+/)) {
    const candidate = raw.trim().toUpperCase();
    if (!candidate) continue;
    const formatted = /^[0-9A-F]{64}$/.test(candidate) ? candidate.match(/.{2}/g)!.join(':') : candidate;
    if (FINGERPRINT.test(formatted)) seen.add(formatted);
  }
  return [...seen];
}

/** rxn.gg's statement list: one statement for the app with every certificate it may be signed with, or none. */
export function assetLinks(env: Readonly<Record<string, string | undefined>>, production: boolean): readonly AssetLinkStatement[] {
  const release = parseFingerprints(env[ANDROID_ENV.release]);
  const debug = production ? [] : parseFingerprints(env[ANDROID_ENV.debug]);
  const fingerprints = [...new Set([...release, ...debug])];
  if (fingerprints.length === 0) return [];
  return [{ relation: [ANDROID_RELATION], target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints } }];
}
