export interface SurpriseCountdown {
  targetMs: number;
  remainingMs: number;
  unlocked: boolean;
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
}

const DEFAULT_LOCKED_TOAST_TEMPLATE =
  '🤫 秘密还在封存中哦，再等 {days} 天 {hours} 时 {minutes} 分 {seconds} 秒就能打开啦～';

export function getSurpriseCountdown(
  unlockAt: string,
  now: Date = new Date(),
): SurpriseCountdown {
  const normalizedUnlockAt = typeof unlockAt === 'string' ? unlockAt.trim() : '';
  const targetMs = Date.parse(normalizedUnlockAt);
  const nowMs =
    now instanceof Date && Number.isFinite(now.getTime()) ? now.getTime() : Date.now();

  if (!Number.isFinite(targetMs)) {
    return {
      targetMs: Number.NaN,
      remainingMs: 0,
      unlocked: false,
      days: 0,
      hours: '00',
      minutes: '00',
      seconds: '00',
    };
  }

  const remainingMs = Math.max(0, targetMs - nowMs);
  const unlocked = remainingMs <= 0;
  const totalSeconds = unlocked ? 0 : Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = String(Math.floor((totalSeconds % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return {
    targetMs,
    remainingMs,
    unlocked,
    days,
    hours,
    minutes,
    seconds,
  };
}

export function isPreviewUnlocked(search: string, previewKey?: string): boolean {
  const normalizedKey = typeof previewKey === 'string' ? previewKey.trim() : '';
  if (!normalizedKey) return false;
  if (typeof search !== 'string' || !search.trim()) return false;

  try {
    const query = search.startsWith('?') ? search : `?${search}`;
    const params = new URLSearchParams(query);
    const value = params.get('preview');
    return value === normalizedKey;
  } catch {
    return false;
  }
}

export function formatLockedToast(
  countdown: SurpriseCountdown,
  template?: string,
): string {
  const rawTemplate =
    typeof template === 'string' && template.trim()
      ? template.trim()
      : DEFAULT_LOCKED_TOAST_TEMPLATE;

  if (/\{(days|hours|minutes|seconds)\}/.test(rawTemplate)) {
    return rawTemplate
      .replace(/\{days\}/g, String(countdown.days))
      .replace(/\{hours\}/g, countdown.hours)
      .replace(/\{minutes\}/g, countdown.minutes)
      .replace(/\{seconds\}/g, countdown.seconds);
  }

  return `${rawTemplate}（再等 ${countdown.days} 天 ${countdown.hours} 时 ${countdown.minutes} 分 ${countdown.seconds} 秒）`;
}
