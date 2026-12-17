import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderReleaseMarkdown } from '../src/lib/markdown.mjs';

const context = { title: 'v4.4.0', tag: 'v4.4.0', owner: 'phatMT97', repo: 'VKey' };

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

test('query strings in links and images are escaped exactly once', () => {
  const html = renderReleaseMarkdown('See [report](https://example.com/a?x=1&y=2) ![b](https://img.shields.io/badge/a-b?style=flat&logo=x)');
  assert.match(html, /href="https:\/\/example\.com\/a\?x=1&amp;y=2"/);
  assert.match(html, /src="https:\/\/img\.shields\.io\/badge\/a-b\?style=flat&amp;logo=x"/);
  assert.doesNotMatch(html, /&amp;amp;/);
});

test('only a heading that repeats the release title is dropped', () => {
  assert.equal(renderReleaseMarkdown('# VKey v4.4.0 🚀\r\n\r\nbody', context), '<p>body</p>');
  assert.equal(renderReleaseMarkdown('## v4.4.0 - bản sửa lỗi\n\nbody', context), '<p>body</p>');
  const kept = renderReleaseMarkdown("## What's Changed\n- one", context);
  assert.match(kept, /<h4>What&#39;s Changed<\/h4>/);
  assert.match(kept, /<li>one<\/li>/);
});

test('a quote is one block and an alert keeps its kind', () => {
  const quote = renderReleaseMarkdown('> line one\n> line two\n>\n> - a\n> - b');
  assert.equal(quote.match(/<blockquote/g).length, 1);
  assert.match(quote, /<p>line one line two<\/p>/);
  assert.match(quote, /<ul>\n<li>a<\/li>\n<li>b<\/li>\n<\/ul>/);
  const alert = renderReleaseMarkdown('> [!CAUTION]\n> Sao lưu trước.');
  assert.match(alert, /<blockquote class="alert alert-caution"><p class="alert-title">Thận trọng<\/p>/);
});

test('nested lists, wrapped items and numbering survive', () => {
  const nested = renderReleaseMarkdown('- parent:\n  - child\n    wrapped\n- next');
  assert.equal(nested, '<ul>\n<li>parent:\n<ul>\n<li>child wrapped</li>\n</ul></li>\n<li>next</li>\n</ul>');
  const resumed = renderReleaseMarkdown('1. one\n\n```\ncode\n```\n\n2. two');
  assert.match(resumed, /<ol start="2">\n<li>two<\/li>/);
  const loose = renderReleaseMarkdown('- one\n\n- two');
  assert.equal(loose.match(/<ul>/g).length, 1);
});

test('bare URLs, issue references and mentions become links', () => {
  const html = renderReleaseMarkdown('**Full Changelog**: https://github.com/phatMT97/VKey/compare/v4.3.1...v4.4.0. Fix #229 by @someone (see https://example.com/x).', context);
  assert.match(html, /<a href="https:\/\/github\.com\/phatMT97\/VKey\/compare\/v4\.3\.1\.\.\.v4\.4\.0" [^>]*>v4\.3\.1\.\.\.v4\.4\.0<\/a>\./);
  assert.match(html, /<a href="https:\/\/github\.com\/phatMT97\/VKey\/issues\/229" [^>]*>#229<\/a>/);
  assert.match(html, /<a href="https:\/\/github\.com\/someone" [^>]*>@someone<\/a>/);
  assert.match(html, /<a href="https:\/\/example\.com\/x" [^>]*>https:\/\/example\.com\/x<\/a>\)\./);
  // Without repository context nothing is guessed.
  assert.doesNotMatch(renderReleaseMarkdown('Fix #229 by @someone'), /<a /);
  assert.doesNotMatch(renderReleaseMarkdown('mail a@b.com, màu #fff', context), /<a /);
});

test('emphasis renders, but not inside code or identifiers', () => {
  const html = renderReleaseMarkdown('*Cảm ơn* _bạn_ ~~cũ~~ `a**b**c` user_dictionary_file 2*3*4 [**đậm** `mã`](https://example.com)');
  assert.match(html, /<em>Cảm ơn<\/em> <em>bạn<\/em> <del>cũ<\/del>/);
  assert.match(html, /<code>a\*\*b\*\*c<\/code>/);
  assert.match(html, /user_dictionary_file 2\*3\*4/);
  assert.match(html, /<a [^>]*><strong>đậm<\/strong> <code>mã<\/code><\/a>/);
});

test('collapsible sections are the only raw HTML allowed', () => {
  const html = renderReleaseMarkdown('<details><summary>SHA256 <b>x</b></summary>\n\n`abc`\n\n</details>\n\n</details>\n<img src=x onerror=alert(1)>');
  assert.match(html, /^<details><summary>SHA256 &lt;b&gt;x&lt;\/b&gt;<\/summary>\n<p><code>abc<\/code><\/p>\n<\/details>/);
  assert.equal(html.match(/<\/details>/g).length, 1);
  assert.doesNotMatch(html, /<img/);
  assert.match(renderReleaseMarkdown('<details>\nopen'), /<details>\n<p>open<\/p>\n<\/details>$/);
});

test('unsafe link targets are never emitted', () => {
  const html = renderReleaseMarkdown('[x](javascript:alert(1)) [y](https://ok.example/"onmouseover="alert(1)) <javascript:alert(1)>');
  assert.doesNotMatch(html, /href="javascript/);
  assert.doesNotMatch(html, /"onmouseover="/);
});
