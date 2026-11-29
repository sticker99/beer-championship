import { NextResponse } from 'next/server';
import { withinDailyLimit } from '@/lib/dailyLimit';
import { DEFAULT_FALLBACK_MODEL, DEFAULT_LABEL_MODEL, readLabel } from '@/lib/labelReader';
import { readJpegBody } from '@/lib/readImageUpload';

export const maxDuration = 30;

const DAILY_READ_LIMIT = 200;

// On Vercel the AI SDK signs in with the project's OIDC token. Elsewhere it
// needs an API key.
const isGatewayConfigured = () => Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL);

const fail = (error: string, status: number, unavailable = false) =>
  NextResponse.json({ error, unavailable }, { status });

export async function POST(request: Request) {
  try {
    if (!isGatewayConfigured()) {
      console.error('[beer/identify] label reading not set up: AI_GATEWAY_API_KEY is missing and this is not running on Vercel');
      return fail('Label reading is not set up', 503, true);
    }

    const image = await readJpegBody(request);
    if ('error' in image) return fail(image.error, image.status);

    if (!(await withinDailyLimit('label-read', DAILY_READ_LIMIT))) {
      console.warn(`[beer/identify] daily read limit of ${DAILY_READ_LIMIT} reached`);
      return fail('Daily label reading limit reached', 429, true);
    }

    const { details } = await readLabel(
      image.bytes,
      process.env.LABEL_MODEL || DEFAULT_LABEL_MODEL,
      // Set LABEL_FALLBACK_MODEL to an empty value to turn the backup off.
      (process.env.LABEL_FALLBACK_MODEL ?? DEFAULT_FALLBACK_MODEL) || undefined,
    );
    return NextResponse.json(details);
  } catch (error) {
    console.error('[beer/identify] failed', error);
    const status = (error as { statusCode?: number }).statusCode;
    // Sign-in and credit problems will affect every photo, so say so once.
    if (status === 401 || status === 402 || status === 403) {
      return fail('Label reading is unavailable. Check the AI Gateway setup and credit.', 503, true);
    }
    if (status === 429) return fail('Label reading is busy right now', 429);
    return fail('Couldn’t read the label', 502);
  }
}
