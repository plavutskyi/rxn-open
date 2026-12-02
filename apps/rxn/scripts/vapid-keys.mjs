// A fresh VAPID pair for RXN's push server, on Node's own crypto: printed once, kept nowhere. The operator
// runs it on their own machine and puts the two halves on the Vercel project `rxn` with `RXN_VAPID_SUBJECT` (mailto: an
// address of RXN's); push stays off until `RXN_PUSH=on` too (lib/push/server.ts):
//   node scripts/vapid-keys.mjs
import { createECDH } from 'node:crypto';

const pair = createECDH('prime256v1');
pair.generateKeys();
console.log(`NEXT_PUBLIC_RXN_VAPID_KEY=${pair.getPublicKey().toString('base64url')}`);
// The private half is a number: written out in full, 32 bytes, even when it starts with zeros.
const secret = pair.getPrivateKey();
console.log(`RXN_VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32 - secret.length), secret]).toString('base64url')}`);
