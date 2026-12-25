/**
 * Love Page — 配置入口
 *
 * 说明：
 * - 类型定义位于 ./config/types.ts
 * - 默认配置位于 ./config/defaults.ts
 * - 合并与环境变量解析位于 ./config/merge.ts
 * - 业务解析函数位于 ./config/resolvers.ts
 * - 个人内容配置位于项目根目录 config.personal.json
 * - 合并优先级：DEFAULT_CONFIG -> config.personal.json -> VITE_LOVE_CONFIG_JSON
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_CONFIG } from './config/defaults';
import { deepMerge, isPlainObject, parseEnvConfigPatch } from './config/merge';
import { type Config, type ConfigPatch } from './config/types';
import { encryptPassword, isEncryptedPassword } from './passwordCipher';

export type {
  AnniversaryEasterEggTemplates,
  AnniversaryMark,
  Config,
  ConfigPatch,
  DaysMatterConfig,
  LoveLetterConfig,
  Milestone,
  MonthlyChapter,
  MonthlyPhoto,
  MusicConfig,
  MusicPlayMode,
  MusicStartPolicy,
  MusicTrack,
  PasswordBruteForceProtectionConfig,
  PasswordConfig,
  PrivacyConfig,
  Photo,
  SecretSurpriseBlessing,
  SecretSurpriseConfig,
  SectionKey,
  StartupImage,
  StatItem,
  StatsMode,
  TimeMark,
  WishItem,
} from './config/types';

export {
  DEFAULT_SECTION_ORDER,
  resolveAnniversaries,
  resolveDaysMatter,
  resolveIosStartupImages,
  resolveMonthlyChapters,
  resolveMotto,
  resolveMusic,
  resolvePrivacySettings,
  resolveQuotes,
  resolveSectionOrder,
  resolveSiteImage,
  resolveSiteLogo,
  resolveStatsMode,
  resolveTimers,
  stripBasePath,
  withBase,
} from './config/resolvers';

function protectPassword(password: string): string {
  if (!password) return '';
  if (isEncryptedPassword(password)) return password;
  return encryptPassword(password);
}

function loadPersonalConfigPatch(): ConfigPatch {
  const candidates = [path.resolve(process.cwd(), 'config.personal.json')];

  try {
    if (import.meta.url.startsWith('file:')) {
      const moduleDir = path.dirname(fileURLToPath(import.meta.url));
      candidates.push(path.resolve(moduleDir, '..', 'config.personal.json'));
    }
  } catch {
    // Ignore URL resolution errors in non-file bundle contexts
  }

  const configPath = candidates.find((candidate) => {
    try {
      return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });

  if (!configPath) return {};

  try {
    const raw = fs.readFileSync(configPath, 'utf-8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw) as unknown;
    if (!isPlainObject(parsed)) {
      throw new Error('must be a JSON object');
    }
    return parsed as ConfigPatch;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error';
    throw new Error(`[CONFIG] Failed to parse config.personal.json: ${reason}`);
  }
}

const PERSONAL_CONFIG_PATCH = loadPersonalConfigPatch();
const ENV_CONFIG_PATCH = parseEnvConfigPatch(
  import.meta.env?.VITE_LOVE_CONFIG_JSON ?? process.env.VITE_LOVE_CONFIG_JSON,
);
const RAW_CONFIG: Config = deepMerge(
  deepMerge(DEFAULT_CONFIG, PERSONAL_CONFIG_PATCH),
  ENV_CONFIG_PATCH,
);

if (RAW_CONFIG.passwordConfig?.enabled && RAW_CONFIG.passwordConfig.password) {
  RAW_CONFIG.passwordConfig.password = protectPassword(RAW_CONFIG.passwordConfig.password);
}

export const CONFIG: Config = RAW_CONFIG;
