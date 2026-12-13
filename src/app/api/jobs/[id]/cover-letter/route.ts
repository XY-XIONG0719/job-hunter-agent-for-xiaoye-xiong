import { NextResponse } from 'next/server';
import { getAppDatabase } from '@/lib/bootstrap';
import { generateCoverLetter } from '@/lib/gemini';
import { writeDatabase } from '@/lib/store';
import { CoverLetterLanguage } from '@/lib/types';

export async function POST(
  req: Request,
  context: { params: { id: string } }
) {
  try {
    const jobId = context.params.id;
    const body = await req.json().catch(() => ({}));
    const db = await getAppDatabase();

    const idx = db.jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const language: CoverLetterLanguage =
      body.language === 'fr' || body.language === 'en'
        ? body.language
        : db.profile.defaultLanguage || 'en';

    const coverLetter = await generateCoverLetter(
      db.jobs[idx],
      db.profile,
      language
    );

    db.jobs[idx] = {
      ...db.jobs[idx],
      coverLetter,
      status:
        db.jobs[idx].status === 'discovered' || db.jobs[idx].status === 'reviewing'
          ? 'tailored'
          : db.jobs[idx].status,
    };

    await writeDatabase(db);
    return NextResponse.json({ ok: true, job: db.jobs[idx] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Cover letter generation failed' },
      { status: 500 }
    );
  }
}
