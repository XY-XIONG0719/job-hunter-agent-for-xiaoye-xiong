import { NextResponse } from 'next/server';
import { getAppDatabase } from '@/lib/bootstrap';
import { gradeJobCompatibility } from '@/lib/gemini';
import { writeDatabase } from '@/lib/store';

export async function POST(
  _req: Request,
  context: { params: { id: string } }
) {
  try {
    const jobId = context.params.id;
    const db = await getAppDatabase();

    const idx = db.jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const match = await gradeJobCompatibility(db.jobs[idx], db.profile);
    db.jobs[idx] = {
      ...db.jobs[idx],
      match,
      status: db.jobs[idx].status === 'discovered' ? 'reviewing' : db.jobs[idx].status,
    };

    await writeDatabase(db);
    return NextResponse.json({ ok: true, job: db.jobs[idx] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Analysis failed' },
      { status: 500 }
    );
  }
}
