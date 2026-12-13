import { privateAccessDenied } from '@/lib/access';
import { NextResponse } from 'next/server';
import { updateDatabase } from '@/lib/bootstrap';
import { parseCVBuffer } from '@/lib/cv-parser';
import { syncCv } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const applyToProfile = formData.get('applyToProfile') !== 'false';

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: 'Please attach a PDF (.pdf), Word (.docx / .doc), or Text (.txt) CV file.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length === 0) {
      return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 });
    }

    if (buffer.length > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File size exceeds 10 MB limit.' },
        { status: 400 }
      );
    }

    const parsed = await parseCVBuffer(buffer, file.name);

    const profile = applyToProfile ? await updateDatabase(undefined, db => {
      Object.assign(db.profile, {
        cvFileName: parsed.fileName, cvText: parsed.text,
        email: parsed.detectedEmail || '', phone: parsed.detectedPhone || '',
        updatedAt: new Date().toISOString(),
      });
      syncCv(db);
      return db.profile;
    }) : undefined;
    return NextResponse.json({ ok: true, parsed, profile });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to parse CV file' },
      { status: 400 }
    );
  }
}
