import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monitorOn } from './live.ts';
import { plainConnectPath } from './connect.ts';
import { deviceZone, zoneQuery } from './zone.ts';
import { flagsOf } from '../docs/facts.ts';
import { FEATURES, stateOf } from '../docs/features.ts';

/**
 * The Monitor to people: whether a deployment has it live and the plain link with the device's zone. The
 * words the wallet signs are the bot's own; the whole binding — the page, the wallet, the bot behind
 * `/api/telegram/connect`, the attacks a phishing page can try — is tested end to end on the autopilot's stand
 * (`lib/autopilot/monitor.test.mjs`).
 */

const TOKEN = `123456789:${'A'.repeat(35)}`;
const UPSTASH = 'https://stand.upstash.io';

test('the Monitor is live only switched on, with the bot, its store and the webhook’s secret', () => {
  const full = { RXN_MONITOR: 'on', TELEGRAM_BOT_TOKEN: TOKEN, KV_REST_API_URL: UPSTASH, KV_REST_API_TOKEN: 'stand', TELEGRAM_WEBHOOK_SECRET: 'hook-secret' };
  assert.equal(monitorOn({}), false);
  assert.equal(monitorOn(full), true);
  assert.equal(monitorOn({ ...full, RXN_MONITOR: ' on ' }), true, 'the bot reads it trimmed');
  for (const word of ['', 'off', 'true', '1', 'ON']) assert.equal(monitorOn({ ...full, RXN_MONITOR: word }), false, word);
  assert.equal(monitorOn({ ...full, TELEGRAM_BOT_TOKEN: '' }), false, 'no bot');
  assert.equal(monitorOn({ ...full, TELEGRAM_BOT_TOKEN: 'not-a-token' }), false, 'not a BotFather token');
  assert.equal(monitorOn({ ...full, KV_REST_API_URL: '' }), false, 'no store');
  assert.equal(monitorOn({ ...full, KV_REST_API_URL: '', UPSTASH_REDIS_REST_URL: UPSTASH }), true, 'Upstash by its own names');
  // Without the webhook's secret Start in Telegram says nothing (the webhook is 503): no card that signs and cannot link.
  assert.equal(monitorOn({ ...full, TELEGRAM_WEBHOOK_SECRET: '' }), false, 'no webhook');
  assert.equal(monitorOn({ ...full, TELEGRAM_WEBHOOK_SECRET: '   ' }), false, 'a blank secret');
  // rxn.gg/docs says the same: the Monitor and the Telegram bot are early access only where the Monitor is live.
  for (const id of ['monitor', 'telegram']) {
    const feature = FEATURES.find((f) => f.id === id);
    assert.equal(stateOf(feature, flagsOf({})), 'building', id);
    assert.equal(stateOf(feature, flagsOf(full)), 'early', id);
  }
});

test('without a wallet in the browser, the plain link carries the device’s zone', () => {
  const address = '0x4B118f6e1d1b19437d8f07074684a3cB2b2B0ea7';
  assert.equal(plainConnectPath(address, 'Asia/Tokyo'), '/api/telegram/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7&tz=Asia/Tokyo');
  assert.equal(plainConnectPath(address, null), '/api/telegram/connect?address=0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7');
  assert.equal(plainConnectPath('0x12', 'Asia/Tokyo'), null);
  assert.equal(zoneQuery('Not/AZone'), '');
  assert.equal(deviceZone(), Intl.DateTimeFormat().resolvedOptions().timeZone);
});
