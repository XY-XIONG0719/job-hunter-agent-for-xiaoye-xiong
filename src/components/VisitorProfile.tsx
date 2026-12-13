import { useRef, useState } from 'react';
import { parseVisitorFile } from '@/lib/browser-parser';
import type { CandidateProfile } from '@/lib/types';

export function VisitorProfile({ profile, onChange, onView }: {
  profile: CandidateProfile;
  onChange: (upload?: { text: string; name: string }) => void;
  onView: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const attempts = useRef<number[]>([]);

  async function parse(file: File) {
    if (busy) return;
    const now = Date.now();
    attempts.current = attempts.current.filter(t => now - t < 60000);
    if (attempts.current.length >= 6) return setError('Please wait a minute before trying again.');
    attempts.current.push(now);
    setBusy(true);
    setError('');
    try {
      onChange(await parseVisitorFile(file));
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      setError(/^(Please |Select |Choose |No readable|This Word)/.test(message)
        ? message : 'Could not parse this file. Try an unprotected text PDF or DOCX.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass-panel space-y-4 rounded-2xl p-5 text-sm">
      <h2 className="text-lg font-bold">Candidate Profile · {profile.fullName}</h2>
      <p className="text-slate-300">Choose a PDF or DOCX (4 MB max, up to 10 PDF pages). Text stays in this tab.
        Local matching and bilingual templates update automatically. Reset or reload to clear your CV.</p>
      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="Upload CV" type="file" accept=".pdf,.docx" disabled={busy}
          className="max-w-full file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-300 file:px-4 file:py-2 file:font-semibold file:text-slate-950"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void parse(file);
          }} />
        <button className="rounded-lg border border-white/20 px-3 py-2" disabled={busy}
          onClick={() => { setError(''); onChange(); }}>Reset to Default Profile</button>
        <button className="font-semibold text-cyan-300" disabled={busy} onClick={onView}>View matches →</button>
      </div>
      <p role="status" className={error ? 'text-amber-300' : 'text-emerald-300'}>
        {error || (busy ? 'Parsing in this browser…' : profile.cvFileName
          ? `${profile.cvFileName} · All internships re-graded locally` : 'Default candidate profile')}
      </p>
      <p>Detected skills · {profile.detectedSkills.join(' · ') || 'No dictionary matches'}</p>
      <div className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-black/20 p-4 leading-relaxed text-slate-200">{profile.cvText}</div>
    </section>
  );
}
