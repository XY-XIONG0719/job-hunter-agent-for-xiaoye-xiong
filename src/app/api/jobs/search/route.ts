import { NextResponse } from 'next/server';
import { executeJobScan, getAppDatabase } from '@/lib/bootstrap';
import { gradeJobCompatibility } from '@/lib/gemini';
import { writeDatabase } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const regradeAll = Boolean(body?.regradeAll);

    if (regradeAll) {
      const db = await getAppDatabase();
      db.jobs = await Promise.all(
        db.jobs.map(async (job) => ({
          ...job,
          match: await gradeJobCompatibility(job, db.profile),
        }))
      );
      await writeDatabase(db);
      return NextResponse.json({ ok: true, jobs: db.jobs, runs: db.runs });
    }

    const { db, run } = await executeJobScan('manual', true);
    return NextResponse.json({
      ok: true,
      run,
      jobs: db.jobs,
      runs: db.runs,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Job search failed' },
      { status: 500 }
    );
  }
}
