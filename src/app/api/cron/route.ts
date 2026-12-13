import { NextResponse } from 'next/server';
import { executeJobScan } from '@/lib/bootstrap';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  try {
    const { run } = await executeJobScan('cron', true);
    return NextResponse.json({
      ok: true,
      schedule: '4x daily (08:00, 12:00, 16:00, 20:00 Paris time)',
      run,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Cron execution failed' },
      { status: 500 }
    );
  }
}
