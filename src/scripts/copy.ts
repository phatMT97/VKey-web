// One delegated handler serves every copy button, including ones added after load.
const statusElement = document.querySelector<HTMLElement>('[data-copy-status]');
const resetTimers = new WeakMap<Element, number>();

const sourceOf = (button: HTMLElement): HTMLElement | null => {
  const targetId = button.dataset.copyTarget;
  if (targetId) return document.getElementById(targetId);
  return button.closest('[data-copy-scope]')?.querySelector<HTMLElement>('pre, code') ?? null;
};

let statusTimer = 0;
const announce = (message: string, visibleMs: number) => {
  if (!statusElement) return;
  window.clearTimeout(statusTimer);
  // Clearing first makes screen readers repeat an identical message.
  statusElement.textContent = '';
  statusTimer = window.setTimeout(() => {
    statusElement.textContent = message;
    statusTimer = window.setTimeout(() => { statusElement.textContent = ''; }, visibleMs);
  }, 30);
};

document.addEventListener('click', async (event) => {
  const button = (event.target as Element | null)?.closest<HTMLElement>('[data-copy]');
  if (!button) return;

  const source = sourceOf(button);
  const text = (button.dataset.copyText ?? source?.textContent ?? '').trim();
  if (!text) return;

  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // Clipboard access can be denied; select the text so Ctrl+C still works.
    if (source) {
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }

  button.dataset.copied = copied ? 'true' : 'false';
  if (copied) announce('Đã sao chép', 1800);
  else announce(source ? 'Không sao chép được. Nhấn Ctrl+C để sao chép phần đã chọn.' : 'Trình duyệt không cho phép sao chép.', 4000);
  window.clearTimeout(resetTimers.get(button));
  resetTimers.set(button, window.setTimeout(() => delete button.dataset.copied, 1600));
});

// Marks this file as a module so its top-level names stay out of the global scope.
export {};
