import { NextResponse } from 'next/server';

// Only the loopback development server may use the owner's data and credentials.
// Production and Vercel previews stay read-only regardless of request headers.
export function privateAccessDenied(req: Request) {
  const host = req.headers.get('host');
  const origin = req.headers.get('origin');
  const local = process.env.NODE_ENV === 'development' && !process.env.VERCEL &&
    host && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) &&
    (origin === 'http://' + host || (req.method === 'GET' && !origin));
  if (!local) {
    return NextResponse.json({ error: 'Private operations are available locally only.' }, { status: 403 });
  }
}
