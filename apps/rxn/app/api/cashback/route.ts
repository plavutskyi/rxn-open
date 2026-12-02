import { cashbackRoute } from '@/lib/cashback/http';
import { cashbackStoreOf } from '@/lib/cashback/store';
import { countReadersOf } from '@/lib/cashback/wire';

/**
 * Cashback on trades through RXN — `lib/cashback/http.ts` answers: the trader's figures, and a claim from $10.
 * Off unless the server says `RXN_CASHBACK=on` with its first day: then the site's 404, before anything is read.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const handle = (request: Request) => cashbackRoute({ store: cashbackStoreOf(process.env), count: countReadersOf(process.env), now: Date.now(), onVercel: Boolean(process.env.VERCEL) }, request);

export const GET = handle;
export const HEAD = handle;
export const POST = handle;
