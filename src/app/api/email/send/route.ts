import { NextResponse } from 'next/server';
import { getAppDatabase } from '@/lib/bootstrap';
import { sendApplicationViaGmail } from '@/lib/gmail';
import { writeDatabase } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { jobId, to, subject, letterBody, confirmed } = body ?? {};

    if (!confirmed) {
      return NextResponse.json(
        {
          error:
            'Confirmation required: You must explicitly confirm before sending an application via Gmail.',
        },
        { status: 400 }
      );
    }

    if (!jobId || !to || !subject || !letterBody) {
      return NextResponse.json(
        { error: 'Missing required email fields (jobId, to, subject, letterBody).' },
        { status: 400 }
      );
    }

    const db = await getAppDatabase();
    const idx = db.jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    }

    const result = await sendApplicationViaGmail({
      to: String(to).trim(),
      subject: String(subject).trim(),
      body: String(letterBody),
      candidateName: db.profile.fullName,
      candidateEmail: db.profile.email || process.env.GMAIL_USER || '',
      confirmed: true,
    });

    db.jobs[idx] = {
      ...db.jobs[idx],
      recipientEmail: String(to).trim(),
      status: 'applied',
      appliedAt: new Date().toISOString(),
      emailMessageId: result.messageId,
      coverLetter: db.jobs[idx].coverLetter
        ? {
            ...db.jobs[idx].coverLetter!,
            subject: String(subject).trim(),
            body: String(letterBody),
          }
        : undefined,
    };

    await writeDatabase(db);
    return NextResponse.json({
      ok: true,
      result,
      job: db.jobs[idx],
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to send Gmail application' },
      { status: 500 }
    );
  }
}
