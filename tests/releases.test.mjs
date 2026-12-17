import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  countDownloads, formatFileSize, formatReleaseDate, getAssetSha256, getCachedLatestRelease,
  getDownloadAsset, getDownloadUrl, getLatestRelease, getStableReleases, parseRelease,
} from '../src/lib/releases.mjs';

const base = 'https://github.com/phatMT97/VKey/releases';
const release = {
  tag_name: 'v4.3.0', name: 'v4.3.0', body: 'Latest notes',
  html_url: `${base}/tag/v4.3.0`, published_at: '2026-10-21T10:24:32Z', assets: [
    { name: 'VKeyBrowserHost.exe', browser_download_url: `${base}/download/v4.3.0/VKeyBrowserHost.exe` },
    { name: 'VKeyClassic.zip', browser_download_url: `${base}/download/v4.3.0/VKeyClassic.zip` },
    { name: 'VKey.zip', browser_download_url: `${base}/download/v4.3.0/VKey.zip` },
  ],
};

test('page refresh fetches current release without a browser token or cached HTML', async () => {
  let requested;
  const result = await getLatestRelease('phatMT97', 'VKey', {
    fetchImpl: async (url, options) => {
      requested = { url, options };
      return new Response(JSON.stringify(release));
    },
  });
  assert.equal(result.tag_name, 'v4.3.0');
  assert.equal(requested.options.cache, 'no-store');
  assert.equal(requested.options.headers.Authorization, undefined);
  assert.equal(requested.url, 'https://api.github.com/repos/phatMT97/VKey/releases/latest');
});

test('rate limits and network failures preserve the static release fallback', async () => {
  assert.equal(await getLatestRelease('phatMT97', 'VKey', {
    fetchImpl: async () => new Response('', { status: 403 }),
  }), null);
  assert.equal(await getLatestRelease('phatMT97', 'VKey', {
    fetchImpl: async () => { throw new Error('offline'); },
  }), null);
});

test('download buttons select the Sciter application archive, not a companion or Classic', () => {
  assert.equal(getDownloadUrl(release), `${base}/download/v4.3.0/VKey.zip`);
  assert.equal(getDownloadUrl({ ...release, assets: [] }), release.html_url);
});

test('untrusted URLs and malformed release data cannot replace the page', async () => {
  const load = (data) => getLatestRelease('phatMT97', 'VKey', { fetchImpl: async () => new Response(JSON.stringify(data)) });
  assert.equal(await load({ ...release, html_url: 'javascript:alert(1)' }), null);
  assert.equal(await load({ ...release, published_at: 'invalid' }), null);
  assert.equal(await load({ ...release, html_url: 'https://example.com/releases/tag/v4.3.0' }), null);
  const filtered = await load({ ...release, assets: [{ name: 'VKey.zip', browser_download_url: 'javascript:alert(1)' }] });
  assert.equal(getDownloadUrl(filtered), release.html_url);
});

test('Classic gets its own archive, with size and checksum only when GitHub reports valid ones', async () => {
  const sha = 'd226b9dceb19eaeac5bfbc19853d2acd633c294404d60d43695cdc06ebce7722';
  const parsed = parseRelease({ ...release, assets: [
    { name: 'VKey-x64.zip', browser_download_url: `${base}/download/v4.3.0/VKey-x64.zip`, size: 5566760, digest: 'sha256:not-a-digest' },
    { name: 'VKeyClassic-x64.zip', browser_download_url: `${base}/download/v4.3.0/VKeyClassic-x64.zip`, size: 1043786, digest: `sha256:${sha}` },
  ] }, 'phatMT97', 'VKey');
  assert.equal(getDownloadUrl(parsed, 'classic'), `${base}/download/v4.3.0/VKeyClassic-x64.zip`);
  assert.equal(getAssetSha256(getDownloadAsset(parsed, 'classic')), sha);
  assert.equal(getAssetSha256(getDownloadAsset(parsed, 'standard')), null);
  assert.equal(formatFileSize(5566760), '5,3 MB');
  assert.equal(formatFileSize(93696), '92 KB');
  assert.equal(formatFileSize(1043786), '1 MB');
  assert.equal(getDownloadAsset({ ...parsed, assets: [] }, 'classic'), null);
});

test('release history lists stable releases newest first and counts archive downloads only', async () => {
  const entry = (tag, published_at, extra = {}) => ({ ...release, tag_name: tag, name: tag, published_at,
    html_url: `${base}/tag/${tag}`, assets: [
      { name: 'VKey.zip', browser_download_url: `${base}/download/${tag}/VKey.zip`, download_count: 100 },
      { name: 'VKey.zip.sha256', browser_download_url: `${base}/download/${tag}/VKey.zip.sha256`, download_count: 7 },
    ], ...extra });
  const list = [
    entry('pre-4.4', '2026-12-15T00:00:00Z', { prerelease: true }),
    entry('v4.2.0', '2026-07-05T00:00:00Z'),
    entry('v4.3.0', '2026-10-21T00:00:00Z'),
    entry('draft', '2026-12-16T00:00:00Z', { draft: true }),
    { tag_name: 'broken' },
  ];
  const releases = await getStableReleases('phatMT97', 'VKey', { fetchImpl: async () => new Response(JSON.stringify(list)) });
  assert.deepEqual(releases.map((item) => item.tag_name), ['v4.3.0', 'v4.2.0']);
  assert.equal(countDownloads(releases), 200);
  assert.equal(await getStableReleases('phatMT97', 'VKey', { fetchImpl: async () => new Response('', { status: 403 }) }), null);
});

test('a recent release is reused from storage and revalidated before use', async () => {
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response(JSON.stringify(release)); };
  const options = { storage, fetchImpl, maxAgeMs: 1000 };
  assert.equal((await getCachedLatestRelease('phatMT97', 'VKey', { ...options, now: 5000 })).tag_name, 'v4.3.0');
  assert.equal((await getCachedLatestRelease('phatMT97', 'VKey', { ...options, now: 5500 })).tag_name, 'v4.3.0');
  assert.equal(calls, 1);
  await getCachedLatestRelease('phatMT97', 'VKey', { ...options, now: 7000 });
  assert.equal(calls, 2);

  // A tampered cache entry must never reach the page.
  const [key] = memory.keys();
  memory.set(key, JSON.stringify({ savedAt: 7000, release: { ...release, html_url: 'javascript:alert(1)' } }));
  const fresh = await getCachedLatestRelease('phatMT97', 'VKey', { ...options, now: 7100 });
  assert.equal(fresh.html_url, release.html_url);
  assert.equal(calls, 3);

  // Blocked storage still yields a release.
  const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal((await getCachedLatestRelease('phatMT97', 'VKey', { storage: blocked, fetchImpl })).tag_name, 'v4.3.0');
});

test('release dates use Vietnam time on every machine', () => {
  const original = process.env.TZ;
  try {
    for (const zone of ['UTC', 'America/Los_Angeles', 'Asia/Ho_Chi_Minh']) {
      process.env.TZ = zone;
      assert.equal(formatReleaseDate('2026-10-21T18:24:32Z'), '22 tháng 10, 2026');
    }
  } finally {
    if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  }
});
