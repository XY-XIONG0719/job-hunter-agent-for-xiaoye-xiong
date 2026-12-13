import { privateAccessDenied } from '@/lib/access';
import { NextResponse } from 'next/server';
import { updateDatabase } from '@/lib/bootstrap';


export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
  try {
    const jobId = (await context.params).id;
    const body = await req.json();
    const job = await updateDatabase(body.cvVersion, db => {
      const current = db.jobs.find(j => j.id === jobId);
      if (!current) return;
      const draft = body.coverLetter;
      if (draft && (draft.cvVersion !== db.profile.cvVersion || !['en', 'fr'].includes(draft.language))) {
        throw new Error('Invalid draft or outdated CV');
      }
      if (body.match && body.match.cvVersion !== db.profile.cvVersion) throw new Error('Outdated match');
      if (draft) {
        current.coverLetter = draft;
        current.coverLetters = { ...current.coverLetters, [draft.language]: draft };
      }
      current.status = body.status ?? current.status;
      current.recipientEmail = body.recipientEmail ?? current.recipientEmail;
      current.match = body.match ?? current.match;
      return current;
    });
    if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    return NextResponse.json({ ok: true, job });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update job' },
      { status: 500 }
    );
  }
}
