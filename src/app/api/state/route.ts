import { privateAccessDenied } from '@/lib/access';
import { NextResponse } from 'next/server';
import { getAppDatabase, updateDatabase } from '@/lib/bootstrap';
import { isGmailConfigured } from '@/lib/gmail';
import { syncCv } from '@/lib/store';
import { extractMetadataFromText } from '@/lib/cv-parser';

import snapshots from '@/lib/internships.json';
import { publicSession } from '@/lib/public-profile';
import type { JobPosting, JobSite } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (privateAccessDenied(req)) {
    const jobs: JobPosting[] = snapshots.map(item => ({
      ...item, site: item.site as JobSite, contractType: 'Stage', isLiveScraped: true,
      requirements: [], tags: [], status: 'discovered', recipientEmail: '',
    }));
    return NextResponse.json({
      ...publicSession(jobs), runs: [],
      capabilities: { readOnly: true, geminiConfigured: false, gmailConfigured: false, gmailUserMasked: null },
    });
  }
  try {
    const db = await getAppDatabase();
    return NextResponse.json({
      ...db,
      capabilities: {
        readOnly: false,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        gmailConfigured: isGmailConfigured(),
        gmailUserMasked: process.env.GMAIL_USER
          ? process.env.GMAIL_USER.replace(/(.{2}).+(@.+)/, '$1***$2')
          : null,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load state' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const denied = privateAccessDenied(req);
  if (denied) return denied;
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
