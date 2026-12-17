// The initial theme is set by the inline script in BaseLayout before first paint;
// this module only wires up the toggle and follows system changes.
const root = document.documentElement;
const themeButton = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const themeColor = document.querySelector<HTMLMetaElement>('#theme-color');

const applyTheme = (theme: 'light' | 'dark') => {
  root.dataset.theme = theme;
  const label = theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
  themeButton?.setAttribute('aria-label', label);
  themeButton?.setAttribute('title', label);
  themeButton?.setAttribute('aria-pressed', String(theme === 'dark'));
  themeColor?.setAttribute('content', theme === 'dark' ? '#111626' : '#ffffff');
};

applyTheme(root.dataset.theme === 'dark' ? 'dark' : 'light');

themeButton?.addEventListener('click', () => {
  const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(nextTheme);
  try {
    localStorage.setItem('vkey-theme', nextTheme);
  } catch {
    // Theme still applies for this page when storage is unavailable.
  }
});

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
  try {
    if (localStorage.getItem('vkey-theme')) return;
  } catch {
    // Follow the system theme when storage is unavailable.
  }
  applyTheme(event.matches ? 'dark' : 'light');
});

// Marks this file as a module so its top-level names stay out of the global scope.
export {};
