// Sidebar entries for the guide. Each href must match a `<span id>` on an h2 in
// src/content/guide.md; tests/guide.test.mjs fails the build when the two drift apart.
export const guideSections = [
  { href: '#quick-start', label: 'Bắt đầu nhanh' },
  { href: '#typing-method', label: 'Kiểu gõ và bảng mã' },
  { href: '#app-config', label: 'Cấu hình theo ứng dụng' },
  { href: '#switching', label: 'Chuyển Việt và Anh' },
  { href: '#browser-extension', label: 'Extension theo website' },
  { href: '#spellcheck', label: 'Chính tả và khôi phục từ' },
  { href: '#hotkeys', label: 'Phím tắt' },
  { href: '#tsf-mode', label: 'Windows TSF' },
  { href: '#macro', label: 'Gõ tắt và macro' },
  { href: '#convert-tool', label: 'Chuyển mã' },
  { href: '#game-mode', label: 'Cấu hình cho game' },
  { href: '#startup', label: 'Khởi động, trì hoãn và watchdog' },
  { href: '#ui-colors', label: 'Icon và màu giao diện' },
  { href: '#troubleshooting', label: 'Xử lý sự cố' },
];
