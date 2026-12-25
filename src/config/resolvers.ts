import type {
  AnniversaryMark,
  Config,
  DaysMatterConfig,
  MonthlyChapter,
  MonthlyPhoto,
  MusicConfig,
  MusicPlayMode,
  MusicStartPolicy,
  MusicTrack,
  Photo,
  PrivacyConfig,
  SectionKey,
  StartupImage,
  StatsMode,
  TimeMark,
} from './types';

function uniqueMarks<T extends { label: string; icon: string; date: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.label}|${item.icon}|${item.date}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function resolveMotto(config: Pick<Config, 'motto' | 'quotes'>): string {
  return config.motto ?? config.quotes?.[0] ?? '';
}

export function resolveQuotes(config: Pick<Config, 'motto' | 'quotes'>): string[] {
  const normalizedQuotes = (config.quotes ?? []).map((q) => q.trim()).filter(Boolean);
  if (normalizedQuotes.length > 0) return Array.from(new Set(normalizedQuotes));
  const motto = config.motto?.trim();
  return motto ? [motto] : [];
}

function resolvePlayMode(value: unknown): MusicPlayMode {
  return value === 'single' || value === 'sequence' || value === 'shuffle' ? value : 'single';
}

function resolveStartPolicy(value: unknown): MusicStartPolicy {
  return value === 'first' || value === 'last' || value === 'random' ? value : 'first';
}

function resolveNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function resolveBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function resolveTracks(tracks: unknown): MusicTrack[] {
  if (!Array.isArray(tracks)) return [];

  const seen = new Set<string>();
  const normalized: MusicTrack[] = [];

  for (const item of tracks) {
    if (!item || typeof item !== 'object') continue;

    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const src = typeof item.src === 'string' ? item.src.trim() : '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!id || !src || !title) continue;

    const key = `${id}|${src}|${title}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const track: MusicTrack = { id, src, title };

    const artist = typeof item.artist === 'string' ? item.artist.trim() : '';
    if (artist) track.artist = artist;

    if (Array.isArray(item.tags)) {
      const tags = (item.tags as unknown[])
        .filter((tag): tag is string => typeof tag === 'string')
        .map((tag: string) => tag.trim())
        .filter(Boolean);
      if (tags.length > 0) track.tags = Array.from(new Set(tags));
    }

    if (typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight > 0) {
      track.weight = item.weight;
    }

    normalized.push(track);
  }

  return normalized;
}

export function resolveMusic(config: Pick<Config, 'music'>): MusicConfig {
  const music = config.music;
  return {
    enabled: resolveBool(music?.enabled, true),
    autoPlay: resolveBool(music?.autoPlay, true),
    playMode: resolvePlayMode(music?.playMode),
    allowModeSwitch: resolveBool(music?.allowModeSwitch, true),
    startPolicy: resolveStartPolicy(music?.startPolicy),
    volume: Math.min(1, Math.max(0, resolveNumber(music?.volume, 0.7))),
    rememberState: resolveBool(music?.rememberState, true),
    smartShuffleWindow: Math.max(1, Math.floor(resolveNumber(music?.smartShuffleWindow, 3))),
    tracks: resolveTracks(music?.tracks),
  };
}

function defaultAnniversaries(config: Pick<Config, 'loveDate'>): AnniversaryMark[] {
  return [{ label: '相恋纪念日', icon: '💕', date: config.loveDate }];
}

function defaultTimers(config: Pick<Config, 'loveDate'>): TimeMark[] {
  return [{ label: '相恋时光', icon: '💕', date: config.loveDate }];
}

export function resolveTimers(
  config: Pick<Config, 'loveDate' | 'marriageDate' | 'timers'>,
): TimeMark[] {
  if (!config.timers?.length) {
    return uniqueMarks(defaultTimers(config));
  }

  return uniqueMarks(config.timers);
}

export function resolveAnniversaries(
  config: Pick<Config, 'loveDate' | 'marriageDate' | 'anniversaries' | 'includeDefaultAnniversaries'>,
): AnniversaryMark[] {
  const shouldIncludeDefaults = config.includeDefaultAnniversaries ?? !(config.anniversaries?.length);
  const base = shouldIncludeDefaults ? defaultAnniversaries(config) : [];
  return uniqueMarks([...base, ...(config.anniversaries ?? [])]);
}

function normalizeAssetUrl(siteUrl: string, value?: string): string | null {
  const normalizedValue = value?.trim();
  if (!normalizedValue) return null;
  if (normalizedValue.startsWith('http')) return normalizedValue;
  return `${siteUrl}${normalizedValue.startsWith('/') ? '' : '/'}${normalizedValue}`;
}

function isVideoPhoto(photo: Photo): boolean {
  if (photo.type === 'video') return true;
  const normalized = photo.url?.trim().toLowerCase() ?? '';
  return /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/.test(normalized);
}

export function resolveSiteImage(config: Pick<Config, 'siteUrl' | 'siteImage' | 'photos'>): string {
  const siteUrl = config.siteUrl.endsWith('/') ? config.siteUrl.slice(0, -1) : config.siteUrl;
  const imageByConfig = normalizeAssetUrl(siteUrl, config.siteImage);
  if (imageByConfig) return imageByConfig;

  const photos = config.photos ?? [];
  if (photos.length > 0) {
    const first = photos[0];
    if (first) {
      if (isVideoPhoto(first)) {
        const firstPoster = normalizeAssetUrl(siteUrl, first.poster);
        if (firstPoster) return firstPoster;
      } else {
        const firstUrl = normalizeAssetUrl(siteUrl, first.url);
        if (firstUrl) return firstUrl;
      }
    }

    for (const item of photos) {
      if (!item || isVideoPhoto(item)) continue;
      const imageUrl = normalizeAssetUrl(siteUrl, item.url);
      if (imageUrl) return imageUrl;
    }

    for (const item of photos) {
      if (!item) continue;
      const posterUrl = normalizeAssetUrl(siteUrl, item.poster);
      if (posterUrl) return posterUrl;
    }
  }

  return `${siteUrl}/og.png`;
}

export function resolveSiteLogo(config: Pick<Config, 'siteUrl' | 'siteLogo' | 'siteImage' | 'photos'>): string {
  const siteUrl = config.siteUrl.endsWith('/') ? config.siteUrl.slice(0, -1) : config.siteUrl;
  return normalizeAssetUrl(siteUrl, config.siteLogo) ?? resolveSiteImage(config);
}

export function resolveIosStartupImages(
  config: Pick<Config, 'siteUrl' | 'iosStartupImages' | 'siteImage' | 'photos'>,
): Array<{ href: string; media?: string }> {
  const siteUrl = config.siteUrl.endsWith('/') ? config.siteUrl.slice(0, -1) : config.siteUrl;
  const rawImages = Array.isArray(config.iosStartupImages) ? config.iosStartupImages : [];
  const seen = new Set<string>();
  const images: Array<{ href: string; media?: string }> = [];

  for (const item of rawImages) {
    if (!item || typeof item !== 'object') continue;
    const startupImage = item as StartupImage;
    const href = normalizeAssetUrl(siteUrl, startupImage.src);
    if (!href) continue;

    const media = startupImage.media?.trim();
    const key = `${href}|${media || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);

    images.push(media ? { href, media } : { href });
  }

  if (images.length > 0) return images;
  return [{ href: resolveSiteImage(config) }];
}

export const DEFAULT_SECTION_ORDER: SectionKey[] = [
  'timers',
  'daysMatter',
  'photoWall',
  'secretSurprise',
];

const ALL_SECTION_KEYS: SectionKey[] = [
  'todaySummary',
  'stats',
  'timers',
  'daysMatter',
  'timeline',
  'photoWall',
  'loveLetter',
  'secretSurprise',
  'anniversary',
  'wishes',
];

export function resolveSectionOrder(config: Pick<Config, 'sectionOrder'>): SectionKey[] {
  const order: SectionKey[] = [];
  for (const key of config.sectionOrder ?? []) {
    if (ALL_SECTION_KEYS.includes(key) && !order.includes(key)) order.push(key);
  }
  for (const key of DEFAULT_SECTION_ORDER) {
    if (!order.includes(key)) order.push(key);
  }
  return order;
}

export function resolveStatsMode(config: Pick<Config, 'statsMode'>): StatsMode {
  if (config.statsMode === 'auto' || config.statsMode === 'manual' || config.statsMode === 'hybrid') {
    return config.statsMode;
  }
  return 'hybrid';
}

function getDefaultBaseUrl(): string {
  try {
    const base = import.meta.env.BASE_URL;
    return typeof base === 'string' && base.trim() ? base : '/';
  } catch {
    return '/';
  }
}

function normalizeBasePrefix(baseUrl?: string): string {
  const raw = (baseUrl ?? getDefaultBaseUrl()).trim();
  const withoutTrailing = raw.replace(/\/+$/, '');
  if (!withoutTrailing || withoutTrailing === '/') return '';
  return withoutTrailing.startsWith('/') ? withoutTrailing : `/${withoutTrailing}`;
}

export function withBase(path: string, baseUrl?: string): string {
  const trimmed = typeof path === 'string' ? path.trim() : '';
  if (!trimmed) return '';
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(trimmed)) return trimmed;
  if (!trimmed.startsWith('/')) return trimmed;

  const prefix = normalizeBasePrefix(baseUrl);
  if (!prefix) return trimmed;
  if (trimmed === prefix || trimmed.startsWith(`${prefix}/`)) return trimmed;
  if (trimmed === '/') return `${prefix}/`;
  return `${prefix}${trimmed}`;
}

export function stripBasePath(pathname: string, baseUrl?: string): string {
  const trimmed = typeof pathname === 'string' ? pathname.trim() : '';
  if (!trimmed) return '/';
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const prefix = normalizeBasePrefix(baseUrl);
  if (!prefix) return normalized;
  if (normalized === prefix) return '/';
  if (normalized.startsWith(`${prefix}/`)) {
    return normalized.slice(prefix.length) || '/';
  }
  return normalized;
}

const MONTH_LABELS_ZH = [
  '一月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
];

const MONTH_LABELS_EN = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

export function resolveMonthlyChapters(
  config: Pick<Config, 'monthlyChapters'>,
  baseUrl?: string,
): MonthlyChapter[] {
  const raw = Array.isArray(config.monthlyChapters) ? config.monthlyChapters : [];
  const normalized: MonthlyChapter[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const month = typeof item.month === 'number' && Number.isFinite(item.month)
      ? Math.trunc(item.month)
      : 0;
    if (month < 1 || month > 12) continue;

    const rawPhotos = Array.isArray(item.photos) ? item.photos : [];
    const photos: MonthlyPhoto[] = [];
    for (const photo of rawPhotos) {
      if (!photo || typeof photo !== 'object') continue;
      const rawUrl = typeof photo.url === 'string' ? photo.url.trim() : '';
      if (!rawUrl) continue;
      const resolved: MonthlyPhoto = {
        url: withBase(rawUrl, baseUrl),
      };
      const caption = typeof photo.caption === 'string' ? photo.caption.trim() : '';
      if (caption) resolved.caption = caption;
      if (typeof photo.width === 'number' && Number.isFinite(photo.width) && photo.width > 0) {
        resolved.width = photo.width;
      }
      if (typeof photo.height === 'number' && Number.isFinite(photo.height) && photo.height > 0) {
        resolved.height = photo.height;
      }
      photos.push(resolved);
    }

    const monthLabel =
      typeof item.monthLabel === 'string' && item.monthLabel.trim()
        ? item.monthLabel.trim()
        : MONTH_LABELS_ZH[month - 1] || `${month}月`;
    const monthEn =
      typeof item.monthEn === 'string' && item.monthEn.trim()
        ? item.monthEn.trim()
        : MONTH_LABELS_EN[month - 1] || '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';

    const chapter: MonthlyChapter = {
      month,
      monthLabel,
      monthEn,
      title,
      photos,
    };
    if (subtitle) chapter.subtitle = subtitle;
    normalized.push(chapter);
  }

  return normalized.sort((a, b) => a.month - b.month);
}

export interface ResolvedDaysMatterConfig {
  enabled: boolean;
  title: string;
  startDate: string;
  backgroundImage: string;
  footerLabel: string;
}

export function resolveDaysMatter(
  config: Pick<Config, 'daysMatter'>,
  baseUrl?: string,
): ResolvedDaysMatterConfig | null {
  const raw: DaysMatterConfig | undefined = config.daysMatter;
  if (!raw || raw.enabled === false) return null;
  const startDate = typeof raw.startDate === 'string' ? raw.startDate.trim() : '';
  if (!startDate) return null;

  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : '得偿所愿已经';
  const backgroundImage = raw.backgroundImage ? withBase(raw.backgroundImage, baseUrl) : '';
  const footerLabel =
    typeof raw.footerLabel === 'string' && raw.footerLabel.trim()
      ? raw.footerLabel.trim()
      : '万事如意 · 好事发生';

  return {
    enabled: true,
    title,
    startDate,
    backgroundImage,
    footerLabel,
  };
}

export function resolvePrivacySettings(
  config: Pick<Config, 'privacy'>,
): Required<Pick<PrivacyConfig, 'privateMode' | 'noIndex'>> {
  return {
    privateMode: config.privacy?.privateMode !== false,
    noIndex: config.privacy?.noIndex !== false,
  };
}
