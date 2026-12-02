/**
 * MCP over stdio: one JSON-RPC message per line on stdin, one per line on stdout (spec, «Transports — stdio»). Nothing
 * else ever goes to stdout — a word there would break the client's reading; the server's own notes go to stderr.
 * Calls run side by side and answer as they finish: every answer carries its id; when stdin closes, the calls still
 * running are answered before the server ends.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { Readable, Writable } from 'node:stream';
import { newSession, parseError, type McpServer } from './protocol.ts';

/** The longest line read: a message past it is refused, never held whole in memory. */
export const MAX_LINE = 1_000_000;

export function serveStdio(server: McpServer, input: Readable = process.stdin, output: Writable = process.stdout): Promise<void> {
  const session = newSession('stdio');
  let buffer = '';
  /* Calls still running when stdin closes are answered before the server ends. */
  const running = new Set<Promise<void>>();
  const track = (work: Promise<void>) => {
    running.add(work);
    void work.finally(() => running.delete(work));
  };
  /* A client gone mid-call is no reason to die: an execute still running finishes its Guard. Answers just stop. */
  let closed = false;
  output.on('error', () => {
    closed = true;
  });
  const write = (message: unknown) => {
    if (!closed) output.write(`${JSON.stringify(message)}\n`);
  };
  const line = async (text: string) => {
    if (!text.trim()) return;
    let message: unknown;
    try {
      message = JSON.parse(text);
    } catch {
      write(parseError());
      return;
    }
    const answer = await server.handle(message, session);
    if (answer !== null) write(answer);
  };
  input.setEncoding('utf8');
  input.on('data', (chunk: string) => {
    buffer += chunk;
    if (buffer.length > MAX_LINE && !buffer.includes('\n')) {
      buffer = '';
      write(parseError());
      return;
    }
    let at = buffer.indexOf('\n');
    while (at >= 0) {
      const text = buffer.slice(0, at).replace(/\r$/, '');
      buffer = buffer.slice(at + 1);
      track(line(text));
      at = buffer.indexOf('\n');
    }
  });
  return new Promise((resolve) => {
    input.on('end', () => {
      if (buffer.trim()) track(line(buffer));
      void Promise.allSettled([...running]).then(() => resolve());
    });
  });
}
