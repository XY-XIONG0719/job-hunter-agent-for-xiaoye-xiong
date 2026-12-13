import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { searchAllFiveJobSites } from '@/lib/scrapers';
import { roles, region } from '@/lib/target';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const actual = Buffer.from(req.headers.get('authorization') || '');
  const expected = Buffer.from('Bearer ' + secret);
  if (!secret || secret.length < 32 || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Stateless scan for the optional scheduler. Never touch private data or Gemini.
  const { jobs, sitesQueried } = await searchAllFiveJobSites(roles, region);
  const live = jobs.filter(j => j.isLiveScraped);
  return NextResponse.json({
    total: live.length,
    sources: sitesQueried.map(site => ({ site, count: live.filter(j => j.site === site).length })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
