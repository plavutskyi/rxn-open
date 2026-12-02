/**
 * A real Redis for tests: `redis-server` started on a free local port for this test process (nothing saved to disk,
 * stopped when the process ends) and a minimal RESP client — a `RedisCommand` as `redisIds` takes it. Only localhost:
 * nothing leaves the machine. Where `redis-server` is not installed (Windows, most CI images), `localRedis()` is null and
 * the tests on it skip; the same rules run on an in-memory stand-in everywhere.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createConnection, createServer } from 'node:net';

export const hasRedis = spawnSync('redis-server', ['--version'], { stdio: 'ignore' }).status === 0;

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

function encode(command) {
  return `*${command.length}\r\n${command.map((a) => `$${Buffer.byteLength(String(a))}\r\n${a}\r\n`).join('')}`;
}

/** Parses one reply from `buffer` at `at`: [value, next] or null when it is not all there yet. */
function parse(buffer, at) {
  const end = buffer.indexOf('\r\n', at);
  if (end < 0) return null;
  const type = String.fromCharCode(buffer[at]);
  const line = buffer.toString('utf8', at + 1, end);
  if (type === '+') return [line, end + 2];
  if (type === '-') return [new Error(line), end + 2];
  if (type === ':') return [Number(line), end + 2];
  if (type === '$') {
    const size = Number(line);
    if (size < 0) return [null, end + 2];
    if (buffer.length < end + 2 + size + 2) return null;
    return [buffer.toString('utf8', end + 2, end + 2 + size), end + 2 + size + 2];
  }
  if (type === '*') {
    const count = Number(line);
    if (count < 0) return [null, end + 2];
    const out = [];
    let next = end + 2;
    for (let i = 0; i < count; i++) {
      const item = parse(buffer, next);
      if (!item) return null;
      out.push(item[0]);
      next = item[1];
    }
    return [out, next];
  }
  throw new Error(`RESP: unknown reply ${type}`);
}

let shared = null;

/** This process's Redis: `call(command)` — a reply, or a Redis error thrown. */
export function localRedis() {
  if (!hasRedis) return null;
  shared ??= (async () => {
    const port = await freePort();
    const server = spawn('redis-server', ['--port', String(port), '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no'], { stdio: 'ignore', detached: false });
    // The server does not keep the test process alive; it stops with it.
    server.unref();
    process.on('exit', () => server.kill());
    for (let i = 0; i < 50; i++) {
      const socket = await new Promise((resolve) => {
        const s = createConnection(port, '127.0.0.1', () => resolve(s));
        s.on('error', () => resolve(null));
      });
      if (socket) {
        socket.unref();
        let buffer = Buffer.alloc(0);
        const waiting = [];
        socket.on('data', (chunk) => {
          buffer = Buffer.concat([buffer, chunk]);
          for (;;) {
            const reply = waiting.length ? parse(buffer, 0) : null;
            if (!reply) break;
            buffer = buffer.subarray(reply[1]);
            const { resolve, reject } = waiting.shift();
            // Idle, the connection does not keep the test process alive; waiting for a reply, it does.
            if (!waiting.length) socket.unref();
            if (reply[0] instanceof Error) reject(reply[0]);
            else resolve(reply[0]);
          }
        });
        return (command) =>
          new Promise((resolve, reject) => {
            waiting.push({ resolve, reject });
            socket.ref();
            socket.write(encode(command.map(String)));
          });
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('redis-server did not start');
  })();
  return async (command) => (await shared)(command);
}
