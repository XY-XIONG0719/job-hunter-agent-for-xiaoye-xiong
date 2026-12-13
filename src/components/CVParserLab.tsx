'use client';

import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Loader2,
  Save,
  Sparkles,
  UploadCloud,
  AlertCircle,
} from 'lucide-react';
import { CandidateProfile, CoverLetterLanguage } from '@/lib/types';

interface CVParserLabProps {
  profile: CandidateProfile;
  onProfileSaved: (profile: CandidateProfile, regraded?: boolean) => void;
}

export function CVParserLab({ profile, onProfileSaved }: CVParserLabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cvText, setCvText] = useState(profile.cvText);
  const [targetRolesText, setTargetRolesText] = useState(profile.targetRoles.join(', '));
  const [location, setLocation] = useState(profile.location);
  const [email, setEmail] = useState(profile.email);
  const [defaultLanguage, setDefaultLanguage] = useState<CoverLetterLanguage>(
    profile.defaultLanguage || 'en'
  );
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseStats, setParseStats] = useState<{
    fileName: string;
    fileType: string;
    wordCount: number;
    charCount: number;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  async function handleFileUpload(file: File) {
    setParsing(true);
    setStatusMsg(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('applyToProfile', 'true');

      const res = await fetch('/api/cv/parse', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse CV');

      const parsed = data.parsed;
      setCvText(parsed.text);
      if (parsed.detectedEmail) setEmail(parsed.detectedEmail);
      setParseStats({
        fileName: parsed.fileName,
        fileType: parsed.fileType.toUpperCase(),
        wordCount: parsed.wordCount,
        charCount: parsed.charCount,
      });

      const updatedProfile: CandidateProfile = {
        ...profile,
        cvFileName: parsed.fileName,
        cvText: parsed.text,
        email: parsed.detectedEmail || email,
        detectedSkills:
          parsed.detectedSkills.length > 0
            ? parsed.detectedSkills
            : profile.detectedSkills,
        updatedAt: new Date().toISOString(),
      };
      onProfileSaved(updatedProfile, false);
      setStatusMsg({
        type: 'ok',
        text: `Parsed ${parsed.fileName} (${parsed.fileType.toUpperCase()}, ${parsed.wordCount} words) and extracted ${parsed.detectedSkills.length} marketing skills.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'CV upload failed',
      });
    } finally {
      setParsing(false);
    }
  }

  async function handleSaveAndRegrade(regrade = true) {
    setSaving(true);
    setStatusMsg(null);
    try {
      const roles = targetRolesText
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);

      const res = await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: {
            ...profile,
            cvText,
            location,
            email,
            defaultLanguage,
            targetRoles: roles.length > 0 ? roles : profile.targetRoles,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save profile');

      if (regrade) {
        await fetch('/api/jobs/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ regradeAll: true }),
        });
      }

      onProfileSaved(data.profile, regrade);
      setStatusMsg({
        type: 'ok',
        text: regrade
          ? 'Profile saved and all job matches re-graded against your CV!'
          : 'Profile & CV text saved.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Privacy note */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-cyan-400/20 px-5 py-3.5 text-xs text-slate-300">
        <div>
          <span className="font-semibold text-cyan-300">Local & Runtime Privacy:</span>{' '}
          Uploaded CVs are processed in memory/local runtime database (<code>data/db.json</code>{' '}
          or Vercel <code>/tmp</code>) and are excluded from GitHub via{' '}
          <code>.gitignore</code>.
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-slate-300">
          Node.js PDF & Word Parser
        </span>
      </div>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            statusMsg.type === 'ok'
              ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Upload Zone & Preferences */}
        <div className="space-y-5 lg:col-span-5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) handleFileUpload(dropped);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="glass-panel cursor-pointer rounded-2xl border-2 border-dashed border-cyan-400/30 p-7 text-center transition hover:border-cyan-400/60 hover:bg-cyan-500/[0.04]"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.doc,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300">
              {parsing ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <UploadCloud className="h-7 w-7" />
              )}
            </div>
            <h3 className="mt-4 text-base font-bold text-white">
              {parsing ? 'Extracting CV Text...' : 'Upload PDF or Word CV'}
            </h3>
            <p className="mt-1.5 text-xs text-slate-400">
              Drag & drop or click to upload <strong>.pdf</strong>, <strong>.docx</strong>,{' '}
              <strong>.doc</strong>, or <strong>.txt</strong> (max 10 MB)
            </p>
            {parseStats && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
                <FileText className="h-3.5 w-3.5" />
                <span>
                  {parseStats.fileName} • {parseStats.fileType} • {parseStats.wordCount} words
                </span>
              </div>
            )}
          </div>

          {/* Search & Cover Letter Preferences */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">
              Search & Application Preferences
            </h3>

            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Target Roles (comma separated)
              </label>
              <input
                type="text"
                value={targetRolesText}
                onChange={(e) => setTargetRolesText(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-xs text-white focus:border-cyan-400/50 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-xs text-white focus:border-cyan-400/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Reply-To Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@example.com"
                  className="w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-xs text-white focus:border-cyan-400/50 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-400">
                Default Cover Letter Language
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDefaultLanguage('en')}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    defaultLanguage === 'en'
                      ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-200'
                      : 'border-white/10 bg-white/5 text-slate-400'
                  }`}
                >
                  🇬🇧 English (Default)
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultLanguage('fr')}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                    defaultLanguage === 'fr'
                      ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-200'
                      : 'border-white/10 bg-white/5 text-slate-400'
                  }`}
                >
                  🇫🇷 Français
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs text-slate-400">
                Auto-Detected Marketing & E-Commerce Skills
              </p>
              <div className="flex flex-wrap gap-1.5">
                {profile.detectedSkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] text-cyan-200"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Extracted CV Text Viewer & Editor */}
        <div className="glass-panel flex flex-col rounded-2xl p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Extracted CV Content ({profile.cvFileName || 'Active CV'})
              </h3>
              <p className="text-xs text-slate-400">
                Used by Gemini to grade every job 1–10 and tailor cover letters.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSaveAndRegrade(false)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
              <button
                onClick={() => handleSaveAndRegrade(true)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Save & Re-grade Jobs
              </button>
            </div>
          </div>

          <textarea
            value={cvText}
            onChange={(e) => setCvText(e.target.value)}
            rows={20}
            className="flex-1 w-full rounded-xl border border-white/10 bg-black/40 p-4 font-mono text-xs leading-relaxed text-slate-200 focus:border-cyan-400/50 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
