import { NextResponse } from 'next/server';
import { getAppDatabase } from '@/lib/bootstrap';
import { isGmailConfigured } from '@/lib/gmail';
import { writeDatabase } from '@/lib/store';
import { extractMetadataFromText } from '@/lib/cv-parser';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getAppDatabase();
    return NextResponse.json({
      ...db,
      capabilities: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        gmailConfigured: isGmailConfigured(),
        gmailUserMasked: process.env.GMAIL_USER
          ? process.env.GMAIL_USER.replace(/(.{2}).+(@.+)/, '$1***$2')
          : null,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load state' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const db = await getAppDatabase();

    if (body.profile) {
      const nextCvText =
        typeof body.profile.cvText === 'string'
          ? body.profile.cvText
          : db.profile.cvText;
      const meta = extractMetadataFromText(nextCvText);

      db.profile = {
        ...db.profile,
        ...body.profile,
        cvText: nextCvText,
        detectedSkills:
          meta.detectedSkills.length > 0
            ? meta.detectedSkills
            : db.profile.detectedSkills,
        updatedAt: new Date().toISOString(),
      };
    }

    await writeDatabase(db);
    return NextResponse.json({ ok: true, profile: db.profile });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update profile' },
      { status: 500 }
    );
  }
}
