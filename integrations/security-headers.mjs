// Writes dist/_headers (Cloudflare Pages format) after each build. The Content-Security-Policy
// allows inline scripts by hash, and the hashes are read from the built HTML, so editing an
// inline script can never leave a stale policy behind.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** CSP source expressions for every executable inline script in the given HTML. */
/** @param {string} html @returns {string[]} */
export function inlineScriptHashes(html) {
  const hashes = [];
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attributes)) continue;
    const type = attributes.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1].toLowerCase();
    // Data blocks such as application/ld+json are never executed, so CSP ignores them.
    if (type && type !== 'module' && type !== 'text/javascript') continue;
    hashes.push(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
  return hashes;
}

/** @param {Iterable<string>} scriptHashes */
export function buildHeadersFile(scriptHashes) {
  const policy = [
    "default-src 'self'",
    ["script-src 'self'", ...new Set(scriptHashes)].join(' '),
    // Syntax-highlighted code blocks carry inline style attributes.
    "style-src 'self' 'unsafe-inline'",
    // Release notes may embed badges and screenshots from other hosts.
    "img-src 'self' data: https:",
    "font-src 'self'",
    "media-src 'self'",
    // The release card refreshes itself from the GitHub API.
    "connect-src 'self' https://api.github.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

  return [
    '/*',
    `  Content-Security-Policy: ${policy}`,
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '',
    '# Built assets have content hashes in their names.',
    '/_astro/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
}

/** @returns {import('astro').AstroIntegration} */
export default function securityHeaders() {
  return {
    name: 'vkey-security-headers',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const pages = (await readdir(root, { recursive: true })).filter((file) => file.endsWith('.html'));
        const hashes = new Set();
        for (const page of pages) {
          for (const hash of inlineScriptHashes(await readFile(join(root, page), 'utf8'))) hashes.add(hash);
        }
        await writeFile(join(root, '_headers'), buildHeadersFile(hashes));
        logger.info(`_headers written (${hashes.size} inline script hash${hashes.size === 1 ? '' : 'es'} from ${pages.length} pages)`);
      },
    },
  };
}
