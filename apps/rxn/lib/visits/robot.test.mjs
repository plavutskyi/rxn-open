/**
 * Who is not a person (`robot.ts`): the one list every count of the site leaves out — visits, the count of places, the
 * clicks on partners' links. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { ROBOT, robot } from "./robot.ts";
import { robot as visitsRobot } from "./visits.ts";

test('one list of robots for every count — link previews, crawlers and scripts; a person’s browser and in-app browsers are people', () => {
  for (const agent of [
    null,
    '',
    'Mozilla',
    'Twitterbot/1.0',
    'TelegramBot (like TwitterBot)',
    'WhatsApp/2.23.20.0 A',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
    'http.rb/5.1.1 (Mastodon/4.2.1; +https://mastodon.social/)',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36',
    'curl/8.4.0',
    'python-requests/2.31.0',
    'okhttp/4.12.0',
    'undici',
    'PostmanRuntime/7.36.0',
  ]) assert.equal(robot(agent), true, String(agent));
  for (const agent of [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0',
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 Telegram-Android/10.5.0',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]',
  ]) assert.equal(robot(agent), false, agent);
  assert.equal(ROBOT.flags.includes('i'), true);
});

test('the visit counter leaves out the very same list', () => {
  assert.equal(visitsRobot, robot);
});
