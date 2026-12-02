import { test } from 'node:test';
import assert from 'node:assert/strict';

import { existsApp, readApp, releaseCheck, verdict } from '../scripts/release-check.mjs';

/** This checkout with a few files changed in memory. */
const withFiles = (changed) => ({ read: (path) => (path in changed ? changed[path] : readApp(path)), exists: existsApp });
const conf = () => JSON.parse(readApp('src-tauri/tauri.conf.json'));
const lineOf = (lines, start) => lines.find((line) => line.name.startsWith(start));

test('this checkout: the code is ready, and only the operator\'s signing steps are left', () => {
  const lines = releaseCheck();
  assert.deepEqual(lines.filter((line) => line.ok === false), [], 'nothing failed');
  assert.deepEqual(
    lines.filter((line) => line.ok === 'owner').map((line) => line.name),
    ['Windows: the code-signing certificate', 'macOS: Developer ID and the hardened runtime', 'macOS: notarisation', 'updates (only for a build with them): the update key'],
  );
  assert.equal(verdict(lines), 'owner');
  assert.equal(verdict(lines, true), 'fail', 'a signed release needs the operator\'s steps');
});

test('a version out of step anywhere fails the check', () => {
  const pkg = JSON.parse(readApp('package.json'));
  const lines = releaseCheck(withFiles({ 'package.json': JSON.stringify({ ...pkg, version: '0.1.1' }) }));
  assert.equal(lineOf(lines, 'one version').ok, false);
  assert.equal(verdict(lines), 'fail');
});

test('another start address, an open connect-src or a missing icon fails it', () => {
  const config = readApp('src-tauri/src/config.rs').replaceAll('https://rxn.gg/desk?desktop=1', 'https://example.com/desk');
  assert.equal(lineOf(releaseCheck(withFiles({ 'src-tauri/src/config.rs': config })), 'a release opens').ok, false);
  const open = conf();
  open.app.security.csp = open.app.security.csp.replace('connect-src https://rxn.gg', 'connect-src https://rxn.gg https://example.com');
  assert.equal(lineOf(releaseCheck(withFiles({ 'src-tauri/tauri.conf.json': JSON.stringify(open) })), 'the first screen').ok, false);
  const lines = releaseCheck({ read: readApp, exists: (path) => !path.endsWith('icon.icns') && existsApp(path) });
  assert.equal(lineOf(lines, 'icons').ok, false);
});

test('a signature with no timestamp server fails it: it would stop being valid when the certificate expires', () => {
  const none = conf();
  none.bundle.windows.timestampUrl = '';
  assert.equal(lineOf(releaseCheck(withFiles({ 'src-tauri/tauri.conf.json': JSON.stringify(none) })), 'Windows: a timestamp').ok, false);
});

test('with the operator\'s certificate, Developer ID and notarisation, the release is ready — the update key only for updates', () => {
  const signed = conf();
  signed.bundle.windows.certificateThumbprint = 'A'.repeat(40);
  const env = { APPLE_SIGNING_IDENTITY: 'Developer ID Application: RXN (TEAMID1234)', APPLE_ID: 'owner@example.com', APPLE_PASSWORD: 'app-password', APPLE_TEAM_ID: 'TEAMID1234' };
  const lines = releaseCheck({ ...withFiles({ 'src-tauri/tauri.conf.json': JSON.stringify(signed) }), env });
  assert.equal(verdict(lines, true), 'ready');
  assert.equal(lineOf(lines, 'updates').ok, 'owner', 'a release without updates needs no update key');
  // A thumbprint that is not one is not a certificate.
  signed.bundle.windows.certificateThumbprint = 'OWNER: put it here';
  assert.equal(lineOf(releaseCheck({ ...withFiles({ 'src-tauri/tauri.conf.json': JSON.stringify(signed) }), env }), 'Windows: the code').ok, 'owner');
});
