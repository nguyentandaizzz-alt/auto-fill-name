/*
 * Auto Fill Name v3 - Hướng dẫn từng bước (nút "?")
 * Nội dung khác nhau cho chế độ "Chỉ chữ" và "Chữ + Ảnh".
 */
(function (global) {
  var G = "#34D399", G2 = "#16945F", B = "#60A5FA", W = "#F5FAF7", M = "#929292", S = "#2B2B2B";

  function art(inner, w, h) {
    return '<svg viewBox="0 0 ' + (w || 300) + ' ' + (h || 110) + '" width="' + (w || 300) + '" height="' + (h || 110) + '">' + inner + '</svg>';
  }
  function board(x, y, w, h) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="#fff"/>'; }
  function txt(x, y, s, size, col, weight) { return '<text x="' + x + '" y="' + y + '" font-family="Inter,Arial" font-size="' + (size || 12) + '" font-weight="' + (weight || 700) + '" fill="' + (col || "#111") + '">' + s + '</text>'; }
  function selBox(x, y, w, h) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="' + B + '" stroke-width="1.5"/>'; }
  function photo(x, y, w, h) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#cfd8dc"/>' +
      '<circle cx="' + (x + w / 2) + '" cy="' + (y + h * 0.38) + '" r="' + (w * 0.18) + '" fill="#90a4ae"/>' +
      '<rect x="' + (x + w * 0.2) + '" y="' + (y + h * 0.62) + '" width="' + (w * 0.6) + '" height="' + (h * 0.38) + '" rx="' + (w * 0.2) + '" fill="#90a4ae"/>';
  }
  function sheet(cols, rows) {
    var x0 = 20, y0 = 14, cw = 260 / cols.length, rh = 18, s = "";
    cols.forEach(function (c, i) {
      s += '<rect x="' + (x0 + i * cw) + '" y="' + y0 + '" width="' + cw + '" height="' + rh + '" fill="' + G2 + '" stroke="#111"/>' + txt(x0 + i * cw + 5, y0 + 13, c, 10, W, 700);
    });
    rows.forEach(function (r, j) {
      r.forEach(function (c, i) {
        s += '<rect x="' + (x0 + i * cw) + '" y="' + (y0 + rh * (j + 1)) + '" width="' + cw + '" height="' + rh + '" fill="' + S + '" stroke="#111"/>' + txt(x0 + i * cw + 5, y0 + rh * (j + 1) + 13, c, 10, W, 500);
      });
    });
    return art(s, 300, y0 + rh * (rows.length + 1) + 10);
  }
  function panelBtn(label) {
    return art('<rect x="40" y="30" width="220" height="40" rx="8" fill="' + S + '" stroke="#454545"/>' + txt(150, 55, label, 13, W, 700).replace("<text", '<text text-anchor="middle"') +
      '<path d="M215 62l14 30 5-11 11-5z" fill="' + W + '" stroke="#111"/>', 300, 100);
  }

  var TEXT_STEPS = [
    { t: "Chuẩn bị file thiết kế", a: art(board(70, 10, 160, 90) + txt(85, 45, "TÊN KHÁCH", 15) + txt(85, 72, "Chức danh", 11, "#555", 500)),
      d: "Mở file thiệp/thẻ trong Illustrator. Gõ <b>chữ mẫu</b> (vd \"TÊN KHÁCH\", \"Chức danh\") đúng vị trí, font, màu, cỡ bạn muốn. Plugin sẽ giữ nguyên định dạng đó, chỉ thay nội dung." },
    { t: "Chuẩn bị dữ liệu", a: sheet(["Tên file", "Tên", "Chức danh"], [["Thiep_An", "Nguyễn Văn An", "Giám đốc"], ["Thiep_Binh", "Trần Bình", "Kế toán"]]),
      d: "Làm bảng trong Excel hoặc Google Sheets: <b>mỗi dòng = 1 file</b> xuất ra. Có 1 cột làm tên file, các cột còn lại là chữ cần điền. Bấm <b>↓ Tải Excel mẫu</b> để có file mẫu đúng cấu trúc." },
    { t: "Nạp dữ liệu vào panel", a: panelBtn("Chọn file CSV / Excel"),
      d: "Bấm <b>Chọn file CSV / Excel</b> (hoặc kéo thả file vào). Không cần lưu UTF-8, file Excel .xlsx dùng được luôn. Hoặc copy các ô trong Google Sheets rồi <b>dán</b>." },
    { t: "Chọn khung chữ", a: art(board(70, 10, 160, 90) + txt(85, 45, "TÊN KHÁCH", 15) + selBox(82, 30, 106, 20) + txt(85, 72, "Chức danh", 11, "#555", 500) + selBox(82, 62, 66, 14)),
      d: "Trên artboard, giữ <kbd>Shift</kbd> và bấm chọn các <b>chữ mẫu</b>, rồi bấm <b>Lấy khung chữ đang chọn</b>. Mỗi khung hiện 1 dòng <b>chữ ← cột</b>: kiểm tra và đổi cột nếu cần." },
    { t: "Xem trước", a: art(board(70, 10, 160, 90) + txt(85, 45, "Nguyễn Văn An", 13) + txt(85, 72, "Giám đốc", 11, "#555", 500)),
      d: "Ô <b>Xem trước</b> hiện kết quả của dòng đang chọn. Bấm <b>‹ ›</b> để xem dòng khác. Tên quá dài sẽ <b>tự thu nhỏ</b>, không tràn ra ngoài artboard." },
    { t: "Tạo kết quả", a: panelBtn("Tạo 25 trang mới"),
      d: "<b>Tạo trang mới kế bên</b>: mỗi dòng thành 1 artboard mới bên phải, hết chỗ tự xuống hàng, không xoá gì. Hoặc chọn <b>Xuất file ảnh/PDF</b> + thư mục lưu. Chọn <b>Số lượng</b>: Tất cả hoặc chỉ vài dòng đầu để thử." }
  ];

  var IMAGE_STEPS = [
    { t: "Chuẩn bị file thiết kế", a: art(board(60, 10, 180, 90) + txt(72, 45, "TÊN KHÁCH", 14) + txt(72, 70, "Chức danh", 10, "#555", 500) + '<rect x="168" y="22" width="58" height="66" fill="none" stroke="' + G + '" stroke-width="2" stroke-dasharray="4 3"/>' + txt(176, 60, "ẢNH", 11, G, 700)),
      d: "Gõ <b>chữ mẫu</b> như chế độ Chỉ chữ. Thêm <b>hình chữ nhật / hình tròn</b> ở chỗ đặt ảnh: đó là <b>khung ảnh</b>. Ảnh sẽ được cắt đúng theo hình này." },
    { t: "Chuẩn bị dữ liệu + ảnh", a: sheet(["Tên file", "Tên", "Ảnh"], [["Thiep_An", "Nguyễn Văn An", "an.jpg"], ["Thiep_Binh", "Trần Bình", "binh"]]),
      d: "Thêm cột <b>Ảnh</b> ghi <b>tên file ảnh</b> (vd <b>an.jpg</b>, không cần đuôi cũng được). Để tất cả ảnh vào <b>1 thư mục</b>." },
    { t: "Nạp dữ liệu", a: panelBtn("Chọn file CSV / Excel"),
      d: "Bấm <b>Chọn file CSV / Excel</b> hoặc kéo thả file vào panel." },
    { t: "Chọn khung chữ", a: art(board(60, 10, 180, 90) + txt(72, 45, "TÊN KHÁCH", 14) + selBox(70, 30, 96, 20) + '<rect x="168" y="22" width="58" height="66" fill="none" stroke="#ccc" stroke-width="2" stroke-dasharray="4 3"/>'),
      d: "Chọn các <b>chữ mẫu</b> → bấm <b>Lấy khung chữ đang chọn</b>." },
    { t: "Chọn khung ảnh", a: art(board(60, 10, 180, 90) + txt(72, 45, "TÊN KHÁCH", 14) + '<rect x="168" y="22" width="58" height="66" fill="none" stroke="' + G + '" stroke-width="2" stroke-dasharray="4 3"/>' + selBox(166, 20, 62, 70)),
      d: "Chọn <b>khung ảnh</b> (hình chữ nhật/hình tròn) → bấm <b>Lấy khung ảnh đang chọn</b>. Chọn kiểu <b>Lấp đầy</b> (cắt cho kín khung) hoặc <b>Vừa khung</b> (không cắt ảnh)." },
    { t: "Thư mục ảnh", a: art('<rect x="50" y="15" width="200" height="80" rx="10" fill="none" stroke="' + G + '" stroke-width="2" stroke-dasharray="6 4"/>' + '<path d="M120 42h22l8 8h30v30h-60z" fill="' + G2 + '"/>' + txt(150, 92, "Kéo thả thư mục vào đây", 10, M, 500).replace("<text", '<text text-anchor="middle"')),
      d: "<b>Kéo thả thư mục ảnh</b> vào ô trong panel, hoặc bấm <b>Chọn…</b>. Panel báo ngay có bao nhiêu ảnh tìm thấy và dòng nào thiếu ảnh." },
    { t: "Xem trước & xuất", a: art(board(60, 10, 180, 90) + txt(72, 45, "Nguyễn Văn An", 12) + txt(72, 70, "Giám đốc", 10, "#555", 500) + photo(168, 22, 58, 66)),
      d: "Kiểm tra <b>Xem trước</b>, rồi bấm <b>Tạo trang mới</b> (mỗi dòng 1 artboard kế bên) hoặc chọn <b>Xuất file ảnh/PDF</b>. Artboard mẫu luôn được giữ nguyên." }
  ];

  var steps = TEXT_STEPS, i = 0;
  function $(id) { return document.getElementById(id); }
  function render() {
    var s = steps[i];
    $("guideStep").textContent = "Bước " + (i + 1) + " / " + steps.length;
    $("guideArt").innerHTML = s.a;
    $("guideTitle").textContent = s.t;
    $("guideText").innerHTML = s.d;
    var dots = "";
    for (var k = 0; k < steps.length; k++) dots += "<i" + (k === i ? " class='on'" : "") + "></i>";
    $("guideDots").innerHTML = dots;
    $("guidePrev").style.visibility = i === 0 ? "hidden" : "visible";
    $("guideNext").textContent = i === steps.length - 1 ? "Bắt đầu thôi" : "Tiếp";
  }
  function open(mode) {
    steps = mode === "image" ? IMAGE_STEPS : TEXT_STEPS; i = 0;
    $("guide").className = "modal"; render();
  }
  function close() { $("guide").className = "modal hidden"; }
  document.addEventListener("DOMContentLoaded", function () {});
  $("guideClose").onclick = close;
  $("guidePrev").onclick = function () { if (i > 0) { i--; render(); } };
  $("guideNext").onclick = function () { if (i < steps.length - 1) { i++; render(); } else close(); };
  $("guide").addEventListener("click", function (e) { if (e.target === $("guide")) close(); });

  global.AFNGuide = { open: open };
})(window);
