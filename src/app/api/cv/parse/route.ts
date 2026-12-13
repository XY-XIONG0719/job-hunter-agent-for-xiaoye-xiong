import { NextResponse } from 'next/server';
import { getAppDatabase } from '@/lib/bootstrap';
import { parseCVBuffer } from '@/lib/cv-parser';
import { writeDatabase } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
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

    if (applyToProfile) {
      const db = await getAppDatabase();
      db.profile = {
        ...db.profile,
        cvFileName: parsed.fileName,
        cvText: parsed.text,
        email: parsed.detectedEmail || db.profile.email,
        phone: parsed.detectedPhone || db.profile.phone,
        detectedSkills:
          parsed.detectedSkills.length > 0
            ? parsed.detectedSkills
            : db.profile.detectedSkills,
        updatedAt: new Date().toISOString(),
      };
      // Clear cached match scores so jobs can be freshly graded against the newly uploaded CV
      db.jobs = db.jobs.map((job) => ({ ...job, match: undefined }));
      await writeDatabase(db);
    }

    return NextResponse.json({
      ok: true,
      parsed,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to parse CV file' },
      { status: 400 }
    );
  }
}
