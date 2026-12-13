import { NextResponse } from 'next/server';
import { getAppDatabase } from '@/lib/bootstrap';
import { writeDatabase } from '@/lib/store';

export async function PATCH(
  req: Request,
  context: { params: { id: string } }
) {
  try {
    const jobId = context.params.id;
    const body = await req.json();
    const db = await getAppDatabase();

    const idx = db.jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const current = db.jobs[idx];
    db.jobs[idx] = {
      ...current,
      status: body.status ?? current.status,
      recipientEmail: body.recipientEmail ?? current.recipientEmail,
      coverLetter: body.coverLetter ?? current.coverLetter,
      match: body.match ?? current.match,
    };

    await writeDatabase(db);
    return NextResponse.json({ ok: true, job: db.jobs[idx] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update job' },
      { status: 500 }
    );
  }
}
