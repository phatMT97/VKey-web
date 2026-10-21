import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLatestRelease, getDownloadUrl, renderReleaseMarkdown } from '../src/lib/releases.mjs';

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

test('VirusTotal tables preserve report links and escape HTML', () => {
  const html = renderReleaseMarkdown('| File | Detections |\n|---|---:|\n| [VKey.exe](https://www.virustotal.com/gui/file/hash) | 2 |\n| <script>alert(1)</script> | 0 |');
  assert.match(html, /<table><thead>/);
  assert.match(html, /<th scope="col">File<\/th>/);
  assert.match(html, /href="https:\/\/www.virustotal.com\/gui\/file\/hash"/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('release warning text remains visible without raw GitHub alert markers', () => {
  const html = renderReleaseMarkdown('> [!WARNING]\n> **Chưa ký Authenticode**\n>\n> Cập nhật thủ công.');
  assert.match(html, /<strong>Chưa ký Authenticode<\/strong>/);
  assert.match(html, /Cập nhật thủ công/);
  assert.doesNotMatch(html, /\[!WARNING\]/);
});
