import { privateAccessDenied } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getAppDatabase, updateDatabase } from '@/lib/bootstrap';
import { isGmailConfigured, sendApplicationViaGmail } from '@/lib/gmail';


export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
  if (!isGmailConfigured()) return NextResponse.json({ error: 'Email sending disabled.' }, { status: 403 });
  try {
    const body = await req.json();
    const { jobId, to, subject, letterBody, confirmed } = body ?? {};

    if (confirmed !== true) {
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

    if (body.cvVersion !== db.profile.cvVersion) {
      return NextResponse.json({ error: 'CV changed. Refresh and review the draft.' }, { status: 409 });
    }
    const result = await sendApplicationViaGmail({
      to: String(to).trim(),
      subject: String(subject).trim(),
      body: String(letterBody),
      candidateName: db.profile.fullName,
      candidateEmail: db.profile.email || process.env.GMAIL_USER || '',
      confirmed: true,
    });

    const job = await updateDatabase(undefined, latest => {
      const current = latest.jobs.find(j => j.id === jobId)!;
      Object.assign(current, {
        recipientEmail: String(to).trim(), status: 'applied',
        appliedAt: new Date().toISOString(), emailMessageId: result.messageId,
      });
      const language = body.language === 'fr' ? 'fr' : 'en';
      const draft = current.coverLetters?.[language];
      if (draft && latest.profile.cvVersion === body.cvVersion) {
        current.coverLetter = { ...draft, subject: String(subject).trim(), body: String(letterBody) };
        current.coverLetters![language] = current.coverLetter;
      }
      return current;
    });
    return NextResponse.json({ ok: true, result, job });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to send Gmail application' },
      { status: 500 }
    );
  }
}
