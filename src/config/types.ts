import type { LocaleCode } from '../i18n/locales';

export interface Milestone {
  date: string;
  label: string;
  icon: string;
  story?: string;
  photo?: string;
  photos?: string[];
}

export interface Photo {
  url: string;
  caption?: string;
  type?: 'image' | 'video';
  fit?: 'cover' | 'contain';
  poster?: string;
  date?: string;
  location?: string;
}

export interface LoveLetterConfig {
  enabled?: boolean;
  title?: string;
  envelopeHint?: string;
  greeting?: string;
  paragraphs: string[];
  signature?: string;
  date?: string;
}

export interface MonthlyPhoto {
  url: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface MonthlyChapter {
  month: number;
  monthLabel: string;
  monthEn?: string;
  title: string;
  subtitle?: string;
  photos: MonthlyPhoto[];
}

export interface SecretSurpriseBlessing {
  badge?: string;
  title?: string;
  paragraphs?: string[];
  closing?: string;
}

export interface SecretSurpriseConfig {
  enabled?: boolean;
  unlockAt: string;
  previewKey?: string;
  badge?: string;
  title?: string;
  lockedSubtitle?: string;
  lockedHint?: string;
  lockedClickMessage?: string;
  unlockedTitle?: string;
  unlockedSubtitle?: string;
  openButtonText?: string;
  modalBadge?: string;
  modalTitle?: string;
  modalIntro?: string;
  celebrateMessage?: string;
  blessing?: SecretSurpriseBlessing;
}

export interface TimeMark {
  label: string;
  icon: string;
  date: string;
}

export interface DaysMatterConfig {
  enabled?: boolean;
  title: string;
  startDate: string;
  backgroundImage?: string;
  footerLabel?: string;
}

export interface AnniversaryEasterEggTemplates {
  normal?: string;
  soon?: string;
  today?: string;
  celebrate?: string;
}

export interface AnniversaryMark {
  label: string;
  icon: string;
  date: string;
  easterEggTemplates?: AnniversaryEasterEggTemplates;
}

export interface StatItem {
  label: string;
  value: string | number;
  icon?: string;
}

export interface WishItem {
  text: string;
  done?: boolean;
}

export interface StartupImage {
  src: string;
  media?: string;
}

export interface MusicTrack {
  id: string;
  src: string;
  title: string;
  artist?: string;
  tags?: string[];
  weight?: number;
}

export type StatsMode = 'auto' | 'manual' | 'hybrid';
export type SectionKey =
  | 'todaySummary'
  | 'stats'
  | 'timers'
  | 'daysMatter'
  | 'timeline'
  | 'photoWall'
  | 'loveLetter'
  | 'secretSurprise'
  | 'anniversary'
  | 'wishes';
export type MusicPlayMode = 'single' | 'sequence' | 'shuffle';
export type MusicStartPolicy = 'first' | 'last' | 'random';

export interface MusicConfig {
  enabled: boolean;
  autoPlay: boolean;
  playMode: MusicPlayMode;
  allowModeSwitch: boolean;
  startPolicy: MusicStartPolicy;
  volume: number;
  rememberState: boolean;
  smartShuffleWindow: number;
  tracks: MusicTrack[];
}

export interface PrivacyConfig {
  privateMode?: boolean;
  noIndex?: boolean;
}

export interface PasswordBruteForceProtectionConfig {
  enabled?: boolean;
  freeAttempts?: number;
  baseLockSeconds?: number;
  maxLockSeconds?: number;
  failureResetMinutes?: number;
}

export interface PasswordConfig {
  enabled: boolean;
  password?: string;
  hint?: string;
  successMessage?: string;
  errorMessage?: string;
  bruteForceProtection?: PasswordBruteForceProtectionConfig;
}

export interface Config {
  boy: string;
  girl: string;
  loveDate: string;
  marriageDate?: string;
  avatars?: {
    boy?: string;
    girl?: string;
  };
  anniversaryBadge?: string;
  milestones: Milestone[];
  motto?: string;
  quotes: string[];
  music: MusicConfig;
  secretMessage: string;
  photos: Photo[];
  monthlyChapters?: MonthlyChapter[];
  loveLetter?: LoveLetterConfig;
  secretSurprise?: SecretSurpriseConfig;
  footerText?: string;
  googleAnalyticsId: string;
  siteUrl: string;
  siteName?: string;
  siteLocale?: LocaleCode;
  seoDescription?: string;
  siteImage?: string;
  siteLogo?: string;
  iosStartupImages?: StartupImage[];
  shareTemplates?: string[];
  stats?: StatItem[];
  statsMode?: StatsMode;
  /** 是否在数字区显示本机访问次数，默认 false */
  statsShowVisitCount?: boolean;
  wishes?: WishItem[];
  timers?: TimeMark[];
  daysMatter?: DaysMatterConfig;
  anniversaries?: AnniversaryMark[];
  includeDefaultAnniversaries?: boolean;
  anniversaryCountdownThreshold?: number;
  anniversarySortOrder?: 'asc' | 'desc' | 'default';
  loadingLabel?: string;
  defaultTheme?: 'light' | 'dark' | 'auto';
  /** 主内容区块的显示顺序；未列出的区块按默认顺序追加，显隐仍由 sections 控制 */
  sectionOrder?: SectionKey[];
  sections?: {
    todaySummary?: boolean;
    stats?: boolean;
    timeline?: boolean;
    timers?: boolean;
    daysMatter?: boolean;
    photoWall?: boolean;
    loveLetter?: boolean;
    secretSurprise?: boolean;
    anniversary?: boolean;
    wishes?: boolean;
    themeToggle?: boolean;
    share?: boolean;
  };
  privacy?: PrivacyConfig;
  welcomeMessage?: string;
  enableWelcomeMessage?: boolean;
  passwordConfig?: PasswordConfig;
}

export type ConfigPatch = Partial<Config>;
