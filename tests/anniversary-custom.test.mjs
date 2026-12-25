import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createJiti } from 'jiti';

const jiti = createJiti(import.meta.url, { interopDefault: true });

const resolvers = await jiti.import('../src/config/resolvers.ts');
const defaults = await jiti.import('../src/config/defaults.ts');
const configEntry = await jiti.import('../src/config.ts');
const anniversaryLogic = await jiti.import('../src/scripts/anniversary/logic.ts');

const {
  DEFAULT_SECTION_ORDER,
  resolveTimers,
  resolveAnniversaries,
  resolveSectionOrder,
  resolveSiteImage,
  withBase,
  stripBasePath,
} = resolvers;
const { DEFAULT_CONFIG } = defaults;
const { CONFIG } = configEntry;
const { getAnniversaryInfo, formatDisplayLabel, renderAnniversaryText } = anniversaryLogic;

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

  it('resolveSectionOrder includes photoWall and loveLetter in narrative order', () => {
    const expectedOrder = ['timers', 'timeline', 'photoWall', 'loveLetter', 'anniversary'];
    assert.deepEqual(DEFAULT_SECTION_ORDER, expectedOrder);
    assert.deepEqual(resolveSectionOrder({}), expectedOrder);
    assert.deepEqual(resolveSectionOrder(CONFIG), expectedOrder);

    const customOrder = resolveSectionOrder({ sectionOrder: ['timeline', 'photoWall'] });
    assert.deepEqual(customOrder, ['timeline', 'photoWall', 'timers', 'loveLetter', 'anniversary']);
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
});
