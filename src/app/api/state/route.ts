import { NextResponse } from 'next/server';
import { getAppDatabase, updateDatabase } from '@/lib/bootstrap';
import { isGmailConfigured } from '@/lib/gmail';
import { syncCv } from '@/lib/store';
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
    const profile = await updateDatabase(body.profile?.cvVersion, db => {
      const { cvText, email, defaultLanguage } = body.profile;
      if (typeof cvText === 'string') {
        db.profile.cvText = cvText;
        db.profile.phone = extractMetadataFromText(cvText).detectedPhone || '';
      }
      if (typeof email === 'string') db.profile.email = email;
      if (defaultLanguage === 'en' || defaultLanguage === 'fr') db.profile.defaultLanguage = defaultLanguage;
      db.profile.updatedAt = new Date().toISOString();
      syncCv(db);
      return db.profile;
    });
    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update profile' },
      { status: 500 }
    );
  }
}
