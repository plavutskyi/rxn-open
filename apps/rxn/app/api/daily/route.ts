import { dailyRoute } from '@/lib/daily/http';
import { depsOf } from '@/lib/daily/wire';

/** Daily Call: the day's answer, the streak, a wallet's sign-in and two who play together (lib/daily/http.ts). */

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return dailyRoute(depsOf(), request);
}
