import assert from 'node:assert/strict';
import test from 'node:test';
import { deskHashOf, newDeskDeviceKey } from '../workspace/cloud-serve.ts';
import { memoryDeskStore } from '../workspace/cloud-store.ts';
import { telegramAlertGetRoute, telegramAlertPostRoute } from './telegram-serve.ts';

const OWNER = '0x000000000000000000000000000000000000beef';
const NOW = Date.UTC(2026, 10, 30, 14, 0, 0);

function makeFakeBotStore() {
  const chatsMap = new Map();
  const keysMap = new Map();
  const hitsMap = new Map();
  return {
    addChat(chat) {
      chatsMap.set(chat.chatId, chat);
    },
    async getKey(hash) {
      return keysMap.get(hash) ?? null;
    },
    async getChat(chatId) {
      return chatsMap.get(chatId) ?? null;
    },
    async chats() {
      return [...chatsMap.values()];
    },
    async hit(key, limit, windowMs, now) {
      const prev = (hitsMap.get(key) ?? []).filter((t) => now - t < windowMs);
      if (prev.length >= limit) {
        hitsMap.set(key, prev);
        return false;
      }
      prev.push(now);
      hitsMap.set(key, prev);
      return true;
    },
  };
}

test('telegramAlert routes verify X-Desk-Key, check link status, send HTML+button, and dedup repeat alerts', async () => {
  const deskStore = memoryDeskStore();
  const botStore = makeFakeBotStore();
  const deskKey = newDeskDeviceKey();
  await deskStore.open(deskHashOf(deskKey), OWNER);

  const sentMessages = [];
  const telegram = {
    async send(msg) {
      sentMessages.push(msg);
      return { kind: 'sent' };
    },
  };

  const deps = { on: true, deskStore, botStore, telegram, baseUrl: 'https://rxn.gg', now: NOW };

  const unauth = await telegramAlertGetRoute(deps, new Request('https://rxn.gg/api/movers/telegram-alert'));
  assert.equal(unauth.status, 401);

  const unlinked = await (
    await telegramAlertGetRoute(deps, new Request('https://rxn.gg/api/movers/telegram-alert', { headers: { 'x-desk-key': deskKey } }))
  ).json();
  assert.equal(unlinked.linked, false);

  botStore.addChat({ chatId: 777001, address: OWNER, zone: 'UTC' });

  const linked = await (
    await telegramAlertGetRoute(deps, new Request('https://rxn.gg/api/movers/telegram-alert', { headers: { 'x-desk-key': deskKey } }))
  ).json();
  assert.equal(linked.linked, true);
  assert.equal(linked.chats, 1);

  const postRes = await telegramAlertPostRoute(
    deps,
    new Request('https://rxn.gg/api/movers/telegram-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-desk-key': deskKey },
      body: JSON.stringify({
        kind: 'screener',
        alertKind: 'volume_burst',
        coin: 'HYPE',
        symbol: 'HYPE',
        value: 3.4,
        locale: 'uk',
      }),
    }),
  );
  assert.equal(postRes.status, 200);
  const body = await postRes.json();
  assert.equal(body.ok, true);
  assert.equal(body.sent, 1);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].chatId, 777001);
  assert.match(sentMessages[0].text, /HYPE/);
  assert.equal(sentMessages[0].buttons[0][0].url, 'https://rxn.gg/uk/trade?market=HYPE');

  const dup = await (
    await telegramAlertPostRoute(
      deps,
      new Request('https://rxn.gg/api/movers/telegram-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-desk-key': deskKey },
        body: JSON.stringify({
          kind: 'screener',
          alertKind: 'volume_burst',
          coin: 'HYPE',
          symbol: 'HYPE',
          value: 3.6,
          locale: 'uk',
        }),
      }),
    )
  ).json();
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'dedup');
  assert.equal(sentMessages.length, 1);

  const ruleRes = await (
    await telegramAlertPostRoute(
      deps,
      new Request('https://rxn.gg/api/movers/telegram-alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-desk-key': deskKey },
        body: JSON.stringify({
          kind: 'rule_reminder',
          ruleKind: 'loss_streak',
          current: 3,
          limit: 3,
          pauseMinutes: 120,
          locale: 'uk',
        }),
      }),
    )
  ).json();
  assert.equal(ruleRes.ok, true);
  assert.equal(sentMessages.length, 2);
  assert.equal(sentMessages[1].buttons[0][0].url, 'https://rxn.gg/uk/journal');
});
