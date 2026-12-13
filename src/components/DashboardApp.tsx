'use client';

import { VisitorProfile } from './VisitorProfile';
import { author, publicSession, retrieved } from '@/lib/public-profile';
import { isInternship } from '@/lib/target';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileSearch,
  Filter,
  Kanban,
  Loader2,
  Mail,
  MapPin,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  ApplicationStatus,
  CandidateProfile,
  JobPosting,
  JobSite,
  ScheduleRunLog,
} from '@/lib/types';
import { ScoreRing } from './ScoreRing';
import { ApplicationDrawer } from './ApplicationDrawer';
import { CVParserLab } from './CVParserLab';

const SITES: Array<'All' | JobSite> = [
  'All',
  'Welcome to the Jungle',
  'APEC',
  'France Travail',
  'HelloWork',
  'Indeed',
];

const KANBAN_COLUMNS: Array<{
  id: ApplicationStatus;
  label: string;
  accent: string;
}> = [
  { id: 'discovered', label: 'Discovered', accent: 'border-sky-400/30 text-sky-300' },
  { id: 'reviewing', label: 'AI Graded', accent: 'border-violet-400/30 text-violet-300' },
  { id: 'tailored', label: 'Letter Ready', accent: 'border-amber-400/30 text-amber-300' },
  { id: 'applied', label: 'Applied (Gmail)', accent: 'border-emerald-400/30 text-emerald-300' },
  { id: 'interview', label: 'Interview', accent: 'border-cyan-400/40 text-cyan-200' },
];

const SCHEDULE_SLOTS = ['07:15', '11:15', '15:15', '19:15'];

export function DashboardApp() {
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [runs, setRuns] = useState<ScheduleRunLog[]>([]);
  const [capabilities, setCapabilities] = useState<{
    readOnly: boolean;
    geminiConfigured: boolean;
    gmailConfigured: boolean;
    gmailUserMasked: string | null;
  }>({
    readOnly: true,
    geminiConfigured: false,
    gmailConfigured: false,
    gmailUserMasked: null,
  });

  const [activeNav, setActiveNav] = useState<'feed' | 'kanban' | 'cv' | 'schedule'>(
    'feed'
  );
  const [selectedSite, setSelectedSite] = useState<'All' | JobSite>('All');
  const [selectedRole, setSelectedRole] = useState<string>('All');
  const [minScore, setMinScore] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJob, setSelectedJob] = useState<JobPosting | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function loadState() {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      const data = await res.json();
      setProfile(data.profile);
      setJobs(data.jobs || []);
      setRuns(data.runs || []);
      if (data.capabilities) setCapabilities(data.capabilities);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadState();
  }, []);

  async function handleRunScan() {
    setScanning(true);
    setToast(null);
    try {
      const res = await fetch('/api/jobs/search', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setJobs(data.jobs || []);
        setRuns(data.runs || []);
        setToast(`${data.run.notes} · ${data.run.newJobsAdded} new Live`);
      }
    } finally {
      setScanning(false);
    }
  }

  async function handleMoveStatus(jobId: string, status: ApplicationStatus) {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, status } : j))
    );
    await fetch(`/api/jobs/${jobId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
  }

  function handleJobUpdated(updated: JobPosting) {
    setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
    setSelectedJob(updated);
  }

  const filteredJobs = useMemo(() => {
    return jobs
      .filter((job) => {
        if (!isInternship(job)) return false;
        if (selectedSite !== 'All' && job.site !== selectedSite) return false;
        if (selectedRole !== 'All') {
          const roleToken = selectedRole.toLowerCase().replace('-', '');
          const blob = `${job.title} ${job.tags.join(' ')} ${job.description}`
            .toLowerCase()
            .replace(/-/g, '');
          if (!blob.includes(roleToken.split(' ')[0])) return false;
        }
        const score = job.match?.overallScore ?? 0;
        if (score < minScore && (job.match || minScore > 1)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const hay = `${job.title} ${job.company} ${job.location} ${job.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) => Number(b.isLiveScraped) - Number(a.isLiveScraped) || (b.match?.overallScore ?? 0) - (a.match?.overallScore ?? 0)
      );
  }, [jobs, selectedSite, selectedRole, minScore, searchQuery]);

  const metrics = useMemo(() => {
    const internships = jobs.filter(isInternship);
    const live = internships.filter(j => j.isLiveScraped).length;
    const scored = internships.filter(j => j.match?.overallScore);
    const avg =
      scored.length > 0
        ? (
            scored.reduce((s, j) => s + (j.match?.overallScore ?? 0), 0) /
            scored.length
          ).toFixed(1)
        : '--';
    const highFit = scored.filter((j) => (j.match?.overallScore ?? 0) >= 8.0).length;
    const applied = jobs.filter(
      (j) => j.status === 'applied' || j.status === 'interview'
    ).length;
    return { total: internships.length, live, avg, highFit, applied };
  }, [jobs]);

  if (loading || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060913]">
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm text-cyan-200">
          <Loader2 className="h-5 w-5 animate-spin" />
          Initializing Job Hunter Agent…
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060913] text-slate-100">
      {/* Ambient Radial Glassmorphism Glow Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-cyan-500/15 blur-[130px]" />
        <div className="absolute right-[-120px] top-1/4 h-[460px] w-[460px] rounded-full bg-emerald-500/10 blur-[130px]" />
        <div className="absolute bottom-[-140px] left-1/3 h-[500px] w-[500px] rounded-full bg-indigo-500/15 blur-[140px]" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Branded Top Glass Header */}
        <header className="glass-panel rounded-3xl px-6 py-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/30 to-emerald-400/20 border border-cyan-400/30 shadow-lg shadow-cyan-500/10">
                <Radar className="h-6 w-6 text-cyan-300" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    Job Hunter Agent
                  </h1>
                  <span className="rounded-full border border-cyan-400/30 bg-cyan-500/15 px-3 py-0.5 text-xs font-semibold text-cyan-200">
                    Project by {author}
                  </span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-cyan-400" />
                    {profile.location}
                  </span>
                  <span>•</span>
                  <span>Candidate: {profile.fullName}</span>
                  <span>{profile.targetRoles.join(' · ')}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="glass-card flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs">
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-slate-400">Mode</span>
                <span className="font-mono font-semibold text-emerald-300">
                  {capabilities.readOnly ? 'Browser demo' : 'Local workspace'}
                </span>
              </div>

              <button
                onClick={() => capabilities.readOnly ? setActiveNav('cv') : handleRunScan()}
                disabled={scanning}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-50"
              >
                {scanning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {capabilities.readOnly ? 'Upload PDF / DOCX' : scanning ? 'Scanning 3 Sites...' : 'Scan 3 Sites Now'}
              </button>
            </div>
          </div>

          {/* Primary Navigation Pills */}
          <nav className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            {[
              { id: 'feed', label: 'Internship / Stage', icon: Briefcase, badge: metrics.total },
              { id: 'kanban', label: 'Application Pipeline', icon: Kanban },
              { id: 'cv', label: 'CV Parser Lab (PDF / Word)', icon: FileSearch },
              { id: 'schedule', label: 'Schedule & System', icon: CalendarClock },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() =>
                    setActiveNav(item.id as 'feed' | 'kanban' | 'cv' | 'schedule')
                  }
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-white/15 text-white border border-cyan-400/40 shadow-inner'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 text-cyan-300" />
                  {item.label}
                  {typeof item.badge === 'number' && (
                    <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {capabilities.readOnly && (
          <p className="mt-4 text-xs text-slate-300">
            Real internships retrieved {retrieved} · Availability may change · Local matching · English &amp; French templates
          </p>
        )}
        {/* Toast Notification */}
        {toast && (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {toast}
            </span>
            <button onClick={() => setToast(null)} className="text-emerald-300 hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {/* KPI Metrics Strip */}
        <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            {
              label: 'Paris & Île-de-France internships',
              value: capabilities.readOnly ? `${metrics.live} saved` : `${metrics.live} Live · ${metrics.total - metrics.live} Demo`,
              sub: 'March 2027 · 6 months preferred',
              icon: Briefcase,
              accent: 'text-cyan-300',
            },
            {
              label: 'Avg CV Compatibility',
              value: `${metrics.avg}/10`,
              sub: capabilities.readOnly ? 'Local scoring against this CV' : 'Live and Demo listings',
              icon: Sparkles,
              accent: 'text-emerald-300',
            },
            {
              label: 'High-Fit Roles (≥ 8.0)',
              value: metrics.highFit,
              sub: 'Priority applications',
              icon: TrendingUp,
              accent: 'text-violet-300',
            },
            {
              label: 'Applications Sent',
              value: metrics.applied,
              sub: 'Confirmed Gmail dispatches',
              icon: Mail,
              accent: 'text-amber-300',
            },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="glass-card rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">{kpi.label}</span>
                  <Icon className={`h-4 w-4 ${kpi.accent}`} />
                </div>
                <p className={`mt-2 text-2xl font-extrabold font-mono ${kpi.accent}`}>
                  {kpi.value}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{kpi.sub}</p>
              </div>
            );
          })}
        </section>

        {/* MAIN VIEW CONTENT */}
        <main className="mt-6">
          {activeNav === 'feed' && (
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="glass-panel rounded-2xl p-4 space-y-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by title, company, or skill (e.g. Brand, Shopify, LVMH)..."
                      className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-10 pr-4 text-xs text-white placeholder-slate-500 focus:border-cyan-400/50 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <Filter className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-slate-400">Min Score:</span>
                    <input
                      type="range"
                      min={1}
                      max={9}
                      step={0.5}
                      value={minScore}
                      onChange={(e) => setMinScore(Number(e.target.value))}
                      className="accent-cyan-400"
                    />
                    <span className="w-10 font-mono font-bold text-cyan-300">
                      {minScore.toFixed(1)}
                    </span>
                  </div>
                </div>

                {/* Site + Role Pills */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SITES.filter(site => !capabilities.readOnly || site === 'All' || jobs.some(j => j.site === site)).map((site) => (
                      <button
                        key={site}
                        onClick={() => setSelectedSite(site)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                          selectedSite === site
                            ? 'border border-cyan-400/40 bg-cyan-500/20 text-cyan-200'
                            : 'border border-white/10 bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {site}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {['All', ...profile.targetRoles].map((role) => (
                      <button
                        key={role}
                        onClick={() => setSelectedRole(role)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                          selectedRole === role
                            ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                            : 'border border-white/10 bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Job Cards Grid */}
              {filteredJobs.length === 0 ? (
                <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-400">
                  No jobs match your current filters. Try another keyword or a lower minimum score.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredJobs.map((job) => (
                    <div
                      key={job.id}
                      onClick={() => setSelectedJob(job)}
                      className="glass-card glass-card-hover cursor-pointer rounded-2xl p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                                {job.site} · {capabilities.readOnly ? 'Snapshot' : job.isLiveScraped ? 'Live' : 'Demo'}
                              </span>
                              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                                {job.contractType}
                              </span>
                              {job.salary && (
                                <span className="text-[11px] font-medium text-emerald-300">
                                  {job.salary}
                                </span>
                              )}
                            </div>
                            <h3 className="text-base font-bold text-white leading-snug">
                              {job.title}
                            </h3>
                            <p className="text-xs text-slate-300">
                              {job.company} •{' '}
                              <span className="text-slate-400">{job.location}</span>
                            </p>
                          </div>

                          <ScoreRing score={job.match?.overallScore ?? 0} size={58} />
                        </div>

                        <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">
                          {job.description}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {job.tags.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                        <span className="text-[11px] capitalize text-slate-400">
                          Status:{' '}
                          <span className="font-semibold text-slate-200">
                            {job.status}
                          </span>
                        </span>

                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          Open AI Studio →
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeNav === 'kanban' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
              {KANBAN_COLUMNS.map((col) => {
                const colJobs = jobs.filter((j) => j.status === col.id && (isInternship(j) || j.status !== 'discovered'));
                return (
                  <div
                    key={col.id}
                    className="glass-panel flex min-h-[420px] flex-col rounded-2xl p-3.5"
                  >
                    <div
                      className={`mb-3 flex items-center justify-between border-b pb-2.5 ${col.accent}`}
                    >
                      <span className="text-xs font-bold uppercase tracking-wider">
                        {col.label}
                      </span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px]">
                        {colJobs.length}
                      </span>
                    </div>

                    <div className="space-y-3 flex-1">
                      {colJobs.map((job) => (
                        <div
                          key={job.id}
                          className="glass-card rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              onClick={() => setSelectedJob(job)}
                              className="text-left text-xs font-bold text-white hover:text-cyan-300"
                            >
                              {job.title}
                            </button>
                            <span className="shrink-0 font-mono text-xs font-bold text-emerald-300">
                              {job.match?.overallScore?.toFixed(1) ?? '--'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {job.company} • {job.site} · {capabilities.readOnly ? 'Snapshot' : job.isLiveScraped ? 'Live' : 'Demo'}
                          </p>
                          <select
                            disabled={capabilities.readOnly}
                            value={job.status}
                            onChange={(e) =>
                              handleMoveStatus(
                                job.id,
                                e.target.value as ApplicationStatus
                              )
                            }
                            className="w-full rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-slate-300 focus:outline-none"
                          >
                            {KANBAN_COLUMNS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                Move to: {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {capabilities.readOnly && (
            <div hidden={activeNav !== 'cv'}>
              <VisitorProfile profile={profile} onView={() => setActiveNav('feed')} onChange={upload => {
                const session = publicSession(jobs, upload);
                setSelectedJob(null);
                setProfile(session.profile);
                setJobs(session.jobs);
                setMinScore(1);
                setSearchQuery('');
                setSelectedRole('All');
                setSelectedSite('All');
              }} />
            </div>
          )}

          {activeNav === 'cv' && !capabilities.readOnly && (
            <CVParserLab
              profile={profile}
              onProfileSaved={(updated, regraded) => {
                setProfile(updated);
                setSelectedJob(null);
                if (!regraded && updated.cvVersion !== profile.cvVersion) {
                  setJobs(prev => prev.map(j => ({ ...j, match: undefined, coverLetter: undefined, coverLetters: {} })));
                }
                if (regraded) loadState();
              }}
            />
          )}

          {activeNav === 'schedule' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* 4x Daily Schedule Card */}
                <div className="glass-panel rounded-2xl p-5 lg:col-span-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-bold text-white">
                        Optional GitHub Actions schedule
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        Requires separate setup. Scheduled scans report counts only.
                      </p>
                    </div>
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                      Optional
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {SCHEDULE_SLOTS.map((slot, i) => (
                      <div
                        key={slot}
                        className="glass-card rounded-xl border-cyan-400/20 p-3.5 text-center"
                      >
                        <p className="text-[10px] font-semibold uppercase text-slate-400">
                          Run #{i + 1}
                        </p>
                        <p className="mt-1 font-mono text-lg font-extrabold text-cyan-300">
                          {slot}
                        </p>
                        <p className="text-[11px] text-slate-500">UTC</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {SITES.slice(1).map((site) => (
                      <span
                        key={site}
                        className="rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300"
                      >
                        {site} · {site === 'APEC' || site === 'Indeed' ? 'Demo only' : 'Search'}
                      </span>
                    ))}
                  </div>
                </div>

                {/* System & Security Health Card */}
                <div className="glass-panel rounded-2xl p-5 space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Integrations & Safety
                  </h3>

                  <div className="glass-card rounded-xl p-3 text-xs flex items-center justify-between">
                    <span className="text-slate-300">Gemini AI Grading</span>
                    <span
                      className={`font-semibold ${
                        capabilities.geminiConfigured
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      {capabilities.geminiConfigured ? 'Configured' : 'Local scoring'}
                    </span>
                  </div>

                  <div className="glass-card rounded-xl p-3 text-xs flex items-center justify-between">
                    <span className="text-slate-300">Gmail SMTP Sender</span>
                    <span
                      className={`font-semibold ${
                        capabilities.gmailConfigured
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      {capabilities.gmailConfigured
                        ? capabilities.gmailUserMasked || 'Ready'
                        : 'Disabled'}
                    </span>
                  </div>

                  <div className="glass-card rounded-xl p-3 text-xs text-slate-300">
                    <span className="font-semibold text-cyan-300">
                      Human-in-the-Loop Gate:
                    </span>{' '}
                    Gmail applications require explicit confirmation modal approval before
                    sending.
                  </div>
                </div>
              </div>

              {/* Execution History Table */}
              <div className="glass-panel rounded-2xl p-5">
                <h3 className="text-sm font-bold text-white">Recent Search Runs</h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="pb-2.5 pr-4">Timestamp</th>
                        <th className="pb-2.5 pr-4">Trigger</th>
                        <th className="pb-2.5 pr-4">Found</th>
                        <th className="pb-2.5 pr-4">New</th>
                        <th className="pb-2.5 pr-4">Avg Score</th>
                        <th className="pb-2.5">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-slate-300">
                      {runs.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-400">
                            {new Date(r.timestamp).toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-4">
                            <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] uppercase">
                              {r.trigger}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 font-mono">{r.totalFound}</td>
                          <td className="py-2.5 pr-4 font-mono text-emerald-300">
                            +{r.newJobsAdded}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-cyan-300">
                            {r.avgScore ? r.avgScore + '/10' : '—'}
                          </td>
                          <td className="py-2.5 text-slate-400">{r.sitesQueried.length === 5 ? 'Legacy scan (includes Demo)' : r.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* AI Application Studio Drawer */}
      <ApplicationDrawer
        key={selectedJob?.id + ":" + profile.cvVersion}
        cvVersion={profile.cvVersion}
        job={selectedJob}
        readOnly={capabilities.readOnly}
        gmailConfigured={capabilities.gmailConfigured}
        defaultLanguage={profile.defaultLanguage || 'en'}
        onClose={() => setSelectedJob(null)}
        onJobUpdated={handleJobUpdated}
      />
    </div>
  );
}
