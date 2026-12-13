export type JobSite =
  | 'Welcome to the Jungle'
  | 'APEC'
  | 'France Travail'
  | 'HelloWork'
  | 'Indeed';

export type ApplicationStatus =
  | 'discovered'
  | 'reviewing'
  | 'tailored'
  | 'applied'
  | 'interview';

export type CoverLetterLanguage = 'en' | 'fr';

export interface ScoreBreakdown {
  skills: number;      // 1-10
  experience: number;  // 1-10
  roleFit: number;     // 1-10
  locationLang: number; // 1-10
}

export interface CVSuggestionItem {
  id: string;
  section: string;
  original: string;
  suggested: string;
  reason: string;
  approved?: boolean;
}

export interface MatchAnalysis {
  overallScore: number; // 1.0 - 10.0
  breakdown: ScoreBreakdown;
  strengths: string[];
  gaps: string[];
  missingKeywords: string[];
  strategicAngle: string;
  cvSuggestions: CVSuggestionItem[];
  analyzedAt: string;
  engine: 'gemini' | 'heuristic';
  cvVersion?: string;
}

export interface CoverLetterDraft {
  language: CoverLetterLanguage;
  subject: string;
  body: string;
  generatedAt: string;
  engine: 'gemini' | 'template';
  cvVersion?: string;
}

export interface JobPosting {
  id: string;
  title: string;
  company: string;
  location: string;
  contractType: string;
  salary?: string;
  site: JobSite;
  url: string;
  recipientEmail: string;
  publishedAt?: string;
  description: string;
  requirements: string[];
  tags: string[];
  status: ApplicationStatus;
  isLiveScraped: boolean;
  match?: MatchAnalysis;
  coverLetter?: CoverLetterDraft;
  coverLetters?: Partial<Record<CoverLetterLanguage, CoverLetterDraft>>;
  appliedAt?: string;
  emailMessageId?: string;
}

export interface CandidateProfile {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  targetRoles: string[];
  defaultLanguage: CoverLetterLanguage;
  cvFileName?: string;
  cvText: string;
  cvVersion?: string;
  detectedSkills: string[];
  updatedAt: string;
}

export interface ScheduleRunLog {
  id: string;
  timestamp: string;
  trigger: 'cron' | 'manual';
  totalFound: number;
  newJobsAdded: number;
  sitesQueried: JobSite[];
  liveSitesCount: number;
  avgScore: number;
  notes: string;
}

export interface AppDatabase {
  profile: CandidateProfile;
  jobs: JobPosting[];
  runs: ScheduleRunLog[];
}
