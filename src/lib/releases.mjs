/**
 * @typedef {{name: string, browser_download_url: string, size: number|null,
 * digest: string|null, download_count: number}} ReleaseAsset
 * @typedef {{tag_name: string, name: string|null, body: string|null, html_url: string,
 * published_at: string, prerelease: boolean, draft: boolean, assets: ReleaseAsset[]}} GitHubRelease
 * @typedef {'standard'|'classic'} Edition
 * @typedef {{token?: string, fetchImpl?: typeof fetch}} FetchOptions
 */

const API_ROOT = 'https://api.github.com';
const TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Archive names per edition, newest naming first. */
const EDITION_ASSETS = {
  standard: ['VKey-x64.zip', 'VKey.zip', 'VKey.exe'],
  classic: ['VKeyClassic-x64.zip', 'VKeyClassic.zip'],
};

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
 * Validates untrusted release data (API response or cached copy) and keeps only the
 * fields the site uses. Anything pointing outside the repository's releases is dropped.
 * @param {any} data @param {string} owner @param {string} repo
 * @returns {GitHubRelease|null}
 */
export function parseRelease(data, owner, repo) {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.tag_name !== 'string' || typeof data.html_url !== 'string' ||
      !isRepositoryUrl(data.html_url, owner, repo) ||
      typeof data.published_at !== 'string' || !Number.isFinite(Date.parse(data.published_at)) ||
      !(data.name === null || data.name === undefined || typeof data.name === 'string') ||
      !(data.body === null || data.body === undefined || typeof data.body === 'string') ||
      !Array.isArray(data.assets)) return null;

  return {
    tag_name: data.tag_name,
    name: data.name ?? null,
    body: data.body ?? null,
    html_url: data.html_url,
    published_at: data.published_at,
    prerelease: data.prerelease === true,
    draft: data.draft === true,
    assets: data.assets
      .filter((/** @type {any} */ asset) => asset && typeof asset.name === 'string' &&
        typeof asset.browser_download_url === 'string' &&
        isRepositoryUrl(asset.browser_download_url, owner, repo))
      .map((/** @type {any} */ asset) => ({
        name: asset.name,
        browser_download_url: asset.browser_download_url,
        size: Number.isFinite(asset.size) && asset.size > 0 ? asset.size : null,
        digest: typeof asset.digest === 'string' && /^sha256:[0-9a-f]{64}$/.test(asset.digest) ? asset.digest : null,
        download_count: Number.isFinite(asset.download_count) && asset.download_count > 0 ? asset.download_count : 0,
      })),
  };
}

/** @param {string} path @param {FetchOptions} options */
async function requestJson(path, { token, fetchImpl = globalThis.fetch } = {}) {
  /** @type {Record<string, string>} */
  const headers = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetchImpl(`${API_ROOT}${path}`, {
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  return response.ok ? response.json() : null;
}

/**
 * @param {string} owner @param {string} repo @param {FetchOptions} [options]
 * @returns {Promise<GitHubRelease|null>}
 */
export async function getLatestRelease(owner, repo, options = {}) {
  try {
    const data = await requestJson(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`, options);
    return parseRelease(data, owner, repo);
  } catch {
    return null;
  }
}

/**
 * Published stable releases, newest first. Returns null when the list could not be loaded.
 * @param {string} owner @param {string} repo @param {FetchOptions} [options]
 * @returns {Promise<GitHubRelease[]|null>}
 */
export async function getStableReleases(owner, repo, options = {}) {
  try {
    const data = await requestJson(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=100`, options);
    if (!Array.isArray(data)) return null;
    return data
      .map((entry) => parseRelease(entry, owner, repo))
      .filter((release) => release !== null && !release.prerelease && !release.draft)
      .sort((first, second) => Date.parse(second.published_at) - Date.parse(first.published_at));
  } catch {
    return null;
  }
}

/**
 * The latest release, reusing a recent copy from storage so that moving between
 * pages does not spend the visitor's anonymous GitHub API quota.
 * @param {string} owner @param {string} repo
 * @param {FetchOptions & {storage?: Pick<Storage, 'getItem'|'setItem'>|null, now?: number, maxAgeMs?: number}} [options]
 * @returns {Promise<GitHubRelease|null>}
 */
export async function getCachedLatestRelease(owner, repo, { storage = null, now = Date.now(), maxAgeMs = 10 * 60 * 1000, ...options } = {}) {
  const key = `vkey-release:${owner}/${repo}`.toLowerCase();
  try {
    const cached = JSON.parse(storage?.getItem(key) ?? 'null');
    if (cached && Number.isFinite(cached.savedAt) && now >= cached.savedAt && now - cached.savedAt < maxAgeMs) {
      const release = parseRelease(cached.release, owner, repo);
      if (release) return release;
    }
  } catch {
    // Unreadable cache: fall through to the network.
  }

  const release = await getLatestRelease(owner, repo, options);
  if (release) {
    try {
      storage?.setItem(key, JSON.stringify({ savedAt: now, release }));
    } catch {
      // Storage may be full or blocked; the release is still usable.
    }
  }
  return release;
}

/** @param {GitHubRelease} release @param {Edition} [edition] @returns {ReleaseAsset|null} */
export function getDownloadAsset(release, edition = 'standard') {
  for (const name of EDITION_ASSETS[edition]) {
    const asset = release.assets.find((candidate) => candidate.name === name);
    if (asset) return asset;
  }
  return null;
}

/** @param {GitHubRelease} release @param {Edition} [edition] */
export function getDownloadUrl(release, edition = 'standard') {
  return getDownloadAsset(release, edition)?.browser_download_url ?? release.html_url;
}

/** @param {ReleaseAsset|null|undefined} asset @returns {string|null} */
export function getAssetSha256(asset) {
  return asset?.digest ? asset.digest.slice('sha256:'.length) : null;
}

/** Downloads of application archives across the given releases (checksums and signatures excluded). */
/** @param {GitHubRelease[]} releases */
export function countDownloads(releases) {
  return releases.reduce((total, release) => total + release.assets
    .filter((asset) => asset.name.toLowerCase().endsWith('.zip'))
    .reduce((sum, asset) => sum + asset.download_count, 0), 0);
}

/** @param {number} bytes */
export function formatFileSize(bytes) {
  const kilobytes = bytes / 1024;
  // Switch units before four digits: "1 MB" reads better than "1.019 KB".
  if (kilobytes >= 1000) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(kilobytes / 1024)} MB`;
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Math.max(1, kilobytes))} KB`;
}

/** @param {number} value */
export function formatCount(value) {
  return new Intl.NumberFormat('vi-VN').format(value);
}

/**
 * Formats in Vietnam time so the build server and the visitor's browser agree on the day.
 * @param {string} publishedAt
 */
export function formatReleaseDate(publishedAt) {
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: 'long', year: 'numeric', timeZone: TIME_ZONE })
    .format(new Date(publishedAt));
}

/** @param {GitHubRelease} release */
export function getReleaseTitle(release) {
  return release.name || release.tag_name;
}
