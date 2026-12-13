import { privateAccessDenied } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getAppDatabase, updateDatabase } from '@/lib/bootstrap';
import { generateCoverLetter } from '@/lib/gemini';
import { CoverLetterLanguage, JobPosting } from '@/lib/types';

const pending = new Map<string, Promise<JobPosting>>();

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const { profile, jobs } = await getAppDatabase();
    const { id } = await params;
    const job = jobs.find(j => j.id === id);
    if (!job) return NextResponse.json({ error: 'Job not found' }, { status: 404 });
    if (body.cvVersion && body.cvVersion !== profile.cvVersion) {
      return NextResponse.json({ error: 'CV changed. Refresh and retry.' }, { status: 409 });
    }
    const language: CoverLetterLanguage = body.language ?? profile.defaultLanguage;
    if (language !== 'fr' && language !== 'en') {
      return NextResponse.json({ error: 'Choose English or French.' }, { status: 400 });
    }
    const cached = job.coverLetters?.[language];
    if (cached && !body.regenerate) {
      return NextResponse.json({ ok: true, job: { ...job, coverLetter: cached } });
    }
    const key = [job.id, profile.cvVersion, language].join(':');
    let task = pending.get(key);
    if (!task) {
      task = generateCoverLetter(job, profile, language).then(draft =>
        updateDatabase(profile.cvVersion, db => {
          const current = db.jobs.find(j => j.id === job.id)!;
          current.coverLetters = { ...current.coverLetters, [language]: draft };
          current.coverLetter = draft;
          if (current.status === 'discovered' || current.status === 'reviewing') current.status = 'tailored';
          return current;
        })
      ).finally(() => pending.delete(key));
      pending.set(key, task);
    }
    return NextResponse.json({ ok: true, job: await task });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Generation failed' }, { status: 409 });
  }
}
