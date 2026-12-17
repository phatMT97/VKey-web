// The page is static, so a release published after the last build would be missing
// until the next deploy. This checks GitHub once per visit and swaps the newer
// release in; when the build is already current it changes nothing.
import {
  formatFileSize, formatReleaseDate, getAssetSha256, getCachedLatestRelease, getDownloadAsset,
  getDownloadUrl, getReleaseTitle,
} from '../lib/releases.mjs';

type Release = NonNullable<Awaited<ReturnType<typeof getCachedLatestRelease>>>;

const card = document.querySelector<HTMLElement>('[data-release-card]');

const sessionStore = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const setText = (root: ParentNode, selector: string, text: string) => {
  root.querySelectorAll<HTMLElement>(selector).forEach((element) => { element.textContent = text; });
};

/** Moves the release currently shown in the card to the top of the history list. */
const archiveCurrentRelease = (releaseCard: HTMLElement) => {
  const history = document.querySelector<HTMLElement>('[data-release-history]');
  const list = history?.querySelector<HTMLElement>('[data-release-history-list]');
  const template = history?.querySelector<HTMLTemplateElement>('[data-release-history-template]');
  const item = template?.content.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
  const body = releaseCard.querySelector<HTMLElement>('[data-release-body]');
  if (!history || !list || !item || !body || !releaseCard.dataset.releaseTag) return;

  item.dataset.releaseTag = releaseCard.dataset.releaseTag;
  setText(item, '[data-history-title]', releaseCard.querySelector('[data-release-title]')?.textContent ?? '');
  setText(item, '[data-history-date]', releaseCard.querySelector('[data-release-date]')?.textContent ?? '');
  const link = item.querySelector<HTMLAnchorElement>('[data-history-link]');
  const currentLink = releaseCard.querySelector<HTMLAnchorElement>('[data-release-link]');
  if (link && currentLink) link.href = currentLink.href;
  item.querySelector('[data-history-body]')?.replaceChildren(...body.childNodes);
  list.prepend(item);
  history.hidden = false;
};

const updateDownloads = (release: Release) => {
  for (const edition of ['standard', 'classic'] as const) {
    document.querySelectorAll<HTMLAnchorElement>(`[data-release-download="${edition}"]`).forEach((anchor) => {
      anchor.href = getDownloadUrl(release, edition);
    });

    const meta = document.querySelector<HTMLElement>(`[data-asset-meta="${edition}"]`);
    if (!meta) continue;
    const asset = getDownloadAsset(release, edition);
    meta.hidden = !asset;
    if (!asset) continue;

    setText(meta, '[data-asset-name]', asset.name);
    const sizeWrap = meta.querySelector<HTMLElement>('[data-asset-size-wrap]');
    if (sizeWrap) sizeWrap.hidden = !asset.size;
    if (asset.size) setText(meta, '[data-asset-size]', formatFileSize(asset.size));

    const sha256 = getAssetSha256(asset);
    const shaWrap = meta.querySelector<HTMLElement>('[data-asset-sha-wrap]');
    if (shaWrap) shaWrap.hidden = !sha256;
    if (sha256) {
      const code = meta.querySelector<HTMLElement>('[data-asset-sha]');
      if (code) {
        code.textContent = `${sha256.slice(0, 8)}…${sha256.slice(-8)}`;
        code.title = sha256;
      }
      const copyButton = meta.querySelector<HTMLElement>('[data-copy]');
      if (copyButton) copyButton.dataset.copyText = sha256;
    }
  }
};

const refreshRelease = async () => {
  if (!card) return;
  const { releaseOwner: owner, releaseRepo: repo, releaseTag: builtTag, releasePublished: builtPublished } = card.dataset;
  if (!owner || !repo) return;

  const release = await getCachedLatestRelease(owner, repo, { storage: sessionStore() });
  if (!release || release.tag_name === builtTag) return;
  // Never replace the built release with an older one (a stale cached copy, for instance).
  if (builtPublished && Date.parse(release.published_at) <= Date.parse(builtPublished)) return;

  // Only needed on this rare path, so it stays out of the initial bundle.
  const { renderReleaseMarkdown } = await import('../lib/markdown.mjs');
  const title = getReleaseTitle(release);
  const date = formatReleaseDate(release.published_at);

  archiveCurrentRelease(card);
  card.dataset.releaseTag = release.tag_name;
  card.dataset.releasePublished = release.published_at;
  setText(card, '[data-release-title]', title);
  const link = card.querySelector<HTMLAnchorElement>('[data-release-link]');
  if (link) link.href = release.html_url;
  const body = card.querySelector<HTMLElement>('[data-release-body]');
  if (body) {
    body.innerHTML = release.body?.trim()
      ? renderReleaseMarkdown(release.body, { title, tag: release.tag_name, owner, repo })
      : '<p class="empty-note">Chưa có nội dung changelog công khai. Xem bản phát hành trên GitHub.</p>';
  }

  setText(document, '[data-release-date]', date);
  setText(document, '[data-release-version]', release.tag_name);
  const badge = document.querySelector<HTMLElement>('[data-release-badge]');
  if (badge) badge.hidden = false;
  updateDownloads(release);
};

void refreshRelease();
