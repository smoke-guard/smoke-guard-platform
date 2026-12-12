const KEY = 'sg.theme';
const root = document.documentElement;

function apply(theme) {
  root.dataset.theme = theme;
  const label = theme === 'dark' ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối';
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}

export function initTheme() {
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-theme-toggle]')) return;
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
    apply(next);
  });
}
