/**
 * Anthropic's Messages API on this machine, answering from a script — the stand-in for the model when the Claude Agent
 * SDK runs in CI. Claude Code is pointed at it with `ANTHROPIC_BASE_URL`; it streams each answer as the API does
 * (`message_start`, the content blocks, `message_delta`, `message_stop`). Every request is written down; anything but
 * `/v1/messages` answers 404, so a call to elsewhere shows.
 */

import { createServer } from 'node:http';

export async function fakeAnthropic(reply) {
  const requests = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = null;
    try {
      body = JSON.parse(raw);
    } catch {}
    requests.push({ method: req.method, url: req.url, body });
    if (req.method !== 'POST' || !/^\/v1\/messages(\?|$)/.test(req.url ?? '')) {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ type: 'error', error: { type: 'not_found_error', message: 'not in the stand-in' } }));
      return;
    }
    const content = reply(body);
    const stop = content.some((c) => c.type === 'tool_use') ? 'tool_use' : 'end_turn';
    const message = { id: `msg_${requests.length}`, type: 'message', role: 'assistant', model: body?.model ?? 'stand-in', content, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
    if (!body?.stream) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(message));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const event = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    event('message_start', { message: { ...message, content: [], stop_reason: null } });
    content.forEach((block, index) => {
      if (block.type === 'text') {
        event('content_block_start', { index, content_block: { type: 'text', text: '' } });
        event('content_block_delta', { index, delta: { type: 'text_delta', text: block.text } });
      } else {
        event('content_block_start', { index, content_block: { type: 'tool_use', id: block.id, name: block.name, input: {} } });
        event('content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
      }
      event('content_block_stop', { index });
    });
    event('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } });
    event('message_stop', {});
    res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise((resolve) => server.close(resolve)) };
}

/** The tool calls and their results in a Messages API conversation, as the script reads them. */
export function callsOf(messages, prefix = 'mcp__rxn__') {
  const uses = new Map();
  const calls = [];
  for (const m of messages ?? []) {
    if (!Array.isArray(m.content)) continue;
    for (const block of m.content) {
      if (block.type === 'tool_use') uses.set(block.id, { name: block.name.startsWith(prefix) ? block.name.slice(prefix.length) : block.name, args: block.input });
      if (block.type === 'tool_result' && uses.has(block.tool_use_id)) {
        const text = typeof block.content === 'string' ? block.content : (block.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
        calls.push({ ...uses.get(block.tool_use_id), result: text, isError: block.is_error === true });
      }
    }
  }
  return calls;
}
