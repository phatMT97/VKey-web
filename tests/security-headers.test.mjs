import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildHeadersFile, inlineScriptHashes } from '../integrations/security-headers.mjs';

const hashOf = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

test('only executable inline scripts are hashed', () => {
  const html = `<head><script>theme()</script><script type="application/ld+json">{"a":1}</script>
    <script type="module" src="/_astro/a.js"></script></head><body><script type="module">guide()</script></body>`;
  assert.deepEqual(inlineScriptHashes(html), [hashOf('theme()'), hashOf('guide()')]);
});

test('the policy allows the hashed scripts and nothing inline beyond them', () => {
  const headers = buildHeadersFile([hashOf('a'), hashOf('a'), hashOf('b')]);
  const policy = headers.match(/Content-Security-Policy: (.+)/)[1];
  assert.match(policy, new RegExp(`script-src 'self' ${hashOf('a').replace(/[+/]/g, '\\$&')} ${hashOf('b').replace(/[+/]/g, '\\$&')};`));
  assert.doesNotMatch(policy.match(/script-src [^;]+/)[0], /unsafe-inline/);
  assert.match(policy, /connect-src 'self' https:\/\/api\.github\.com/);
  // Cloudflare Pages rejects header lines longer than 2,000 characters.
  for (const line of headers.split('\n')) assert.ok(line.length < 2000);
});
