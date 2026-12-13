import { privateAccessDenied } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getAppDatabase, updateDatabase } from '@/lib/bootstrap';
import { gradeJobCompatibility } from '@/lib/gemini';


export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
  try {
    const jobId = (await context.params).id;
    const db = await getAppDatabase();

    const idx = db.jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const match = await gradeJobCompatibility(db.jobs[idx], db.profile);
    const job = await updateDatabase(db.profile.cvVersion, latest => {
      const current = latest.jobs.find(j => j.id === jobId)!;
      current.match = match;
      if (current.status === 'discovered') current.status = 'reviewing';
      return current;
    });
    return NextResponse.json({ ok: true, job });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Analysis failed' },
      { status: 500 }
    );
  }
}
