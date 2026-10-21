/** @param {string} value */
function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** @param {string} value */
function escapeAttribute(value) {
  return escapeHtml(value).replaceAll('`', '&#96;');
}

/** @param {string} value */
function isSafeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** @param {string} value */
function renderInlineMarkdown(value) {
  let html = escapeHtml(value.replaceAll('—', ' - ').replaceAll('–', '-'));

  html = html.replace(/\[!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)\]\((https?:\/\/[^\s)]+)\)/g, (_match, alt, imageUrl, linkUrl) => {
    if (!isSafeUrl(imageUrl) || !isSafeUrl(linkUrl)) return '';
    return `<a href="${escapeAttribute(linkUrl)}" target="_blank" rel="noreferrer"><img src="${escapeAttribute(imageUrl)}" alt="${escapeAttribute(alt)}" loading="lazy" /></a>`;
  });
  html = html.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_match, alt, imageUrl) => {
    if (!isSafeUrl(imageUrl)) return '';
    return `<img src="${escapeAttribute(imageUrl)}" alt="${escapeAttribute(alt)}" loading="lazy" />`;
  });
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_match, label, linkUrl) => {
    if (!isSafeUrl(linkUrl)) return label;
    return `<a href="${escapeAttribute(linkUrl)}" target="_blank" rel="noreferrer">${label}</a>`;
  });
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  return html;
}

/** @param {string} markdown */
export function renderReleaseMarkdown(markdown) {
  // Strip leading h1/h2 title if it duplicates the release card header
  const cleanMarkdown = markdown.trim().replace(/^#{1,2}\s+[^\n]+\n*/, '');
  const lines = cleanMarkdown.replace(/\r\n/g, '\n').split('\n');
  const output = [];
  const paragraph = [];
  const codeLines = [];
  let listType = null;
  let inCodeBlock = false;
  let codeLanguage = '';

  const closeParagraph = () => {
    if (paragraph.length === 0) return;
    output.push(`<p>${renderInlineMarkdown(paragraph.join(' '))}</p>`);
    paragraph.length = 0;
  };

  const closeList = () => {
    if (!listType) return;
    output.push(`</${listType}>`);
    listType = null;
  };

  const closeCodeBlock = () => {
    const languageClass = codeLanguage ? ` class="language-${escapeAttribute(codeLanguage)}"` : '';
    output.push(`<pre><code${languageClass}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
    codeLines.length = 0;
    codeLanguage = '';
    inCodeBlock = false;
  };

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const rawLine = lines[lineIndex];
    const line = rawLine.trim();
    const fence = line.match(/^```\s*([\w-]*)\s*$/);

    if (fence) {
      if (inCodeBlock) {
        closeCodeBlock();
      } else {
        closeParagraph();
        closeList();
        inCodeBlock = true;
        codeLanguage = fence[1] ?? '';
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    if (!line) {
      closeParagraph();
      closeList();
      continue;
    }

    if (/^\|/.test(line) && /^\|?\s*:?-{3,}/.test(lines[lineIndex + 1]?.trim() ?? '')) {
      closeParagraph();
      closeList();
      const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
      const headers = cells(line);
      output.push('<table><thead><tr>' + headers.map((cell) => `<th scope="col">${renderInlineMarkdown(cell)}</th>`).join('') + '</tr></thead><tbody>');
      lineIndex++;
      while (/^\|/.test(lines[lineIndex + 1]?.trim() ?? '')) {
        const row = cells(lines[++lineIndex]);
        output.push('<tr>' + headers.map((_, index) => `<td>${renderInlineMarkdown(row[index] ?? '')}</td>`).join('') + '</tr>');
      }
      output.push('</tbody></table>');
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      closeParagraph();
      closeList();
      const level = Math.min(heading[1].length + 2, 6);
      output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    if (/^---+$/.test(line)) {
      closeParagraph();
      closeList();
      output.push('<hr />');
      continue;
    }

    const unordered = line.match(/^[-*+]\s+(.+)$/);
    if (unordered) {
      closeParagraph();
      if (listType !== 'ul') {
        closeList();
        output.push('<ul>');
        listType = 'ul';
      }
      output.push(`<li>${renderInlineMarkdown(unordered[1])}</li>`);
      continue;
    }

    const ordered = line.match(/^\d+\.\s+(.+)$/);
    if (ordered) {
      closeParagraph();
      if (listType !== 'ol') {
        closeList();
        output.push('<ol>');
        listType = 'ol';
      }
      output.push(`<li>${renderInlineMarkdown(ordered[1])}</li>`);
      continue;
    }

    const quote = line.match(/^>\s*(.*)$/);
    if (quote) {
      closeParagraph();
      closeList();
      if (quote[1] && !/^\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/.test(quote[1])) {
        output.push(`<blockquote>${renderInlineMarkdown(quote[1])}</blockquote>`);
      }
      continue;
    }

    closeList();
    paragraph.push(line);
  }

  if (inCodeBlock) closeCodeBlock();
  closeParagraph();
  closeList();
  return output.join('\n');
}


/**
 * @typedef {{tag_name: string, name: string|null, body: string|null, html_url: string,
 * published_at: string, assets: {name: string, browser_download_url: string}[]}} GitHubRelease
 */

/** @param {string} value @param {string} owner @param {string} repo */
function isRepositoryUrl(value, owner, repo) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'github.com' &&
      url.pathname.toLowerCase().startsWith(`/${owner}/${repo}/releases/`.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * @param {string} owner
 * @param {string} repo
 * @param {{token?: string, fetchImpl?: typeof fetch}} options
 * @returns {Promise<GitHubRelease|null>}
 */
export async function getLatestRelease(owner, repo, { token, fetchImpl = globalThis.fetch } = {}) {
  try {
    /** @type {Record<string, string>} */
    const headers = { Accept: 'application/vnd.github+json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetchImpl(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const release = await response.json();
    if (typeof release.tag_name !== 'string' || typeof release.html_url !== 'string' ||
        !isRepositoryUrl(release.html_url, owner, repo) ||
        typeof release.published_at !== 'string' || !Number.isFinite(Date.parse(release.published_at)) ||
        !(release.name === null || typeof release.name === 'string') ||
        !(release.body === null || typeof release.body === 'string') || !Array.isArray(release.assets)) return null;
    release.assets = release.assets.filter((asset) => typeof asset.name === 'string' &&
      typeof asset.browser_download_url === 'string' && isRepositoryUrl(asset.browser_download_url, owner, repo));
    return release;
  } catch {
    return null;
  }
}

/** @param {GitHubRelease} release */
export function getDownloadUrl(release) {
  for (const name of ['VKey-x64.zip', 'VKey.zip', 'VKey.exe']) {
    const asset = release.assets.find((candidate) => candidate.name === name);
    if (asset) return asset.browser_download_url;
  }
  return release.html_url;
}

/** @param {string} publishedAt */
export function formatReleaseDate(publishedAt) {
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: 'long', year: 'numeric' })
    .format(new Date(publishedAt));
}
