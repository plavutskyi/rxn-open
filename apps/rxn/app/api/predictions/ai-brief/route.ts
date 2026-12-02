import { closedPredictAi, servePredictAiBrief } from '@/lib/predictions/ai/serve';
import { predictAiDeps } from '@/lib/predictions/ai/server';
import { predictAiOffered } from '@/lib/predictions/ai/switch';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

const serve = (request: Request) => {
  if (!predictAiOffered(process.env.NEXT_PUBLIC_RXN_PREDICT_AI, process.env)) return closedPredictAi();
  return servePredictAiBrief(request, predictAiDeps());
};

export const GET = serve;
export const HEAD = serve;
export const POST = serve;
export const PUT = serve;
export const PATCH = serve;
export const DELETE = serve;
export const OPTIONS = serve;
