// Progressive enhancements for the guide: table-of-contents highlighting, heading
// links, copy buttons on code blocks and an in-page search. The article is fully
// readable without any of them.
const article = document.querySelector<HTMLElement>('[data-guide-article]');
const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-guide-link]'));

/** The id a heading is addressed by: the stable `<span id>` when present, else its own. */
const anchorIdOf = (heading: Element) => heading.querySelector('span[id]')?.id || heading.id;

// --- Table of contents -----------------------------------------------------

const tocSections = tocLinks
  .map((link) => {
    const id = decodeURIComponent(link.hash.slice(1));
    const anchor = document.getElementById(id);
    return { id, link, heading: anchor?.closest('h2') ?? anchor };
  })
  .filter((section): section is { id: string; link: HTMLAnchorElement; heading: HTMLElement } => section.heading !== null);

let activeId = '';
const setActiveSection = (id: string) => {
  if (id === activeId) return;
  activeId = id;
  for (const { id: sectionId, link } of tocSections) {
    const isActive = sectionId === id;
    link.classList.toggle('is-active', isActive);
    if (isActive) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
};

// The active section is the last one whose heading has passed under the sticky header.
// Deriving it from scroll position keeps it right in both scroll directions.
const READING_LINE = 140;
const updateActiveSection = () => {
  if (tocSections.length === 0) return;
  let current = tocSections[0];
  for (const section of tocSections) {
    if (section.heading.getBoundingClientRect().top <= READING_LINE) current = section;
    else break;
  }
  const atPageEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  setActiveSection(atPageEnd ? tocSections[tocSections.length - 1].id : current.id);
};

let scrollFrame = 0;
const scheduleActiveSectionUpdate = () => {
  if (scrollFrame) return;
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0;
    updateActiveSection();
  });
};
window.addEventListener('scroll', scheduleActiveSectionUpdate, { passive: true });
window.addEventListener('resize', scheduleActiveSectionUpdate);
window.addEventListener('hashchange', scheduleActiveSectionUpdate);
updateActiveSection();

// --- Heading links and code copy buttons -----------------------------------

const cloneTemplate = (selector: string) =>
  document.querySelector<HTMLTemplateElement>(selector)?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined;

if (article) {
  article.querySelectorAll<HTMLElement>('h2, h3, h4').forEach((heading) => {
    const id = anchorIdOf(heading);
    const anchor = cloneTemplate('[data-heading-anchor-template]') as HTMLAnchorElement | undefined;
    if (!id || !anchor) return;
    anchor.href = `#${id}`;
    (heading.querySelector('span[id]') ?? heading).append(' ', anchor);
  });

  article.querySelectorAll<HTMLElement>('pre').forEach((pre) => {
    const button = cloneTemplate('[data-code-copy-template]');
    if (!button) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    wrapper.dataset.copyScope = '';
    pre.replaceWith(wrapper);
    wrapper.append(pre, button);
  });
}

// --- Search ----------------------------------------------------------------

const searchInput = document.querySelector<HTMLInputElement>('[data-guide-search]');
const resultList = document.querySelector<HTMLElement>('[data-guide-search-results]');
const searchStatus = document.querySelector<HTMLElement>('[data-guide-search-status]');
const toc = document.querySelector<HTMLElement>('[data-guide-toc]');
const MAX_RESULTS = 8;

// Both helpers map one character to one character, so an index into their result is
// also an index into the original (NFC) text. That is what makes highlighting possible.
const lower = (text: string) =>
  Array.from(text.normalize('NFC'), (char) => (char.length === 1 ? char.toLowerCase()[0] : char)).join('');

/** Also drops Vietnamese diacritics, so "khoi dong" finds "Khởi động". */
const fold = (text: string) =>
  Array.from(lower(text), (char) => {
    const base = char.normalize('NFD')[0];
    return char.length === 1 ? (base === 'đ' ? 'd' : base) : char;
  }).join('');

interface SearchEntry {
  id: string;
  title: string;
  parent: string;
  text: string;
  /** Lower-cased and diacritic-free copies of the title and text, per match mode. */
  titles: Record<'exact' | 'folded', string>;
  texts: Record<'exact' | 'folded', string>;
}

/** One entry per heading, holding the text up to the next heading. Built on first use. */
let searchIndex: SearchEntry[] | null = null;
const buildSearchIndex = (): SearchEntry[] => {
  if (!article) return [];
  const entries: SearchEntry[] = [];
  let current: SearchEntry | null = null;
  let parent = '';
  for (const element of Array.from(article.children)) {
    if (element.matches('.guide-document-footer')) break;
    if (element.matches('h2, h3, h4')) {
      const title = (element.textContent ?? '').trim();
      if (element.matches('h2')) parent = title;
      current = {
        id: anchorIdOf(element), title: title.normalize('NFC'), parent: element.matches('h2') ? '' : parent, text: '',
        titles: { exact: lower(title), folded: fold(title) }, texts: { exact: '', folded: '' },
      };
      if (current.id) entries.push(current);
    } else if (current) {
      current.text += ` ${(element.textContent ?? '').replace(/\s+/g, ' ').trim()}`;
    }
  }
  for (const entry of entries) {
    entry.text = entry.text.normalize('NFC').trim();
    entry.texts = { exact: lower(entry.text), folded: fold(entry.text) };
  }
  return entries;
};

const appendHighlighted = (parent: HTMLElement, text: string, start: number, length: number) => {
  const mark = document.createElement('mark');
  mark.textContent = text.slice(start, start + length);
  parent.append(text.slice(0, start), mark, text.slice(start + length));
};

const renderSearch = () => {
  if (!searchInput || !resultList || !searchStatus) return;
  // A word typed with diacritics must match them; one typed without matches any.
  const words = searchInput.value.split(/\s+/).filter(Boolean).map((word) => {
    const mode: 'exact' | 'folded' = lower(word) === fold(word) ? 'folded' : 'exact';
    return { mode, needle: mode === 'exact' ? lower(word) : fold(word) };
  });
  const searching = words.length > 0;
  resultList.hidden = !searching;
  searchStatus.hidden = !searching;
  if (toc) toc.hidden = searching;
  resultList.replaceChildren();
  if (!searching) return;

  searchIndex ??= buildSearchIndex();
  const matches = searchIndex
    .map((entry) => {
      if (!words.every(({ mode, needle }) => entry.titles[mode].includes(needle) || entry.texts[mode].includes(needle))) return null;
      const titleHits = words.filter(({ mode, needle }) => entry.titles[mode].includes(needle)).length;
      return { entry, score: titleHits * 10 + (entry.parent ? 0 : 1) };
    })
    .filter((match) => match !== null)
    .sort((first, second) => second.score - first.score)
    .slice(0, MAX_RESULTS);

  searchStatus.textContent = matches.length === 0 ? 'Không tìm thấy mục nào phù hợp.' : `${matches.length} mục phù hợp`;

  for (const { entry } of matches) {
    const link = document.createElement('a');
    link.href = `#${entry.id}`;

    if (entry.parent) {
      const parent = document.createElement('span');
      parent.className = 'guide-search-parent';
      parent.textContent = entry.parent;
      link.append(parent);
    }

    const title = document.createElement('span');
    title.className = 'guide-search-title';
    const titleWord = words.find(({ mode, needle }) => entry.titles[mode].includes(needle));
    if (titleWord) appendHighlighted(title, entry.title, entry.titles[titleWord.mode].indexOf(titleWord.needle), titleWord.needle.length);
    else title.textContent = entry.title;
    link.append(title);

    const textWord = words.find(({ mode, needle }) => entry.texts[mode].includes(needle));
    if (textWord) {
      const at = entry.texts[textWord.mode].indexOf(textWord.needle);
      const from = Math.max(0, entry.text.lastIndexOf(' ', Math.max(0, at - 36)) + 1);
      const to = Math.min(entry.text.length, at + textWord.needle.length + 64);
      const snippet = document.createElement('span');
      snippet.className = 'guide-search-snippet';
      appendHighlighted(snippet, `${from > 0 ? '…' : ''}${entry.text.slice(from, to)}${to < entry.text.length ? '…' : ''}`, at - from + (from > 0 ? 1 : 0), textWord.needle.length);
      link.append(snippet);
    }

    const item = document.createElement('li');
    item.append(link);
    resultList.append(item);
  }
};

searchInput?.addEventListener('input', renderSearch);
searchInput?.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && searchInput.value) {
    searchInput.value = '';
    renderSearch();
  } else if (event.key === 'Enter') {
    resultList?.querySelector<HTMLAnchorElement>('a')?.click();
  }
});
// Browsers restore the field's value on back/forward navigation.
if (searchInput?.value) renderSearch();

// Marks this file as a module so its top-level names stay out of the global scope.
export {};
