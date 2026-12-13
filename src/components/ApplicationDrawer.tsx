'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileEdit,
  Loader2,
  Mail,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  ApplicationStatus,
  CoverLetterLanguage,
  CoverLetterDraft,
  JobPosting,
} from '@/lib/types';
import { ScoreRing } from './ScoreRing';

interface ApplicationDrawerProps {
  job: JobPosting | null;
  cvVersion?: string;
  readOnly: boolean;
  gmailConfigured: boolean;
  defaultLanguage: CoverLetterLanguage;
  onClose: () => void;
  onJobUpdated: (updated: JobPosting) => void;
}

export function ApplicationDrawer({
  job,
  cvVersion,
  readOnly,
  gmailConfigured,
  defaultLanguage,
  onClose,
  onJobUpdated,
}: ApplicationDrawerProps) {
  const [activeTab, setActiveTab] = useState<'match' | 'letter' | 'cv'>('match');
  const [language, setLanguage] = useState<CoverLetterLanguage>(defaultLanguage);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingLetter, setGeneratingLetter] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  // Explicit Gmail Confirmation Modal state
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);

  // The parent keys this drawer by job and CV version.
  const drafts = useRef({ ...job?.coverLetters });
  const selected = useRef(defaultLanguage);
  const pending = useRef(new Set<CoverLetterLanguage>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    setSubject(drafts.current[defaultLanguage]?.subject ?? '');
    setBody(drafts.current[defaultLanguage]?.body ?? '');
    setRecipientEmail(job?.recipientEmail ?? '');
    return () => { mounted.current = false; };
  }, []);

  if (!job) return null;

  async function handleAnalyze() {
    if (!job) return;
    setAnalyzing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/jobs/${job.id}/analyze`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to analyze job');
      onJobUpdated(data.job);
      setFeedback({
        type: 'ok',
        msg: `Compatibility re-graded (${data.job.match?.overallScore}/10 via ${data.job.match?.engine}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Analysis failed',
      });
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleGenerateLetter(target: CoverLetterLanguage, regenerate = false) {
    if (!job || saving || sending) return;
    if (subject || body) {
      drafts.current[language] = {
        language, cvVersion, engine: 'template', generatedAt: new Date().toISOString(),
        ...drafts.current[language], subject, body,
      };
    }
    selected.current = target;
    setLanguage(target);
    setFeedback(null);
    const cached = drafts.current[target];
    setSubject(cached?.subject ?? '');
    setBody(cached?.body ?? '');
    setGeneratingLetter(pending.current.has(target));
    if (readOnly || pending.current.has(target) || (cached && !regenerate)) return;
    pending.current.add(target);
    setGeneratingLetter(true);
    try {
      const res = await fetch(`/api/jobs/${job.id}/cover-letter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: target, cvVersion, regenerate }),
      });
      const data = await res.json();
      if (!mounted.current) return;
      const draft: CoverLetterDraft = data.job?.coverLetter;
      if (!res.ok || draft?.language !== target || draft?.cvVersion !== cvVersion) {
        throw new Error(data.error || 'Draft mismatch. Refresh and retry.');
      }
      drafts.current[target] = draft;
      if (selected.current !== target) return;
      setSubject(draft.subject);
      setBody(draft.body);
      onJobUpdated(data.job);
      setFeedback({ type: 'ok', msg: `${target === 'fr' ? 'French' : 'English'} draft ready (${draft.engine}). Review before sending.` });
    } catch (err) {
      if (mounted.current && selected.current === target) {
        setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Generation failed' });
      }
    } finally {
      pending.current.delete(target);
      if (mounted.current && selected.current === target) setGeneratingLetter(false);
    }
  }

  async function handleSaveEdits(newStatus?: ApplicationStatus) {
    if (!job) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus ?? job.status,
          recipientEmail,
          coverLetter: body
            ? {
                language, cvVersion,
                subject,
                body,
                generatedAt: drafts.current[language]?.generatedAt || new Date().toISOString(),
                engine: drafts.current[language]?.engine || 'template',
              }
            : undefined,
          cvVersion,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      onJobUpdated(data.job);
      setFeedback({ type: 'ok', msg: 'Changes saved.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Save failed',
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleSuggestionApproval(sugId: string, approved: boolean) {
    if (!job || !job.match) return;
    const updatedMatch = {
      ...job.match,
      cvSuggestions: job.match.cvSuggestions.map((s) =>
        s.id === sugId ? { ...s, approved } : s
      ),
    };
    const updatedJob = { ...job, match: updatedMatch };
    onJobUpdated(updatedJob);
    await fetch(`/api/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ match: updatedMatch }),
    });
  }

  async function handleConfirmedGmailSend() {
    if (!job || !confirmChecked) return;
    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: job.id, language, cvVersion,
          to: recipientEmail,
          subject,
          letterBody: body,
          confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send via Gmail');
      onJobUpdated(data.job);
      setShowSendConfirm(false);
      setConfirmChecked(false);
      setFeedback({
        type: 'ok',
        msg: `Application sent to ${recipientEmail} via Gmail! Status moved to Applied.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Gmail send failed',
      });
      setShowSendConfirm(false);
    } finally {
      setSending(false);
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(`${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const match = job.match;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="glass-panel relative flex h-full w-full max-w-3xl flex-col overflow-hidden border-l border-white/15">
        {/* Top Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div className="flex items-start gap-4">
            <ScoreRing score={match?.overallScore ?? 0} size={64} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
                  {job.site} · {readOnly ? 'Snapshot' : job.isLiveScraped ? 'Live' : 'Demo'}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs text-slate-300">
                  {job.contractType}
                </span>
                {job.salary && (
                  <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
                    {job.salary}
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-xl font-bold text-white">{job.title}</h2>
              <p className="text-sm text-slate-300">
                {job.company} • <span className="text-slate-400">{job.location}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={job.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              {job.isLiveScraped ? 'View Listing' : 'Search portal'} <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Close studio"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-6 mt-4 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Sub-navigation tabs */}
        <div className="flex items-center gap-2 border-b border-white/10 px-6 pt-4">
          {[
            { id: 'match', label: 'CV Match (1–10)', icon: Sparkles },
            { id: 'letter', label: 'Cover Letter & Gmail', icon: Mail },
            { id: 'cv', label: 'CV Suggestions Review', icon: FileEdit },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as 'match' | 'letter' | 'cv')}
                className={`flex items-center gap-2 border-b-2 px-4 pb-3 text-sm font-medium transition ${
                  active
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'match' && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                    Compatibility Breakdown
                  </h3>
                  <p className="text-xs text-slate-400">
                    Engine: {!match ? 'Not yet scored' : match.engine === 'gemini' ? 'Google Gemini AI' : 'Heuristic Scorer'}
                  </p>
                </div>
                <button
                  onClick={handleAnalyze}
                  disabled={readOnly || analyzing}
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  {analyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {readOnly ? 'Local score' : analyzing ? 'Grading with Gemini...' : 'Re-grade with Gemini'}
                </button>
              </div>

              {/* 4 Sub-score bars */}
              {match && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    { label: 'Marketing & Tech Skills', val: match.breakdown.skills },
                    { label: 'Internship & timing fit', val: match.breakdown.roleFit },
                    { label: 'Experience Level', val: match.breakdown.experience },
                    { label: 'Île-de-France location', val: match.breakdown.locationLang },
                  ].map((item) => (
                    <div key={item.label} className="glass-card rounded-xl p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">{item.label}</span>
                        <span className="font-mono font-bold text-cyan-300">
                          {item.val.toFixed(1)}/10
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                          style={{ width: `${Math.min(100, item.val * 10)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Strategic Angle */}
              {match?.strategicAngle && (
                <div className="glass-card rounded-xl border-cyan-500/20 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    Recommended Positioning Angle
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                    {match.strategicAngle}
                  </p>
                </div>
              )}

              {/* Strengths & Gaps */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="glass-card rounded-xl p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Matched Strengths
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-300">
                    {match && !match.strengths.length && <li>No shared keywords detected.</li>}
                    {(match?.strengths || []).map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="glass-card rounded-xl p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Gaps & Missing ATS Keywords
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-300">
                    {match && !match.gaps.length && <li>No missing keywords detected.</li>}
                    {(match?.gaps || []).map((g, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>{g}</span>
                      </li>
                    ))}
                  </ul>
                  {match && match.missingKeywords.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {match.missingKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-200"
                        >
                          + {kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Job Description */}
              <div className="glass-card rounded-xl p-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Job Description & Requirements
                </h4>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  {job.description}
                </p>
                <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-slate-400">
                  {job.requirements.map((req, idx) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {activeTab === 'letter' && (
            <div className="space-y-4">
              {/* Controls bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1">
                  <button
                    onClick={() => handleGenerateLetter('en')}
                    disabled={saving || sending}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      language === 'en'
                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    🇬🇧 English
                  </button>
                  <button
                    onClick={() => handleGenerateLetter('fr')}
                    disabled={saving || sending}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      language === 'fr'
                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    🇫🇷 Français
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleGenerateLetter(language, !!body)}
                    disabled={readOnly || generatingLetter || saving || sending}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    {generatingLetter ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {readOnly ? 'Template preview' : generatingLetter ? 'Generating…' : body ? 'Regenerate Cover Letter' : 'Generate Cover Letter'}
                  </button>
                  <button
                    onClick={handleCopy}
                    disabled={!body}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-40"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Recipient + Subject + Body */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    Recruiter / Company Email
                  </label>
                  <input
                    type="email"
                    readOnly={readOnly} value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="hr@example.com"
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    Email Subject Line
                  </label>
                  <input
                    type="text"
                    readOnly={readOnly} disabled={generatingLetter} value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Click 'Generate Cover Letter' to draft with Gemini..."
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    Cover Letter Body (Editable)
                  </label>
                  <textarea
                    rows={12}
                    readOnly={readOnly} disabled={generatingLetter} value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Generate a personalized cover letter in English or French, then review and edit it here before confirming Gmail dispatch..."
                    className="w-full rounded-xl border border-white/10 bg-black/30 p-3.5 text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => handleSaveEdits('tailored')}
                  disabled={readOnly || saving || generatingLetter || !body || !subject}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  {saving ? 'Saving...' : 'Save Draft'}
                </button>

                <button
                  onClick={() => {
                    setConfirmChecked(false);
                    setShowSendConfirm(true);
                  }}
                  disabled={readOnly || !gmailConfigured || generatingLetter || !subject || !body || !recipientEmail}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 disabled:opacity-40"
                >
                  <Mail className="h-4 w-4" />
                  Review & Send via Gmail...
                </button>
              </div>

              {!gmailConfigured && (
                <p className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  Gmail sending is disabled. Local sending requires credentials, explicit opt-in and confirmation.
                </p>
              )}
            </div>
          )}

          {activeTab === 'cv' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Tailored CV Improvement Suggestions
                  </h3>
                  <p className="text-xs text-slate-400">
                    Review these suggestions for {job.company}. Use only examples you can verify.
                  </p>
                </div>
              </div>

              {(match?.cvSuggestions || []).length === 0 ? (
                <div className="glass-card rounded-xl p-6 text-center text-sm text-slate-400">
                  No shared keywords detected. Describe a relevant project if you have one. Avoid claiming skills you have not used.
                </div>
              ) : (
                <div className="space-y-4">
                  {match?.cvSuggestions.map((sug) => (
                    <div
                      key={sug.id}
                      className={`glass-card rounded-xl p-4 transition ${
                        sug.approved
                          ? 'border-emerald-400/35 bg-emerald-500/[0.04]'
                          : 'border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-2.5 py-0.5 text-xs font-semibold text-violet-300">
                          {sug.section}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            disabled={readOnly}
                            onClick={() => toggleSuggestionApproval(sug.id, true)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                              sug.approved
                                ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                                : 'bg-white/5 text-slate-400 hover:text-emerald-300'
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            disabled={readOnly}
                            onClick={() => toggleSuggestionApproval(sug.id, false)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                              sug.approved === false
                                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                                : 'bg-white/5 text-slate-400 hover:text-rose-300'
                            }`}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Skip
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-lg border border-white/5 bg-black/25 p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Current / Baseline
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-400">
                            {sug.original}
                          </p>
                        </div>
                        <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.06] p-3">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                            Suggested Enhancement
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-100">
                            {sug.suggested}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs text-slate-400">
                        <span className="font-semibold text-cyan-300">Why:</span> {sug.reason}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* MANDATORY CONFIRMATION MODAL BEFORE GMAIL SEND */}
        {showSendConfirm && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-6 backdrop-blur-md">
            <div className="glass-panel w-full max-w-lg rounded-2xl border border-amber-400/35 p-6 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-amber-500/15 p-2.5 text-amber-300">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Confirm Gmail Application Dispatch
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    Job Hunter Agent will never send an actual email without your explicit
                    approval. Please verify the details below:
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-black/40 p-4 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">To:</span>
                  <span className="font-mono font-semibold text-cyan-300">
                    {recipientEmail}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Role & Company:</span>
                  <span className="font-medium text-white">
                    {job.title} — {job.company}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Language:</span>
                  <span className="text-slate-200">
                    {language === 'fr' ? 'French (Français)' : 'English'}
                  </span>
                </div>
                <div className="border-t border-white/10 pt-2">
                  <span className="text-slate-400">Subject:</span>
                  <p className="mt-0.5 font-medium text-white">{subject}</p>
                </div>
                <div className="border-t border-white/10 pt-2">
                  <span className="text-slate-400">Message Preview:</span>
                  <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap text-slate-300">
                    {body}
                  </p>
                </div>
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/20 accent-emerald-400"
                />
                <span>
                  I confirm that I have reviewed this cover letter and want to send this job
                  application via my Gmail account.
                </span>
              </label>

              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  onClick={() => setShowSendConfirm(false)}
                  disabled={sending}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmedGmailSend}
                  disabled={!confirmChecked || sending}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-5 py-2 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-40"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  {sending ? 'Sending via Gmail...' : 'Confirm & Send Email'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
