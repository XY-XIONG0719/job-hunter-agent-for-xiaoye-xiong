import { privateAccessDenied } from '@/lib/access';
import { isInternship } from '@/lib/target';
import { NextResponse } from 'next/server';
import { executeJobScan, getAppDatabase, updateDatabase } from '@/lib/bootstrap';
import { gradeJobCompatibility } from '@/lib/gemini';


export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const regradeAll = Boolean(body?.regradeAll);

    if (regradeAll) {
      const db = await getAppDatabase();
      db.jobs = await Promise.all(
        db.jobs.filter(isInternship).map(async (job) => ({
          ...job,
          match: await gradeJobCompatibility(job, db.profile),
        }))
      );
      const latest = await updateDatabase(db.profile.cvVersion, current => {
        for (const job of current.jobs) job.match = db.jobs.find(j => j.id === job.id)?.match ?? job.match;
        return current;
      });
      return NextResponse.json({ ok: true, jobs: latest.jobs, runs: latest.runs });
    }

    // Match immediately like the initial feed. Gemini remains available via Re-grade.
    const { db, run } = await executeJobScan('manual', false);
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
