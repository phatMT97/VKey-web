export const siteName = 'VKey';

// `||` rather than `??`: an env var left empty in .env must still fall back.
export const githubOwner = import.meta.env.PUBLIC_GITHUB_OWNER || 'phatMT97';
export const githubRepo = import.meta.env.PUBLIC_GITHUB_REPO || 'VKey';
export const githubBranch = 'Main';

export const repoUrl = `https://github.com/${githubOwner}/${githubRepo}`;
export const releasesUrl = `${repoUrl}/releases`;
export const issuesUrl = `${repoUrl}/issues`;

/** Link to a file under docs/ on the repository's default branch. */
export const docsUrl = (file: string) => `${repoUrl}/blob/${githubBranch}/docs/${file}`;

export const wingetStandardId = import.meta.env.PUBLIC_WINGET_ID || 'PhatMT97.VKey';
export const wingetClassicId = 'PhatMT97.VKey.Classic';

export const guidePath = '/guide/';
