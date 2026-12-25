import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createJiti } from 'jiti';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

const jiti = createJiti(import.meta.url, { interopDefault: true });

const resolvers = await jiti.import('../src/config/resolvers.ts');
const defaults = await jiti.import('../src/config/defaults.ts');
const configEntry = await jiti.import('../src/config.ts');
const anniversaryLogic = await jiti.import('../src/scripts/anniversary/logic.ts');
const surpriseLogic = await jiti.import('../src/scripts/surprise/logic.ts');
const daysMatterLogic = await jiti.import('../src/scripts/daysMatter/logic.ts');
const zhMessagesEntry = await jiti.import('../src/i18n/messages/zh-CN.ts');

const {
  DEFAULT_SECTION_ORDER,
  resolveTimers,
  resolveDaysMatter,
  resolveAnniversaries,
  resolveMonthlyChapters,
  resolveSectionOrder,
  resolveSiteImage,
  withBase,
  stripBasePath,
} = resolvers;
const { DEFAULT_CONFIG } = defaults;
const { CONFIG } = configEntry;
const { getAnniversaryInfo, formatDisplayLabel, renderAnniversaryText } = anniversaryLogic;
const { getSurpriseCountdown, isPreviewUnlocked, formatLockedToast } = surpriseLogic;
const { diffYearMonthDay } = daysMatterLogic;
const { MESSAGES_ZH_CN } = zhMessagesEntry;

describe('1st Anniversary custom configuration & resolvers', () => {
  it('resolveTimers emits no marriage items when marriageDate is omitted', () => {
    const timers = resolveTimers({ loveDate: '2026-01-01' });
    assert.equal(timers.length, 1);
    assert.equal(timers[0].date, '2026-01-01');
    assert.ok(
      !timers.some((t) => /结婚|婚姻|marriage|wedding/i.test(t.label)),
      `Unexpected marriage timer found: ${JSON.stringify(timers)}`,
    );

    const resolvedFromConfig = resolveTimers(CONFIG);
    assert.equal(resolvedFromConfig.length, 1);
    assert.ok(
      !resolvedFromConfig.some((t) => /结婚|婚姻|marriage|wedding/i.test(t.label)),
      `Unexpected marriage timer in CONFIG: ${JSON.stringify(resolvedFromConfig)}`,
    );
  });

  it('resolveAnniversaries emits no marriage items when marriageDate is omitted', () => {
    const anniversaries = resolveAnniversaries({ loveDate: '2026-01-01' });
    assert.equal(anniversaries.length, 1);
    assert.equal(anniversaries[0].date, '2026-01-01');
    assert.ok(
      !anniversaries.some((a) => /结婚|婚姻|marriage|wedding/i.test(a.label)),
      `Unexpected marriage anniversary found: ${JSON.stringify(anniversaries)}`,
    );

    const resolvedFromConfig = resolveAnniversaries(CONFIG);
    assert.equal(resolvedFromConfig.length, 1);
    assert.ok(
      !resolvedFromConfig.some((a) => /结婚|婚姻|marriage|wedding/i.test(a.label)),
      `Unexpected marriage anniversary in CONFIG: ${JSON.stringify(resolvedFromConfig)}`,
    );
    assert.equal(DEFAULT_CONFIG.marriageDate, undefined);
    assert.equal(CONFIG.marriageDate, undefined);
  });

  it('getAnniversaryInfo returns { gap: 0, nth: 1 } on 2027-01-01 for 2026-01-01', () => {
    const info = getAnniversaryInfo(
      '2026-01-01',
      '相恋纪念日',
      new Date('2027-01-01T00:00:05+08:00'),
    );
    assert.equal(info.gap, 0);
    assert.equal(info.nth, 1);
    assert.equal(info.label, '相恋纪念日');

    const displayLabel = formatDisplayLabel(info.label, info.nth);
    assert.equal(displayLabel, '第 1 个相恋纪念日');

    const anniversaryEntry = resolveAnniversaries(CONFIG)[0];
    const celebrateText = renderAnniversaryText(anniversaryEntry, 'celebrate', {
      label: info.label,
      displayLabel,
      gap: info.gap,
      nth: info.nth,
    });
    assert.ok(celebrateText.includes('第 1 个相恋纪念日'));
  });

  it('resolveSectionOrder uses couple-space default order while preserving custom keys', () => {
    const expectedOrder = ['timers', 'daysMatter', 'photoWall', 'secretSurprise'];
    assert.deepEqual(DEFAULT_SECTION_ORDER, expectedOrder);
    assert.deepEqual(resolveSectionOrder({}), expectedOrder);
    assert.deepEqual(resolveSectionOrder(CONFIG), expectedOrder);

    const customOrder = resolveSectionOrder({ sectionOrder: ['timeline', 'photoWall', 'loveLetter'] });
    assert.deepEqual(customOrder, ['timeline', 'photoWall', 'loveLetter', 'timers', 'daysMatter', 'secretSurprise']);
  });

  it('diffYearMonthDay computes exact DaysMatter calendar years/months/days and Chinese weekday', () => {
    // Exact match to user's DaysMatter screenshot on 2026-12-04
    const dec04 = diffYearMonthDay('2021-10-06', new Date('2026-12-04T12:00:00+08:00'));
    assert.equal(dec04.years, 5);
    assert.equal(dec04.months, 1);
    assert.equal(dec04.days, 28);
    assert.equal(dec04.weekday, '星期三');
    assert.equal(dec04.formattedStartDate, '2021-10-06');
    assert.equal(dec04.totalDays, 1885);

    // Exact match on 2026-12-25 with live HH/MM/SS clock
    const dec25 = diffYearMonthDay('2021-10-06', new Date('2026-12-25T16:08:09+08:00'), {
      timeZoneOffsetMinutes: 480,
    });
    assert.equal(dec25.years, 5);
    assert.equal(dec25.months, 2);
    assert.equal(dec25.days, 19);
    assert.equal(dec25.hours, '16');
    assert.equal(dec25.minutes, '08');
    assert.equal(dec25.seconds, '09');
    assert.equal(dec25.weekday, '星期三');
    assert.equal(dec25.totalDays, 1906);

    // Exact anniversary day (2026-10-06 -> 5y 0m 0d)
    const exactAnniv = diffYearMonthDay('2021-10-06', new Date('2026-10-06T12:00:00+08:00'));
    assert.equal(exactAnniv.years, 5);
    assert.equal(exactAnniv.months, 0);
    assert.equal(exactAnniv.days, 0);

    // Month-end borrowing across leap February
    const leapEdge = diffYearMonthDay('2024-01-31', new Date('2024-03-01T12:00:00+08:00'));
    assert.equal(leapEdge.years, 0);
    assert.equal(leapEdge.months, 1);
    assert.equal(leapEdge.days, 1);

    // Fixed UTC+8 offset works identically regardless of runner timezone
    const midnightCst = diffYearMonthDay('2021-10-06', new Date('2026-12-25T00:05:00+08:00'), {
      timeZoneOffsetMinutes: 480,
    });
    assert.equal(midnightCst.years, 5);
    assert.equal(midnightCst.months, 2);
    assert.equal(midnightCst.days, 19);

    // resolveDaysMatter prefixes background image with base path
    const resolvedDm = resolveDaysMatter(CONFIG, '/anniversary-1st');
    assert.ok(resolvedDm, 'resolveDaysMatter should resolve configured DaysMatter card');
    assert.equal(resolvedDm.startDate, '2021-10-06');
    assert.equal(resolvedDm.title, '得偿所愿已经');
    assert.equal(resolvedDm.footerLabel, '万事如意 · 好事发生');
    assert.equal(resolvedDm.backgroundImage, '/anniversary-1st/daysmatter-bg.webp');
  });

  it('resolveSiteImage handles leading video entries via poster or first image fallback', () => {
    const siteUrl = 'https://love.example.com';

    // Leading video WITH poster -> uses poster
    const withPoster = resolveSiteImage({
      siteUrl,
      photos: [
        { url: '/videos/01.mp4', type: 'video', poster: '/videos/01-poster.webp' },
        { url: '/photos/01.webp', type: 'image' },
      ],
    });
    assert.equal(withPoster, 'https://love.example.com/videos/01-poster.webp');

    // Leading video WITHOUT poster -> falls back to first image
    const withoutPoster = resolveSiteImage({
      siteUrl,
      photos: [
        { url: '/videos/01.mp4', type: 'video' },
        { url: '/photos/01.webp', type: 'image' },
      ],
    });
    assert.equal(withoutPoster, 'https://love.example.com/photos/01.webp');

    // Video detected by extension even without explicit type:'video'
    const byExtension = resolveSiteImage({
      siteUrl,
      photos: [
        { url: '/videos/02.mp4' },
        { url: '/photos/02.webp' },
      ],
    });
    assert.equal(byExtension, 'https://love.example.com/photos/02.webp');

    // Only videos with no posters -> falls back to /og.png
    const fallbackOg = resolveSiteImage({
      siteUrl,
      photos: [{ url: '/videos/01.mp4', type: 'video' }],
    });
    assert.equal(fallbackOg, 'https://love.example.com/og.png');
  });

  it('withBase and stripBasePath handle GitHub Pages subpath hosting without double-prefixing', () => {
    assert.equal(withBase('/photos/01.webp', '/anniversary-1st'), '/anniversary-1st/photos/01.webp');
    assert.equal(withBase('/photos/01.webp', '/anniversary-1st/'), '/anniversary-1st/photos/01.webp');
    assert.equal(withBase('/avatars/boy.webp', '/anniversary-1st'), '/anniversary-1st/avatars/boy.webp');
    assert.equal(withBase('/videos/01.mp4', '/anniversary-1st'), '/anniversary-1st/videos/01.mp4');
    assert.equal(withBase('/favicon.svg', '/anniversary-1st'), '/anniversary-1st/favicon.svg');
    assert.equal(withBase('/manifest.webmanifest', '/anniversary-1st'), '/anniversary-1st/manifest.webmanifest');
    assert.equal(withBase('/', '/anniversary-1st'), '/anniversary-1st/');

    // Already prefixed -> untouched (no double prefix)
    assert.equal(
      withBase('/anniversary-1st/photos/01.webp', '/anniversary-1st'),
      '/anniversary-1st/photos/01.webp',
    );
    assert.equal(withBase('/anniversary-1st', '/anniversary-1st'), '/anniversary-1st');
    // Distinct prefix that happens to share characters -> still prefixed
    assert.equal(
      withBase('/anniversary-1st-extra/01.webp', '/anniversary-1st'),
      '/anniversary-1st/anniversary-1st-extra/01.webp',
    );

    // External URLs, data URIs, hashes, empty strings, root base -> untouched
    assert.equal(withBase('https://cdn.example.com/a.webp', '/anniversary-1st'), 'https://cdn.example.com/a.webp');
    assert.equal(withBase('http://example.com/a.webp', '/anniversary-1st'), 'http://example.com/a.webp');
    assert.equal(withBase('data:image/png;base64,abc', '/anniversary-1st'), 'data:image/png;base64,abc');
    assert.equal(withBase('//cdn.example.com/a.webp', '/anniversary-1st'), '//cdn.example.com/a.webp');
    assert.equal(withBase('#photoWallSection', '/anniversary-1st'), '#photoWallSection');
    assert.equal(withBase('', '/anniversary-1st'), '');
    assert.equal(withBase('/photos/01.webp', '/'), '/photos/01.webp');
    assert.equal(withBase('/', '/'), '/');

    // stripBasePath avoids double-prefixing Astro.url.pathname with siteUrl
    assert.equal(stripBasePath('/anniversary-1st/', '/anniversary-1st'), '/');
    assert.equal(stripBasePath('/anniversary-1st', '/anniversary-1st'), '/');
    assert.equal(stripBasePath('/anniversary-1st/en-us/', '/anniversary-1st'), '/en-us/');
    assert.equal(stripBasePath('/anniversary-1st/zh-cn/', '/anniversary-1st'), '/zh-cn/');
    assert.equal(stripBasePath('/en-us/', '/'), '/en-us/');
  });

  it('getSurpriseCountdown respects UTC+8 unlock boundary accurately across dates and midnight', () => {
    const unlockAt = '2027-01-01T00:00:00+08:00';

    // 2026-12-25 12:30:15 UTC+8 -> 6 days, 11h, 29m, 45s remaining
    const christmas = getSurpriseCountdown(unlockAt, new Date('2026-12-25T12:30:15+08:00'));
    assert.equal(christmas.unlocked, false);
    assert.equal(christmas.days, 6);
    assert.equal(christmas.hours, '11');
    assert.equal(christmas.minutes, '29');
    assert.equal(christmas.seconds, '45');
    assert.ok(christmas.remainingMs > 0);

    // 2026-12-25 00:00:00 UTC+8 -> exactly 7 days remaining
    const christmasStart = getSurpriseCountdown(unlockAt, new Date('2026-12-25T00:00:00+08:00'));
    assert.equal(christmasStart.unlocked, false);
    assert.equal(christmasStart.days, 7);
    assert.equal(christmasStart.hours, '00');
    assert.equal(christmasStart.minutes, '00');
    assert.equal(christmasStart.seconds, '00');

    // 1 second before midnight: 2026-12-31T23:59:59+08:00
    const oneSecBefore = getSurpriseCountdown(unlockAt, new Date('2026-12-31T23:59:59+08:00'));
    assert.equal(oneSecBefore.unlocked, false);
    assert.equal(oneSecBefore.remainingMs, 1000);
    assert.equal(oneSecBefore.days, 0);
    assert.equal(oneSecBefore.hours, '00');
    assert.equal(oneSecBefore.minutes, '00');
    assert.equal(oneSecBefore.seconds, '01');

    // Sub-second before midnight stays locked and displays 01s instead of 00s
    const halfSecBefore = getSurpriseCountdown(unlockAt, new Date('2026-12-31T23:59:59.500+08:00'));
    assert.equal(halfSecBefore.unlocked, false);
    assert.equal(halfSecBefore.remainingMs, 500);
    assert.equal(halfSecBefore.seconds, '01');

    // Exact unlock timestamp: 2027-01-01T00:00:00+08:00
    const exactUnlock = getSurpriseCountdown(unlockAt, new Date('2027-01-01T00:00:00+08:00'));
    assert.equal(exactUnlock.unlocked, true);
    assert.equal(exactUnlock.remainingMs, 0);
    assert.equal(exactUnlock.days, 0);
    assert.equal(exactUnlock.hours, '00');
    assert.equal(exactUnlock.minutes, '00');
    assert.equal(exactUnlock.seconds, '00');

    // After unlock timestamp
    const afterUnlock = getSurpriseCountdown(unlockAt, new Date('2027-01-02T08:00:00+08:00'));
    assert.equal(afterUnlock.unlocked, true);
    assert.equal(afterUnlock.remainingMs, 0);

    // formatLockedToast substitutes remaining countdown cleanly
    const toast = formatLockedToast(christmas);
    assert.ok(toast.includes('6 天 11 时 29 分 45 秒'), `Unexpected toast: ${toast}`);
    const customToast = formatLockedToast(
      oneSecBefore,
      '再等 {days} 天 {hours} 时 {minutes} 分 {seconds} 秒哦',
    );
    assert.equal(customToast, '再等 0 天 00 时 00 分 01 秒哦');
  });

  it('isPreviewUnlocked requires exact match against non-empty trimmed previewKey', () => {
    assert.equal(isPreviewUnlocked('?preview=2027', '2027'), true);
    assert.equal(isPreviewUnlocked('?foo=bar&preview=2027&baz=1', '2027'), true);
    assert.equal(isPreviewUnlocked('preview=2027', ' 2027 '), true);

    assert.equal(isPreviewUnlocked('?preview=2026', '2027'), false);
    assert.equal(isPreviewUnlocked('?preview=20270', '2027'), false);
    assert.equal(isPreviewUnlocked('?preview=2027 ', '2027'), false);
    assert.equal(isPreviewUnlocked('', '2027'), false);
    assert.equal(isPreviewUnlocked('?preview=2027', ''), false);
    assert.equal(isPreviewUnlocked('?preview=2027', '   '), false);
    assert.equal(isPreviewUnlocked('?preview=', ''), false);
    assert.equal(isPreviewUnlocked('?preview=2027', undefined), false);
  });

  it('monthlyChapters are chronologically ordered, prefix cleanly with withBase, and all /memories/*.webp files exist on disk', () => {
    const rawChapters = CONFIG.monthlyChapters ?? [];
    assert.equal(rawChapters.length, 11, `Expected 11 authentic chapters (Jan-Apr, Jun-Dec), got ${rawChapters.length}`);

    const expectedMonths = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12];
    assert.deepEqual(
      rawChapters.map((c) => c.month),
      expectedMonths,
      'monthlyChapters must be strictly ordered chronologically (Jan -> Dec without fabricating May)',
    );

    const resolved = resolveMonthlyChapters(CONFIG, '/anniversary-1st');
    assert.equal(resolved.length, expectedMonths.length);

    let totalPhotos = 0;
    for (let i = 0; i < resolved.length; i++) {
      const chapter = resolved[i];
      if (i > 0) {
        assert.ok(chapter.month > resolved[i - 1].month, 'Resolved chapters must stay strictly increasing');
      }
      assert.ok(chapter.photos.length > 0, `Chapter ${chapter.month} must have at least 1 photo`);

      for (const photo of chapter.photos) {
        totalPhotos += 1;
        assert.ok(
          photo.url.startsWith('/anniversary-1st/memories/') && photo.url.endsWith('.webp'),
          `Resolved monthly photo URL must use /anniversary-1st/memories/*.webp: ${photo.url}`,
        );
        assert.ok(
          !photo.url.includes('/anniversary-1st/anniversary-1st'),
          `Double base prefix found in ${photo.url}`,
        );
        const relPath = stripBasePath(photo.url, '/anniversary-1st').replace(/^\/+/, '');
        const diskPath = path.join(PROJECT_ROOT, 'public', relPath);
        assert.ok(
          fs.existsSync(diskPath) && fs.statSync(diskPath).isFile(),
          `Missing memory asset on disk: ${diskPath}`,
        );
      }
    }

    assert.equal(totalPhotos, 15, `Expected 15 total unique monthly photos, got ${totalPhotos}`);
    const aprChapter = resolved.find((c) => c.month === 4);
    assert.ok(aprChapter, 'April Zhuhai chapter must exist');
    assert.equal(aprChapter.photos.length, 1, 'April Zhuhai chapter should have exactly 1 photo (m04-1.webp)');
    assert.equal(aprChapter.photos[0].url, '/anniversary-1st/memories/m04-1.webp');
    assert.equal(
      fs.existsSync(path.join(PROJECT_ROOT, 'public', 'memories', 'm04-2.webp')),
      false,
      'public/memories/m04-2.webp should be deleted',
    );
    assert.equal(
      fs.existsSync(path.join(PROJECT_ROOT, 'public', 'memories', 'm06-1.webp')),
      true,
      'public/memories/m06-1.webp must remain intact',
    );
  });

  it('homepage photos are 6 captionless pure images on disk with stitched hands diptych, updated heading & celebration text', () => {
    const photos = CONFIG.photos ?? [];
    assert.equal(photos.length, 6, `Expected 6 homepage gallery photos, got ${photos.length}`);
    assert.deepEqual(
      photos.map((p) => p.url),
      ['/photos/01.webp', '/photos/02.webp', '/photos/03.webp', '/photos/05.webp', '/photos/07.webp', '/photos/08.webp'],
    );
    for (const p of photos) {
      assert.equal(p.type, 'image');
      assert.ok(!p.url.includes('/videos/'), `Unexpected video URL in photos: ${p.url}`);
      assert.ok(!p.caption, `Homepage photo should not have caption: ${JSON.stringify(p)}`);
      assert.ok(!p.date, `Homepage photo should not have date footer: ${JSON.stringify(p)}`);
      const diskPath = path.join(PROJECT_ROOT, 'public', p.url.replace(/^\/+/, ''));
      assert.ok(fs.existsSync(diskPath) && fs.statSync(diskPath).isFile(), `Missing photo on disk: ${diskPath}`);
    }
    assert.equal(fs.existsSync(path.join(PROJECT_ROOT, 'public', 'photos', '04.webp')), false, 'public/photos/04.webp should be deleted');
    assert.equal(fs.existsSync(path.join(PROJECT_ROOT, 'public', 'photos', '06.webp')), false, 'public/photos/06.webp should be deleted');
    const dmBgPath = path.join(PROJECT_ROOT, 'public', 'daysmatter-bg.webp');
    assert.ok(fs.existsSync(dmBgPath) && fs.statSync(dmBgPath).isFile(), `Missing daysmatter-bg.webp: ${dmBgPath}`);
    assert.equal(fs.existsSync(path.join(PROJECT_ROOT, 'public', 'videos')), false, 'public/videos should be deleted');
    assert.equal(MESSAGES_ZH_CN.sections.photoWall, '甜蜜瞬间');
    assert.equal(CONFIG.secretSurprise?.celebrateMessage, '从2026到2027');
    assert.ok(
      !String(CONFIG.secretSurprise?.lockedSubtitle ?? '').includes('回忆绘本'),
      'lockedSubtitle should not contain 回忆绘本',
    );
    const diptychPhoto = photos.find((p) => p.url === '/photos/05.webp');
    assert.equal(diptychPhoto?.fit, 'contain', '/photos/05.webp should use fit: contain');
  });
});
