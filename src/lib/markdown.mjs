// Small, dependency-free renderer for GitHub release notes. Everything is escaped
// by default; only the constructs below produce markup, and only http(s) URLs are linked.

/** @typedef {{title?: string|null, tag?: string|null, owner?: string, repo?: string}} RenderContext */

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

const ALERT_LABELS = {
  NOTE: 'Ghi chú',
  TIP: 'Mẹo',
  IMPORTANT: 'Quan trọng',
  WARNING: 'Cảnh báo',
  CAUTION: 'Thận trọng',
};

const PLACEHOLDER = /\u0000(\d+)\u0000/g;
const URL_PATTERN = 'https?:\\/\\/[^\\s)\\u0000]+';

/** Emphasis on already-stashed text: escapes first, so markers can never produce attributes. */
/** @param {string} value */
function formatText(value) {
  return escapeHtml(value)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/(^|[^\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_([^_\s](?:[^_]*[^_\s])?)_(?!\w)/g, '$1<em>$2</em>');
}

/**
 * Shortens links that point back into the release's own repository, the way GitHub does.
 * @param {string} url @param {RenderContext} context
 */
function describeUrl(url, context) {
  if (context.owner && context.repo) {
    const prefix = `https://github.com/${context.owner}/${context.repo}/`.toLowerCase();
    if (url.toLowerCase().startsWith(prefix)) {
      const rest = url.slice(prefix.length);
      const issue = rest.match(/^(?:pull|issues)\/(\d+)$/);
      if (issue) return `#${issue[1]}`;
      const compare = rest.match(/^compare\/([^/?#]+)$/);
      if (compare) return compare[1];
    }
  }
  return url;
}

/** @param {string} value @param {RenderContext} [context] */
function renderInlineMarkdown(value, context = {}) {
  /** @type {string[]} */
  const stash = [];
  /** @param {string} html */
  const keep = (html) => `\u0000${stash.push(html) - 1}\u0000`;
  /** @param {string} url @param {string} labelHtml */
  const anchor = (url, labelHtml) =>
    `<a href="${escapeAttribute(url)}" target="_blank" rel="noreferrer">${labelHtml}</a>`;
  /** @param {string} url @param {string} alt */
  const image = (url, alt) =>
    `<img src="${escapeAttribute(url)}" alt="${escapeAttribute(alt.replace(PLACEHOLDER, ''))}" loading="lazy" />`;

  let text = value.replaceAll('\u0000', '').replace(/\s*—\s*/g, ' - ').replaceAll('–', '-');

  // Code spans first, so nothing inside them is treated as markup.
  text = text.replace(/`([^`]+)`/g, (_match, code) => keep(`<code>${escapeHtml(code)}</code>`));

  text = text.replace(
    new RegExp(`\\[!\\[([^\\]]*)\\]\\((${URL_PATTERN})\\)\\]\\((${URL_PATTERN})\\)`, 'g'),
    (match, alt, imageUrl, linkUrl) =>
      isSafeUrl(imageUrl) && isSafeUrl(linkUrl) ? keep(anchor(linkUrl, image(imageUrl, alt))) : match,
  );
  text = text.replace(
    new RegExp(`!\\[([^\\]]*)\\]\\((${URL_PATTERN})\\)`, 'g'),
    (match, alt, imageUrl) => (isSafeUrl(imageUrl) ? keep(image(imageUrl, alt)) : match),
  );
  text = text.replace(
    new RegExp(`\\[([^\\]]+)\\]\\((${URL_PATTERN})\\)`, 'g'),
    (match, label, linkUrl) => (isSafeUrl(linkUrl) ? keep(anchor(linkUrl, formatText(label))) : match),
  );
  text = text.replace(/<(https?:\/\/[^\s>\u0000]+)>/g, (match, url) =>
    isSafeUrl(url) ? keep(anchor(url, escapeHtml(describeUrl(url, context)))) : match,
  );
  text = text.replace(/(^|[\s(])(https?:\/\/[^\s<\u0000]+)/g, (match, lead, rawUrl) => {
    let url = rawUrl;
    let trailing = '';
    // Sentence punctuation after a bare URL is not part of it.
    while (/[.,;:!?'"]$/.test(url) || (url.endsWith(')') && !url.includes('('))) {
      trailing = url.slice(-1) + trailing;
      url = url.slice(0, -1);
    }
    if (!isSafeUrl(url)) return match;
    return `${lead}${keep(anchor(url, escapeHtml(describeUrl(url, context))))}${trailing}`;
  });

  if (context.owner && context.repo) {
    const repoUrl = `https://github.com/${context.owner}/${context.repo}`;
    text = text.replace(/(^|[\s(])#([1-9]\d{0,5})(?![\w-])/g, (_match, lead, number) =>
      `${lead}${keep(anchor(`${repoUrl}/issues/${number}`, `#${number}`))}`,
    );
    text = text.replace(/(^|[\s(])@([A-Za-z\d](?:[A-Za-z\d-]{0,38}))(?![\w/-])/g, (_match, lead, user) =>
      `${lead}${keep(anchor(`https://github.com/${user}`, `@${escapeHtml(user)}`))}`,
    );
  }

  let html = formatText(text);
  // Stashed fragments can contain earlier placeholders (code inside a link label).
  while (/\u0000\d+\u0000/.test(html)) html = html.replace(PLACEHOLDER, (_match, index) => stash[Number(index)] ?? '');
  return html;
}

/** @param {string} line */
const indentOf = (line) => line.length - line.trimStart().length;
const LIST_MARKER = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const HEADING = /^(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/;
const RULE = /^(?:-{3,}|\*{3,}|_{3,})$/;
const TABLE_DIVIDER = /^\|?\s*:?-{3,}/;

/** A line that starts a block on its own and therefore ends a paragraph or list item. */
/** @param {string} line */
function startsBlock(line) {
  const trimmed = line.trim();
  return FENCE.test(line) || HEADING.test(trimmed) || RULE.test(trimmed) || /^\s{0,3}>/.test(line) ||
    trimmed.startsWith('|') || /^<\/?(?:details|summary)\b/i.test(trimmed);
}

/** @param {string} heading @param {RenderContext} context */
function isReleaseTitle(heading, context) {
  /** @param {string} text */
  const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, ' ').trim();
  const normalized = normalize(heading);
  return [context.title, context.tag, context.tag?.replace(/^v/i, '')]
    .filter((candidate) => typeof candidate === 'string' && candidate.trim() !== '')
    .some((candidate) => normalized.includes(normalize(/** @type {string} */ (candidate))));
}

/** @param {string[]} lines @param {RenderContext} context @returns {string} */
function renderBlocks(lines, context) {
  /** @type {string[]} */
  const output = [];
  /** @type {string[]} */
  const paragraph = [];
  let openDetails = 0;

  const closeParagraph = () => {
    if (paragraph.length === 0) return;
    output.push(`<p>${renderInlineMarkdown(paragraph.join(' '), context)}</p>`);
    paragraph.length = 0;
  };

  for (let index = 0; index < lines.length; index++) {
    const rawLine = lines[index];
    const line = rawLine.trim();

    const fence = rawLine.match(FENCE);
    if (fence) {
      closeParagraph();
      const marker = fence[1];
      const indent = indentOf(rawLine);
      const codeLines = [];
      while (++index < lines.length) {
        const closing = lines[index].trim();
        if (closing.startsWith(marker[0].repeat(marker.length)) && closing.replaceAll(marker[0], '') === '') break;
        codeLines.push(lines[index].slice(Math.min(indent, indentOf(lines[index]))));
      }
      const languageClass = fence[2] ? ` class="language-${escapeAttribute(fence[2])}"` : '';
      output.push(`<pre><code${languageClass}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    if (!line) {
      closeParagraph();
      continue;
    }

    // Collapsible sections are the only raw HTML release notes may use.
    const details = line.match(/^<details(?:\s+open)?>\s*(?:<summary>(.*?)<\/summary>)?$/i);
    if (details) {
      closeParagraph();
      openDetails++;
      output.push(details[1] === undefined ? '<details>' : `<details><summary>${renderInlineMarkdown(details[1], context)}</summary>`);
      continue;
    }
    const summary = line.match(/^<summary>(.*?)<\/summary>$/i);
    if (summary && openDetails > 0) {
      closeParagraph();
      output.push(`<summary>${renderInlineMarkdown(summary[1], context)}</summary>`);
      continue;
    }
    if (/^<\/details>$/i.test(line) && openDetails > 0) {
      closeParagraph();
      openDetails--;
      output.push('</details>');
      continue;
    }

    if (line.startsWith('|') && TABLE_DIVIDER.test(lines[index + 1]?.trim() ?? '')) {
      closeParagraph();
      /** @param {string} row */
      const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
      const headers = cells(line);
      output.push('<table><thead><tr>' + headers.map((cell) => `<th scope="col">${renderInlineMarkdown(cell, context)}</th>`).join('') + '</tr></thead><tbody>');
      index++;
      while ((lines[index + 1]?.trim() ?? '').startsWith('|')) {
        const row = cells(lines[++index]);
        output.push('<tr>' + headers.map((_, column) => `<td>${renderInlineMarkdown(row[column] ?? '', context)}</td>`).join('') + '</tr>');
      }
      output.push('</tbody></table>');
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      closeParagraph();
      const level = Math.min(heading[1].length + 2, 6);
      output.push(`<h${level}>${renderInlineMarkdown(heading[2], context)}</h${level}>`);
      continue;
    }

    if (RULE.test(line)) {
      closeParagraph();
      output.push('<hr />');
      continue;
    }

    if (/^\s{0,3}>/.test(rawLine)) {
      closeParagraph();
      const quoted = [];
      for (; index < lines.length && /^\s{0,3}>/.test(lines[index]); index++) {
        quoted.push(lines[index].replace(/^\s{0,3}>\s?/, ''));
      }
      index--;
      const alert = quoted[0]?.trim().match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/);
      if (alert) quoted.shift();
      const body = renderBlocks(quoted, context);
      if (alert) {
        const kind = /** @type {keyof typeof ALERT_LABELS} */ (alert[1]);
        output.push(`<blockquote class="alert alert-${kind.toLowerCase()}"><p class="alert-title">${ALERT_LABELS[kind]}</p>${body}</blockquote>`);
      } else if (body) {
        output.push(`<blockquote>${body}</blockquote>`);
      }
      continue;
    }

    const firstItem = rawLine.match(LIST_MARKER);
    if (firstItem) {
      closeParagraph();
      const baseIndent = firstItem[1].length;
      const ordered = /\d/.test(firstItem[2]);
      /** @type {string[]} */
      const items = [];
      while (index < lines.length) {
        const item = lines[index].match(LIST_MARKER);
        if (!item || item[1].length > baseIndent + 1 || item[1].length < baseIndent || /\d/.test(item[2]) !== ordered) break;
        const contentIndent = baseIndent + item[2].length + 1;
        const itemLines = [item[3]];
        index++;
        while (index < lines.length) {
          const next = lines[index];
          if (!next.trim()) {
            // A blank line keeps the item open only when indented content follows it.
            let ahead = index + 1;
            while (ahead < lines.length && !lines[ahead].trim()) ahead++;
            if (ahead >= lines.length || indentOf(lines[ahead]) < baseIndent + 2) break;
            itemLines.push('');
            index++;
            continue;
          }
          const nextIndent = indentOf(next);
          if (nextIndent >= baseIndent + 2) {
            itemLines.push(next.slice(Math.min(nextIndent, contentIndent)));
          } else if (!LIST_MARKER.test(next) && !startsBlock(next) && itemLines.at(-1) !== '') {
            itemLines.push(next.trim());
          } else {
            break;
          }
          index++;
        }
        // Tight items read better without a paragraph wrapper.
        items.push(`<li>${renderBlocks(itemLines, context).replace(/^<p>([\s\S]*?)<\/p>/, '$1')}</li>`);
        // Blank lines between sibling items do not end the list.
        let ahead = index;
        while (ahead < lines.length && !lines[ahead].trim()) ahead++;
        const sibling = lines[ahead]?.match(LIST_MARKER);
        if (ahead > index && sibling && sibling[1].length === baseIndent && /\d/.test(sibling[2]) === ordered) index = ahead;
      }
      index--;
      const start = ordered ? Number.parseInt(firstItem[2], 10) : 1;
      const open = ordered ? (start === 1 ? '<ol>' : `<ol start="${start}">`) : '<ul>';
      output.push(open, ...items, ordered ? '</ol>' : '</ul>');
      continue;
    }

    paragraph.push(line);
  }

  closeParagraph();
  while (openDetails-- > 0) output.push('</details>');
  return output.join('\n');
}

/**
 * Renders release notes to HTML. The leading title is dropped because the release
 * card already shows it: an h1 always, an h2 only when it repeats the title or tag.
 * @param {string} markdown
 * @param {RenderContext} [context]
 */
export function renderReleaseMarkdown(markdown, context = {}) {
  const lines = markdown.replace(/\r\n?/g, '\n').replaceAll('\t', '    ').trim().split('\n');
  const title = lines[0]?.trim().match(HEADING);
  if (title && (title[1].length === 1 || (title[1].length === 2 && isReleaseTitle(title[2], context)))) lines.shift();
  return renderBlocks(lines, context);
}
