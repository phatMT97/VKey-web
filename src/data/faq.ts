import { docsUrl, guidePath } from '../lib/site';

export interface FaqEntry {
  question: string;
  /** One list item each, as trusted HTML authored here. Escape `&` and `<` in text. */
  answers: string[];
  open?: boolean;
}

const external = (url: string, label: string) => `<a href="${url}" target="_blank" rel="noreferrer">${label}</a>`;

// Rendered on the home page and mirrored into FAQPage structured data.
export const faq: FaqEntry[] = [
  {
    question: 'VKey xử lý dữ liệu phím gõ như thế nào?',
    open: true,
    answers: [
      '<strong>Xử lý cục bộ:</strong> Theo chính sách của dự án, VKey không thu thập, lưu trữ hoặc gửi phím gõ.',
      '<strong>Mã nguồn công khai:</strong> Phần mã nguồn mở được phát hành trên GitHub theo GPL-3.0 để cộng đồng kiểm tra.',
      '<strong>Xác minh bản tải:</strong> Dự án cung cấp Sigstore và build attestation cho các bản phát hành.',
    ],
  },
  {
    question: 'Windows hoặc phần mềm diệt virus cảnh báo VKey, tôi nên làm gì?',
    answers: [
      '<strong>Kiểm tra nguồn tải:</strong> Chỉ tải từ GitHub Releases chính thức và xác minh Sigstore attestation trước khi tạo ngoại lệ.',
      '<strong>Cảnh báo theo hành vi:</strong> Bộ gõ cần đọc và gửi lại phím để đặt dấu nên có thể bị nhận diện nhầm. Trạng thái ký số tùy từng phiên bản.',
      `${external(docsUrl('ANTIVIRUS.md'), 'Xem cách xác minh, khôi phục và xử lý cảnh báo')}.`,
    ],
  },
  {
    question: 'Có ESET và không gõ được tiếng Việt trên Edge/Chrome, tôi nên làm gì?',
    answers: [
      '<strong>Kiểm tra tiện ích:</strong> Mở <code>edge://extensions</code>, <code>chrome://extensions</code> hoặc <code>about:addons</code> trên Firefox và tìm tiện ích ESET. Dù không thấy, hãy kiểm tra <strong>Browser protection / Safe Banking &amp; Browsing</strong> trong ứng dụng ESET.',
      '<strong>Thêm ngoại lệ:</strong> Trong ESET, mở <strong>Advanced setup (F5) → Protections → Browser protection → Browser protection allowlist → Edit → Add</strong>. Chọn đúng đường dẫn <code>VKey.exe</code> hoặc <code>VKeyClassic.exe</code> đang chạy; nếu dùng TSF, thêm cả <code>VKeyTSF.dll</code>. Chỉ thêm DLL chưa đủ cho Hook mặc định.',
      '<strong>Áp dụng:</strong> Lưu thiết lập, thoát hoàn toàn trình duyệt rồi mở lại. Có thể giữ <strong>Secure all browsers</strong> bật sau khi thêm ngoại lệ.',
      `<a href="${guidePath}#eset-browser">Xem hướng dẫn ESET chi tiết và cách xử lý nếu vẫn lỗi</a>.`,
    ],
  },
  {
    question: 'VKey có mấy phiên bản? Khác nhau như thế nào?',
    answers: [
      '<strong>Bản Tiêu chuẩn (Sciter UI):</strong> Tự đổi giao diện sáng hoặc tối theo Windows và có thể nạp engine Rust tùy chọn.',
      '<strong>Bản Classic:</strong> Giao diện Win32 native. Bản phát hành chính thức không nạp engine Rust.',
    ],
  },
  {
    question: 'SignPath Foundation áp dụng cho những tệp nào?',
    answers: [
      '<strong>Hiện trạng v4.3:</strong> Cả Sciter và Classic đều chưa ký Authenticode; Windows hoặc antivirus có thể cảnh báo. SignPath không chấp thuận ký bản Sciter vì sử dụng thành phần mã nguồn đóng.',
      '<strong>Cập nhật từ v4.3.1:</strong> Cả hai phiên bản dùng chữ ký gói của dự án để cập nhật tự động. Từ v4.2 hoặc v4.3.0 cần cài thủ công một lần; chữ ký gói không thay thế Authenticode hay gỡ cảnh báo SmartScreen.',
      '<strong>Đang chờ phê duyệt lại:</strong> Phương án chỉ ký Classic chưa được SignPath chấp thuận lại.',
      '<strong>Phạm vi đề xuất:</strong> Chỉ gồm <code>VKeyClassic.exe</code>, <code>VKeyTSF.dll</code> và <code>VKeyWatchdog.exe</code> được build từ mã nguồn GPL-3.0 công khai.',
      '<strong>Cấu hình riêng:</strong> Artifact Classic được build với Rust engine bị compile-out hoàn toàn và không chứa hoặc nạp Sciter.',
      '<strong>Ngoài phạm vi:</strong> VKeyApp, installer dùng Sciter, Rust engine và thành phần proprietary không được gửi Foundation ký. <code>VKeyBrowserHost.exe</code> là mã nguồn mở GPL-3.0 nhưng không nằm trong request ba tệp hiện tại.',
    ],
  },
  {
    question: 'Engine Rust Nâng cao là gì và có bắt buộc dùng không?',
    answers: [
      '<strong>Không bắt buộc:</strong> VKey mặc định dùng engine C++20 có sẵn cho các chức năng gõ tiếng Việt thông thường.',
      '<strong>Tính năng mở rộng:</strong> Engine Rust bổ sung tự sửa một số lỗi đảo phím và nhận diện từ tiếng Anh. Tính năng này mặc định tắt.',
    ],
  },
  {
    question: 'Chơi game có bị dính phím di chuyển (WASD) không?',
    answers: [
      '<strong>Cấu hình theo game:</strong> Chọn <strong>Chế độ Game (WASD)</strong> cho ứng dụng cần dùng hoặc gán một phím tắt để chuyển nhanh.',
      '<strong>Lưu ý tương thích:</strong> Cách gửi phím có thể cần điều chỉnh theo từng game và các phần mềm đang chạy cùng lúc.',
    ],
  },
  {
    question: 'Làm sao để tự động đổi chế độ tiếng Anh/Việt theo từng app?',
    answers: [
      '<strong>Lưu chế độ theo app:</strong> VKey tự động ghi nhớ trạng thái V hoặc E cho từng cửa sổ làm việc.',
      '<strong>Khoá chế độ:</strong> Cố định luôn là <code>E</code> (cho IDE/Game) hoặc <code>V</code> (cho app Chat) để tránh đổi nhầm.',
    ],
  },
  {
    question: 'Làm sao đặt lại “Khởi động cùng Windows” khi autostart không hoạt động?',
    answers: [
      '<strong>Thử đăng ký lại:</strong> Trong Settings, tắt “Khởi động cùng Windows”, sau đó bật lại để cập nhật đường dẫn hiện tại.',
      '<strong>Nếu vẫn lỗi:</strong> Tắt VKey, gỡ cấu hình cũ trong Registry và Task Scheduler, rồi mở VKey và bật lại autostart.',
      `${external(docsUrl('uninstall-autostart.md'), 'Xem hướng dẫn đặt lại autostart bằng Command Line')}.`,
    ],
  },
  {
    question: 'Tôi có thể dùng VKey cho công việc và doanh nghiệp không?',
    answers: [
      '<strong>Có thể dùng miễn phí:</strong> VKey được phát hành theo giấy phép <strong>GPL-3.0</strong>.',
      'Cá nhân và doanh nghiệp có thể sử dụng phần mềm. Khi phân phối lại hoặc sửa đổi, cần tuân thủ các điều khoản GPL-3.0.',
    ],
  },
];
