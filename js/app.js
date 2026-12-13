// =====================================================
// Auto Fill Name v3 - Web App (QuickForm Suite)
// Chạy trên GitHub Pages; mở trong Illustrator qua vỏ CEP.
// ES5 thuần để chạy được trên CEP 7 (Illustrator CC 2017).
// Developed by Đại Nguyễn
// =====================================================
(function () {
  var APP_VERSION = "3.0.1";
  var STORE_KEY = "afn3.settings";
  var $ = function (id) { return document.getElementById(id); };
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function letter(i) { var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function norm(s) { s = String(s || "").toLowerCase(); if (s.normalize) s = s.normalize("NFD").replace(/[̀-ͯ]/g, ""); return s.replace(/đ/g, "d").replace(/[^a-z0-9]/g, ""); }
  var IMG_EXT = /\.(jpe?g|png|tiff?|psd|gif|bmp|webp|svg|pdf|ai|eps)$/i;
  var IMG_HEAD = /^(anh|hinh|hinhanh|anhdaidien|avatar|image|images|img|photo|picture|logo|anh\d+|hinh\d+|image\d+)$/;

  // ---------- Cài đặt (nhớ giữa các lần mở) ----------
  var DEF = { mode: "text", format: "JPG", scale: "2", quality: 90, transparent: false, dupMode: "suffix", outFolder: "", imgFolder: "",
              namePrefix: "", nameSuffix: "", hasHeader: true, fit: "artboard", imgMode: "fill", guided: false,
              output: "layout", countMode: "all", countN: 1, preview: true };
  var DONATE_URL = "https://github.com/nguyentandaizzz-alt/quickform-notice";
  var S = JSON.parse(JSON.stringify(DEF));
  try { var sv = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); if (sv) for (var k in sv) if (k in DEF) S[k] = sv[k]; } catch (e) {}
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

  // ---------- Trạng thái ----------
  var D = null;                 // { name, info, rows }
  var ST = null, SI = null;     // kết quả quét khung chữ / khung ảnh
  var MAP = {};                 // id khung -> số cột (-1 = không điền)
  var IMGS = null;              // { folder, files, idx, base }
  var NAMECOL = -1, NAMECOL_SET = false;
  var pvIndex = 0, running = false, stopFlag = false;

  var cs = null;
  try { if (window.__adobe_cep__ && typeof CSInterface !== "undefined") cs = new CSInterface(); } catch (e) { cs = null; }

  // ---------- Thông báo ----------
  function banner(msg, kind) {
    var b = $("banner");
    if (!msg) { b.className = "banner hidden"; return; }
    b.className = "banner " + (kind || "");
    b.innerHTML = "<span>" + msg + "</span>";
  }
  function confirmBox(title, text, okLabel) {
    return new Promise(function (res) {
      $("modalTitle").textContent = title; $("modalText").textContent = text;
      $("modalOk").textContent = okLabel || "Đồng ý";
      $("modal").className = "modal";
      function done(v) { $("modal").className = "modal hidden"; $("modalOk").onclick = $("modalCancel").onclick = null; res(v); }
      $("modalOk").onclick = function () { done(true); };
      $("modalCancel").onclick = function () { done(false); };
    });
  }

  // ---------- Cầu nối Illustrator ----------
  function asciiEscape(s) {
    return s.replace(/[\u007f-￿]/g, function (c) { return "\\u" + ("0000" + c.charCodeAt(0).toString(16)).slice(-4); });
  }
  function evalJsx(script) { return new Promise(function (res) { cs.evalScript(script, function (r) { res(r); }); }); }
  var jsxReady = null;
  function loadJsx() {
    if (jsxReady) return jsxReady;
    jsxReady = new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open("GET", "jsx/autofill.jsx?v=" + APP_VERSION + "-" + Date.now(), true);
      x.onload = function () {
        if (x.status < 200 || x.status >= 300) return reject(new Error("Không tải được lõi Illustrator (" + x.status + ")"));
        evalJsx(asciiEscape(x.responseText)).then(function (r) {
          if (r === "AFN_READY") resolve(); else reject(new Error("Nạp lõi Illustrator lỗi: " + r));
        });
      };
      x.onerror = function () { reject(new Error("Mất mạng, không tải được lõi Illustrator")); };
      x.send();
    });
    jsxReady.catch(function () { jsxReady = null; });
    return jsxReady;
  }
  var queue = Promise.resolve();
  /** Gọi AFN_xxx(obj) -> object. Xếp hàng để không chạy chồng lệnh trong Illustrator */
  function call(fn, obj) {
    if (!cs) return Promise.reject(new Error("Đang xem trên trình duyệt: hãy mở panel trong Illustrator."));
    var p = queue.then(function () { return loadJsx(); }).then(function () {
      var arg = obj === undefined ? "" : asciiEscape(JSON.stringify(obj));
      return evalJsx(fn + "(" + arg + ")");
    }).then(function (r) {
      try { return JSON.parse(r); } catch (e) { throw new Error("Illustrator không phản hồi (" + String(r).slice(0, 80) + ")"); }
    });
    queue = p.catch(function () {});
    return p;
  }
  function errText(code) {
    var M = {
      NO_DOC: "Chưa mở file thiết kế nào trong Illustrator.",
      DOC_CHANGED: "Bạn đã chuyển sang file Illustrator khác. Hãy bấm \"Lấy khung\" lại.",
      PDF_NEED_SAVED_AI: "Để xuất PDF, file thiết kế phải là file .ai đã lưu (File > Save As > .ai).",
      NO_JOB: "Phiên xuất đã kết thúc. Hãy bấm xuất lại.",
      NO_SPACE: "Hết chỗ trên vùng làm việc Illustrator.",
      MAX_ARTBOARDS: "Illustrator chỉ cho tối đa 1000 artboard."
    };
    return M[code] || code;
  }

  // =====================================================
  // CHẾ ĐỘ: Chỉ chữ / Chữ + Ảnh
  // =====================================================
  function isImg() { return S.mode === "image"; }
  function setMode(m) {
    S.mode = m; save();
    each(document.querySelectorAll(".mode"), function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === m); });
    $("b3").classList.toggle("hidden", !isImg());
    // đánh số khối
    var nums = isImg() ? ["1", "2", "3", "4"] : ["1", "2", "", "3"];
    ["b1", "b2", "b3", "b4"].forEach(function (id, i) { var n = $(id).querySelector(".num"); if (n) n.textContent = nums[i]; });
    refresh();
  }
  each(document.querySelectorAll(".mode"), function (b) { b.onclick = function () { setMode(b.getAttribute("data-mode")); }; });
  $("helpBtn").onclick = function () { AFNGuide.open(S.mode); };

  // =====================================================
  // DỮ LIỆU
  // =====================================================
  function headers() {
    if (!D || !D.rows.length) return [];
    var n = D.rows[0].length, h = [];
    for (var i = 0; i < n; i++) {
      var t = S.hasHeader ? (D.rows[0][i] || "") : "";
      h.push(letter(i) + (t ? " · " + t : ""));
    }
    return h;
  }
  function headText(i) { return D && S.hasHeader ? (D.rows[0][i] || "") : ""; }
  function allRows() { return D ? (S.hasHeader ? D.rows.slice(1) : D.rows) : []; }
  function dataRows() {
    var r = allRows();
    var a = Math.max(1, parseInt($("rowFrom").value, 10) || 1), b = Math.min(r.length, parseInt($("rowTo").value, 10) || r.length);
    var out = [];
    for (var i = a - 1; i < b; i++) out.push({ n: i + 1, v: r[i] });
    if (S.countMode === "n") out = out.slice(0, Math.max(1, parseInt(S.countN, 10) || 1));
    return out;
  }
  function guessHeader(rows) {
    if (rows.length < 2) return false;
    if (/stt|t[eê]n|name|text|ch[uứ]c|[aả]nh|image|file|h[oọ]/i.test(rows[0].join(" "))) return true;
    return rows[0].filter(function (c) { return /^\d+([.,]\d+)?$/.test(c); }).length === 0;
  }
  function setData(res, name) {
    if (!res.rows.length) { banner("File không có dữ liệu.", "err"); return; }
    D = { name: name, info: res.info, rows: res.rows };
    S.hasHeader = guessHeader(res.rows); $("hasHeader").checked = S.hasHeader;
    $("rowFrom").value = 1; $("rowTo").value = allRows().length;
    NAMECOL_SET = false; pvIndex = 0;
    $("tableBox").className = "hidden"; $("tableToggle").textContent = "Xem";
    banner("");
    autoMap(); refresh();
  }
  function renderData() {
    $("drop").classList.toggle("hidden", !!D);
    if (!D) { $("dataInfo").className = "file-line hidden"; $("tableBox").className = "hidden"; $("dataWarn").innerHTML = ""; return; }
    $("dataInfo").className = "file-line";
    $("dataName").textContent = D.name;
    var rows = allRows(), hs = headers();
    $("dataMeta").textContent = rows.length + " dòng · " + hs.length + " cột"; $("dataMeta").title = D.info;
    var h = "<tr><th class='rn'>#</th>";
    hs.forEach(function (t) { h += "<th title='" + esc(t) + "'>" + esc(t) + "</th>"; });
    h += "</tr>";
    rows.slice(0, 60).forEach(function (r, i) {
      h += "<tr><td class='rn'>" + (i + 1) + "</td>";
      r.forEach(function (c) { h += c ? "<td title='" + esc(c) + "'>" + esc(c.replace(/\r/g, " ⏎ ")) + "</td>" : "<td class='empty'>trống</td>"; });
      h += "</tr>";
    });
    if (rows.length > 60) h += "<tr><td class='rn'>…</td><td colspan='" + hs.length + "' class='empty'>và " + (rows.length - 60) + " dòng nữa</td></tr>";
    $("dataTable").innerHTML = h;
    var w = [];
    var legacy = rows.slice(0, 50).some(function (r) { return r.some(function (c) { return /[À-ÿ]{2,}/.test(c) && !/[Ạ-ỹ]/.test(c); }); });
    if (legacy) w.push("Có chữ giống bảng mã cũ (TCVN3/VNI). Nếu thấy chữ lạ, hãy chuyển dữ liệu sang Unicode.");
    $("dataWarn").innerHTML = w.map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("");
  }
  function bindDrop(el, onFiles) {
    ["dragenter", "dragover"].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); el.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); e.stopPropagation(); el.classList.remove("over"); }); });
    el.addEventListener("drop", function (e) { onFiles(e.dataTransfer); });
  }
  bindDrop($("drop"), function (dt) {
    var f = dt.files[0];
    if (!f) return;
    if (!/\.(csv|txt|tsv|xlsx?)$/i.test(f.name)) { banner("Hãy thả file .csv, .txt hoặc .xlsx", "warn"); return; }
    loadFile(f);
  });
  // thả file dữ liệu vào bất kỳ đâu trên panel cũng nhận
  document.addEventListener("dragover", function (e) { e.preventDefault(); });
  document.addEventListener("drop", function (e) {
    e.preventDefault();
    var f = e.dataTransfer && e.dataTransfer.files[0];
    if (f && /\.(csv|txt|tsv|xlsx?)$/i.test(f.name)) loadFile(f);
  });
  $("fileInput").onchange = function () { var f = this.files[0]; if (f) loadFile(f); this.value = ""; };
  function loadFile(f) {
    banner("Đang đọc " + esc(f.name) + "…");
    AFNData.readFile(f).then(function (res) { setData(res, f.name); }).catch(function (e) { banner(esc(e.message || e), "err"); });
  }
  $("pasteToggle").onclick = function () { $("pasteBox").classList.toggle("hidden"); };
  $("pasteApply").onclick = function () {
    var t = $("pasteArea").value;
    if (!t.replace(/\s/g, "")) { banner("Chưa có dữ liệu để dán.", "warn"); return; }
    setData(AFNData.readPaste(t), "Dữ liệu dán từ bảng tính");
    $("pasteBox").classList.add("hidden");
  };
  $("dataClear").onclick = function () { D = null; refresh(); };
  $("tableToggle").onclick = function () { var hid = $("tableBox").classList.toggle("hidden"); this.textContent = hid ? "Xem" : "Ẩn"; };
  $("hasHeader").onchange = function () { S.hasHeader = this.checked; save(); $("rowTo").value = allRows().length; NAMECOL_SET = false; autoMap(); refresh(); };
  $("rowFrom").oninput = $("rowTo").oninput = function () { pvIndex = 0; refresh(); };

  // ----- File Excel mẫu (.xlsx: mở bằng Excel không bị dồn 1 cột như CSV) -----
  function sampleRows() {
    return isImg()
      ? [["STT", "Tên file", "Tên", "Chức danh", "Ảnh"],
         [1, "Thiep_Nguyen_Van_An", "Nguyễn Văn An", "Giám đốc", "an.jpg"],
         [2, "Thiep_Tran_Thi_Binh", "Trần Thị Bình", "Trưởng phòng Kinh doanh", "binh.jpg"],
         [3, "Thiep_Le_Hoang", "Lê Hoàng", "Nhân viên", "hoang"]]
      : [["STT", "Tên file", "Tên", "Chức danh", "Ghi chú"],
         [1, "Thiep_Nguyen_Van_An", "Nguyễn Văn An", "Giám đốc", "Khách mời VIP"],
         [2, "Thiep_Tran_Thi_Binh", "Trần Thị Bình", "Trưởng phòng Kinh doanh", "Bàn số 2"],
         [3, "Thiep_Le_Hoang", "Lê Hoàng", "Nhân viên", ""]];
  }
  $("sampleBtn").onclick = function () {
    var name = isImg() ? "Mau_Chu_va_Anh.xlsx" : "Mau_Chi_Chu.xlsx", btn = this, label = btn.textContent;
    btn.disabled = true; btn.textContent = "Đang tạo…";
    AFNData.makeXLSX(sampleRows(), "Du lieu").then(function (b64) {
      if (cs) {
        return call("AFN_saveDialog", { name: name, ext: "xlsx" }).then(function (r) {
          if (!r.ok) throw new Error(r.error);
          if (!r.path) return;   // bấm Huỷ
          return call("AFN_writeB64", { path: r.path, b64: b64, append: false }).then(function (w) {
            if (!w.ok) throw new Error(w.error);
            banner("Đã lưu file mẫu: " + esc(r.path), "ok");
          });
        });
      }
      var bin = atob(b64), u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }).catch(function (e) { banner("Không tạo được file mẫu: " + esc(e.message || e), "err"); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  };

  // =====================================================
  // KHUNG CHỮ / KHUNG ẢNH
  // =====================================================
  function scan(kind) {
    var btn = kind === "text" ? $("scanText") : $("scanImage"), info = kind === "text" ? $("textInfo") : $("imageInfo");
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "Đang lấy khung…";
    call("AFN_scan", { kind: kind }).then(function (r) {
      if (!r.ok) throw new Error(errText(r.error));
      if (kind === "text") ST = r; else SI = r;
      if (!r.slots.length) {
        info.className = "info err";
        info.textContent = r.otherKind
          ? (kind === "text" ? "⚠ Bạn đang chọn hình, không phải chữ. Hãy chọn các CHỮ mẫu rồi bấm lại." : "⚠ Bạn đang chọn chữ. Hãy chọn HÌNH làm khung ảnh rồi bấm lại.")
          : "⚠ Chưa chọn gì trong Illustrator! Hãy chọn " + (kind === "text" ? "các chữ mẫu" : "hình làm khung ảnh") + " rồi bấm lại.";
      } else {
        var lays = [];
        r.slots.forEach(function (s) { if (s.layer && lays.indexOf(s.layer) < 0) lays.push(s.layer); });
        info.className = "info ok";
        info.textContent = "✓ Đã chọn " + r.slots.length + (kind === "text" ? " khung chữ" : " khung ảnh") +
          (lays.length ? " · Layer: " + lays.join(", ") : "") +
          (r.otherKind ? " · bỏ qua " + r.otherKind + (kind === "text" ? " hình" : " chữ") : "");
      }
      $("restoreBox").classList.toggle("hidden", !r.pendingRestore);
      autoMap(); refresh();
    }).catch(function (e) { info.className = "info err"; info.textContent = "⚠ " + (e.message || e); })
      .then(function () { btn.disabled = false; btn.textContent = label; });
  }
  $("scanText").onclick = function () { scan("text"); };
  $("scanImage").onclick = function () { scan("image"); };
  $("restoreBtn").onclick = function () {
    call("AFN_restore").then(function (r) {
      banner(r.ok ? "Đã trả về " + r.restored + " khung như cũ." : esc(r.error), r.ok ? "ok" : "err");
      $("restoreBox").classList.add("hidden");
    }).catch(function (e) { banner(esc(e.message), "err"); });
  };

  function textSlots() { return ST ? ST.slots : []; }
  function imageSlots() { return isImg() && SI ? SI.slots : []; }
  function activeSlots() { return textSlots().concat(imageSlots()); }
  function docInfo() { return ST || SI; }

  /** Tự gán cột cho từng khung */
  function autoMap() {
    if (!D) return;
    var hs = D.rows[0].map(function (c, i) { return headText(i); });
    var ncol = D.rows[0].length;
    if (!NAMECOL_SET) {
      NAMECOL = -1;
      for (var i = 0; i < hs.length; i++) if (/name ?export|t[eê]n ?file|file ?name|^export|^file/i.test(hs[i])) { NAMECOL = i; break; }
      if (NAMECOL < 0 && ncol >= 2 && /^(stt|no|tt)$/.test(norm(hs[0]))) NAMECOL = 1;
    }
    var used = {};
    if (NAMECOL >= 0) used[NAMECOL] = true;
    if (/^(stt|no|tt)$/.test(norm(hs[0]))) used[0] = true;
    var all = (ST ? ST.slots : []).concat(SI ? SI.slots : []);
    all.forEach(function (s) { if (MAP[s.id] !== undefined && MAP[s.id] < ncol && MAP[s.id] >= 0) used[MAP[s.id]] = true; });
    var fresh = all.filter(function (s) { return MAP[s.id] === undefined || MAP[s.id] >= ncol; });
    // 1) tiêu đề trùng chữ trong khung
    fresh.forEach(function (s) {
      if (s.kind !== "text" || !s.text) return;
      for (var j = 0; j < hs.length; j++) if (!used[j] && hs[j] && norm(hs[j]) === norm(s.text)) { MAP[s.id] = j; used[j] = true; return; }
    });
    // 2) khung ảnh <-> cột "Ảnh / Hình / Image"
    fresh.forEach(function (s) {
      if (s.kind !== "image" || MAP[s.id] !== undefined && MAP[s.id] < ncol) return;
      for (var k = 0; k < hs.length; k++) if (!used[k] && IMG_HEAD.test(norm(hs[k]))) { MAP[s.id] = k; used[k] = true; return; }
      MAP[s.id] = -1;
    });
    for (var q = 0; q < hs.length; q++) if (IMG_HEAD.test(norm(hs[q]))) used[q] = true;
    // 3) khung chữ còn lại: lần lượt
    fresh.forEach(function (s) {
      if (s.kind !== "text" || (MAP[s.id] !== undefined && MAP[s.id] < ncol)) return;
      var col = -1;
      for (var c = 0; c < ncol; c++) if (!used[c]) { col = c; used[c] = true; break; }
      MAP[s.id] = col;
    });
  }
  function mapped(list) { return list.filter(function (s) { return MAP[s.id] !== undefined && MAP[s.id] >= 0; }); }

  function renderSlots(box, list) {
    if (!list.length) { box.innerHTML = ""; return; }
    var hs = headers();
    var h = "";
    list.forEach(function (s, i) {
      var col = MAP[s.id] === undefined ? -1 : MAP[s.id];
      var isT = s.kind === "text";
      var warn = [];
      if (s.hidden) warn.push("Khung đang bị ẩn, sẽ không thấy khi xuất");
      if (s.artboard < 0) warn.push("Nằm ngoài artboard");
      var opts = "<option value='-1'" + (col < 0 ? " selected" : "") + ">— Không điền —</option>";
      hs.forEach(function (t, j) { opts += "<option value='" + j + "'" + (j === col ? " selected" : "") + ">" + esc(t) + "</option>"; });
      if (!hs.length) opts = "<option value='-1'>(nạp dữ liệu trước)</option>";
      h += "<div class='map-row" + (isT ? "" : " img") + "'><span class='map-ic'>" + (isT ? "T" : "▣") + "</span>" +
        "<span class='map-lab' title='" + esc(s.text || "") + "'>" + (isT ? esc(s.text || "(chữ trống)") : "Khung ảnh " + (i + 1)) +
        (s.layer ? "<span class='map-layer'>Layer: " + esc(s.layer) + "</span>" : "") + "</span>" +
        "<span class='map-arrow'>←</span><select data-id='" + s.id + "'>" + opts + "</select></div>" +
        warn.map(function (x) { return "<div class='map-warn'>⚠ " + esc(x) + "</div>"; }).join("");
    });
    box.innerHTML = h;
    each(box.querySelectorAll("select"), function (el) {
      el.onchange = function () { MAP[el.getAttribute("data-id")] = parseInt(el.value, 10); refresh(); };
    });
  }

  // ----- Ảnh: thư mục, kéo thả -----
  $("imgPick").onclick = function () {
    call("AFN_pickFolder", { title: "Chọn thư mục chứa ảnh" }).then(function (r) {
      if (r.ok && r.path) { S.imgFolder = r.path; save(); loadImgList(); }
    }).catch(function (e) { banner(esc(e.message), "err"); });
  };
  function loadImgList() {
    if (!S.imgFolder || !cs) { IMGS = null; refresh(); return; }
    call("AFN_listImages", { folder: S.imgFolder }).then(function (r) {
      if (!r.ok) { IMGS = null; banner(esc(r.error), "warn"); refresh(); return; }
      var idx = {}, base = {};
      r.files.forEach(function (f) { idx[f.toLowerCase()] = f; var b = f.replace(/\.[^.]+$/, "").toLowerCase(); if (!base[b]) base[b] = f; });
      IMGS = { folder: r.folder, files: r.files, idx: idx, base: base };
      refresh();
    });
  }
  // kéo thả thư mục (hoặc nhiều ảnh) vào ô
  bindDrop($("imgDrop"), function (dt) { collectDropped(dt).then(takeImages); });
  $("imgDrop").onclick = function (e) { e.preventDefault(); $("imgPick").click(); };
  function collectDropped(dt) {
    var items = dt.items, entries = [];
    if (items && items.length && items[0].webkitGetAsEntry) {
      for (var i = 0; i < items.length; i++) { var en = items[i].webkitGetAsEntry(); if (en) entries.push(en); }
      return Promise.all(entries.map(readEntry)).then(function (lists) { return [].concat.apply([], lists); });
    }
    return Promise.resolve(Array.prototype.slice.call(dt.files));
  }
  function readEntry(en) {
    if (en.isFile) return new Promise(function (res) { en.file(function (f) { res([f]); }, function () { res([]); }); });
    if (!en.isDirectory) return Promise.resolve([]);
    return new Promise(function (res) {
      var reader = en.createReader(), acc = [];
      (function more() {
        reader.readEntries(function (ents) {
          if (!ents.length) {
            Promise.all(acc.filter(function (x) { return x.isFile; }).map(readEntry)).then(function (l) { res([].concat.apply([], l)); });
            return;
          }
          acc = acc.concat(Array.prototype.slice.call(ents)); more();
        }, function () { res([]); });
      })();
    });
  }
  function takeImages(files) {
    files = files.filter(function (f) { return IMG_EXT.test(f.name); });
    if (!files.length) { banner("Không thấy file ảnh nào trong thứ vừa thả.", "warn"); return; }
    // CEP có đường dẫn thật -> dùng thẳng thư mục gốc
    if (files[0].path && /[\\\/]/.test(files[0].path)) {
      S.imgFolder = files[0].path.replace(/[\\\/][^\\\/]+$/, ""); save(); loadImgList(); return;
    }
    if (!cs) { banner("Kéo thả ảnh chỉ dùng được khi mở trong Illustrator.", "warn"); return; }
    var total = files.reduce(function (a, f) { return a + f.size; }, 0);
    if (total > 400 * 1024 * 1024) { banner("Thư mục quá nặng (" + Math.round(total / 1048576) + " MB). Hãy dùng nút Chọn… cho nhanh.", "warn"); return; }
    copyToTemp(files);
  }
  function copyToTemp(files) {
    var CH = 512 * 1024;
    $("imgStat").textContent = "Đang nạp ảnh 0/" + files.length + "…";
    call("AFN_tempImages", { tag: String(Date.now()) }).then(function (t) {
      if (!t.ok) throw new Error(t.error);
      var i = 0;
      function next() {
        if (i >= files.length) return Promise.resolve();
        var f = files[i];
        return readB64(f).then(function (b64) {
          var path = t.folder + "/" + f.name, p = Promise.resolve();
          for (var o = 0; o < b64.length; o += CH) {
            (function (off) {
              p = p.then(function () { return call("AFN_writeB64", { path: path, b64: b64.substr(off, CH), append: off > 0 }); })
                   .then(function (r) { if (!r.ok) throw new Error(r.error); });
            })(o);
          }
          return p;
        }).then(function () { i++; $("imgStat").textContent = "Đang nạp ảnh " + i + "/" + files.length + "…"; return next(); });
      }
      return next().then(function () { S.imgFolder = t.folder; save(); loadImgList(); banner("Đã nạp " + files.length + " ảnh.", "ok"); });
    }).catch(function (e) { banner("Nạp ảnh lỗi: " + esc(e.message || e), "err"); refresh(); });
  }
  function readB64(f) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); res(s.substring(s.indexOf(",") + 1)); };
      fr.onerror = function () { rej(new Error("Không đọc được " + f.name)); };
      fr.readAsDataURL(f);
    });
  }
  /** giá trị ô -> đường dẫn ảnh (hoặc null) */
  function resolveImage(v) {
    v = String(v || "").replace(/^\s+|\s+$/g, "");
    if (!v) return null;
    if (/^[a-z]:[\\\/]|^[\\\/]{2}|^\//i.test(v)) return v;
    if (!IMGS) return null;
    var name = v.replace(/^.*[\\\/]/, "").toLowerCase();
    var f = IMGS.idx[name] || IMGS.base[name] || IMGS.base[name.replace(/\.[^.]+$/, "")];
    return f ? IMGS.folder + "/" + f : null;
  }
  function missingImages() {
    var miss = [], sl = mapped(imageSlots());
    if (!sl.length || !D) return miss;
    dataRows().forEach(function (r) { sl.forEach(function (s) { var v = r.v[MAP[s.id]]; if (v && !resolveImage(v)) miss.push("Dòng " + r.n + ": " + v); }); });
    return miss;
  }
  function renderImg() {
    var p = $("imgFolder");
    var short = S.imgFolder && /QuickForm_AutoFill_/.test(S.imgFolder) ? "Ảnh vừa kéo thả" : S.imgFolder;
    p.textContent = short || "Chưa chọn"; p.className = "path " + (S.imgFolder ? "set" : "muted"); p.title = S.imgFolder || "";
    each($("b3").querySelectorAll(".seg button"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === S.imgMode); });
    var sl = mapped(imageSlots());
    if (!imageSlots().length) { $("imgStat").textContent = ""; return; }
    if (!sl.length) { $("imgStat").textContent = "Chọn cột chứa tên ảnh cho khung ảnh ở trên."; return; }
    if (!IMGS) { $("imgStat").textContent = "Kéo thả thư mục ảnh hoặc bấm Chọn… để plugin tìm ảnh theo tên."; return; }
    var miss = missingImages(), total = dataRows().length * sl.length;
    $("imgStat").innerHTML = (total - miss.length) + "/" + total + " ảnh tìm thấy" +
      (miss.length ? "<br><span style='color:var(--warning)'>Thiếu: " + esc(miss.slice(0, 4).join(" · ")) + (miss.length > 4 ? " …" : "") + "</span>" : " ✓");
  }

  // =====================================================
  // XEM TRƯỚC (ảnh nhỏ do Illustrator xuất ra)
  // =====================================================
  function rowSpec(rowVals) {
    var spec = { texts: [], images: [] };
    mapped(textSlots()).forEach(function (s) { spec.texts.push({ id: s.id, value: rowVals[MAP[s.id]] || "", fit: S.fit, marginPct: 5 }); });
    mapped(imageSlots()).forEach(function (s) { spec.images.push({ id: s.id, path: resolveImage(rowVals[MAP[s.id]]), mode: S.imgMode, hideFrame: true }); });
    return spec;
  }
  var thumbTimer = null, thumbSeq = 0;
  function renderPreview() {
    var rows = dataRows();
    var ok = D && rows.length && mapped(activeSlots()).length;
    $("bPrev").classList.toggle("hidden", !ok);
    if (!ok) return;
    if (pvIndex >= rows.length) pvIndex = rows.length - 1;
    if (pvIndex < 0) pvIndex = 0;
    $("pvRow").textContent = "Dòng " + rows[pvIndex].n + "/" + allRows().length;
    var on = S.preview !== false;
    $("pvToggle").textContent = on ? "Tắt" : "Bật";
    $("pvBody").classList.toggle("hidden", !on);
    $("pvOff").classList.toggle("hidden", on);
    if (!on) return;
    if (!cs) { $("thumbMsg").textContent = "Xem trước hiện khi mở trong Illustrator"; return; }
    clearTimeout(thumbTimer);
    $("thumbBox").classList.add("busy"); $("thumbMsg").textContent = "Đang tạo xem trước…";
    thumbTimer = setTimeout(makeThumb, 700);
  }
  function makeThumb() {
    if (running) return;
    var r = dataRows()[pvIndex]; if (!r) return;
    var seq = ++thumbSeq;
    var spec = rowSpec(r.v);
    spec.artboard = abIndex(); spec.maxPx = 440;
    call("AFN_thumb", spec).then(function (o) {
      if (seq !== thumbSeq) return;
      $("thumbBox").classList.remove("busy");
      if (!o.ok) { $("thumbMsg").textContent = errText(o.error); return; }
      if (o.path) showThumbFile(o.path); else $("thumbMsg").textContent = "Không tạo được xem trước";
      $("pvMsg").innerHTML = (o.warnings || []).map(function (w) { return "<div>" + esc(w) + "</div>"; }).join("");
    }).catch(function (e) { $("thumbBox").classList.remove("busy"); $("thumbMsg").textContent = e.message || String(e); });
  }
  /** Đọc file PNG tạm bằng CEP (nhẹ, native) rồi hiện; không được thì dùng file:// */
  function showThumbFile(path) {
    var uri = null;
    try {
      if (window.cep && window.cep.fs && window.cep.fs.readFile) {
        var enc = (window.cep.encoding && window.cep.encoding.Base64) || 1;
        var res = window.cep.fs.readFile(path, enc);
        if (res && res.err === 0 && res.data) uri = "data:image/png;base64," + res.data;
        try { window.cep.fs.deleteFile(path); } catch (e) {}
      }
    } catch (e) {}
    if (!uri) uri = "file:///" + String(path).replace(/\\/g, "/");
    $("thumbImg").src = uri;
    $("thumbMsg").textContent = "";
  }
  $("pvPrev").onclick = function () { pvIndex--; renderPreview(); };
  $("pvNext").onclick = function () { pvIndex++; renderPreview(); };
  $("thumbImg").onclick = function () { pvIndex++; renderPreview(); };
  $("pvToggle").onclick = function () { S.preview = S.preview === false; save(); thumbSeq++; clearTimeout(thumbTimer); renderPreview(); };

  // =====================================================
  // XUẤT
  // =====================================================
  function abIndex() {
    var v = parseInt($("abSel").value, 10);
    if (!isNaN(v) && v >= 0) return v;
    var d = docInfo();
    if (!d) return -1;
    var s = activeSlots()[0];
    return s && s.artboard >= 0 ? s.artboard : d.activeArtboard;
  }
  function fileName(r) {
    var base = NAMECOL >= 0 ? (r.v[NAMECOL] || "") : "";
    base = base.replace(/\r/g, " ");
    if (!base) base = "dong_" + r.n;
    return (S.namePrefix || "") + base + (S.nameSuffix || "");
  }
  function renderExport() {
    var hs = headers();
    var h = "<option value='-1'>Số thứ tự dòng</option>";
    hs.forEach(function (t, i) { h += "<option value='" + i + "'" + (i === NAMECOL ? " selected" : "") + ">" + esc(t) + "</option>"; });
    $("nameCol").innerHTML = h; if (NAMECOL < 0) $("nameCol").value = "-1";
    $("namePrefix").value = S.namePrefix; $("nameSuffix").value = S.nameSuffix;
    var rows = dataRows();
    $("nameSample").textContent = rows.length ? "Ví dụ: " + fileName(rows[0]) + "." + S.format.toLowerCase() : "";
    var lay = S.output === "layout";
    $("fileOpts").classList.toggle("hidden", lay);
    $("layoutNote").classList.toggle("hidden", !lay);
    if (document.activeElement !== $("countN")) $("countN").value = S.countN;
    $("countN").classList.toggle("off", S.countMode !== "n");
    $("countN").disabled = S.countMode !== "n";
    $("countUnit").textContent = S.countMode === "n" ? "dòng đầu" : "(" + allRows().length + " dòng)";
    var p = $("outFolder"); p.textContent = S.outFolder || "Chưa chọn"; p.className = "path " + (S.outFolder ? "set" : "muted"); p.title = S.outFolder || "";
    each(document.querySelectorAll(".seg[data-name='format'] button, .seg[data-name='scale'] button, .seg[data-name='output'] button, .seg[data-name='countMode'] button"), function (b) {
      var key = b.parentNode.getAttribute("data-name");
      b.classList.toggle("on", b.getAttribute("data-v") === String(S[key]));
    });
    $("quality").value = S.quality; $("qualityVal").textContent = S.quality + "%";
    $("transparent").checked = !!S.transparent;
    $("qualityRow").classList.toggle("hidden", lay || S.format !== "JPG");
    $("transRow").classList.toggle("hidden", lay || S.format !== "PNG");
    $("scaleRow").classList.toggle("hidden", lay || S.format === "PDF");
    $("dupRow").classList.toggle("hidden", lay);
    $("dupMode").value = S.dupMode; $("fitMode").value = S.fit;
    var d = docInfo(), cur = $("abSel").value, ab = "";
    if (d) d.artboards.forEach(function (a) { ab += "<option value='" + a.index + "'>" + (a.index + 1) + ". " + esc(a.name) + "</option>"; });
    $("abSel").innerHTML = ab || "<option value='-1'>(chưa lấy khung)</option>";
    if (d) { var s = activeSlots()[0]; $("abSel").value = cur !== "" && cur !== "-1" && d.artboards[cur] ? cur : String(s && s.artboard >= 0 ? s.artboard : d.activeArtboard); }
    var a = d && d.artboards[abIndex()], sc = Math.min(7.76, parseFloat(S.scale) || 1);
    $("pxInfo").textContent = a ? Math.round(a.w * sc) + " × " + Math.round(a.h * sc) + " px" : "";
    renderChecklist();
  }
  function checks() {
    var c = [], rows = dataRows();
    c.push(D && rows.length ? { ok: true, t: rows.length + " dòng dữ liệu" } : { ok: false, t: "Chưa có dữ liệu" });
    var nt = mapped(textSlots()).length, ni = mapped(imageSlots()).length;
    c.push(nt || ni ? { ok: true, t: "Đã gán " + nt + " khung chữ" + (isImg() ? ", " + ni + " khung ảnh" : "") } : { ok: false, t: "Chưa gán khung chữ nào" });
    if (isImg()) {
      if (!imageSlots().length) c.push({ warn: true, t: "Chưa lấy khung ảnh, sẽ chỉ điền chữ" });
      else if (ni && !IMGS) c.push({ ok: false, t: "Chưa chọn thư mục ảnh" });
      else if (ni) { var m = missingImages().length; c.push(m ? { warn: true, t: m + " ảnh không tìm thấy, dòng đó giữ ảnh cũ" } : { ok: true, t: "Đủ ảnh cho mọi dòng" }); }
    }
    if (S.output === "layout") {
      c.push({ ok: true, t: "Tạo " + rows.length + " artboard mới cạnh artboard mẫu" });
      return c;
    }
    c.push(S.outFolder ? { ok: true, t: "Lưu vào thư mục đã chọn" } : { ok: false, t: "Chưa chọn thư mục lưu" });
    if (rows.length) {
      var seen = {}, dup = 0;
      rows.forEach(function (r) { var k = fileName(r).toLowerCase(); if (seen[k]) dup++; seen[k] = 1; });
      if (dup) c.push({ warn: true, t: dup + " tên file trùng → " + ({ suffix: "tự thêm (2), (3)…", overwrite: "sẽ ghi đè", skip: "sẽ bỏ qua" })[S.dupMode] });
    }
    if (S.format === "PDF") c.push({ warn: true, t: "PDF: plugin sẽ hỏi lưu file .ai trước" });
    return c;
  }
  function renderChecklist() {
    var c = checks();
    $("checklist").innerHTML = c.map(function (x) { return "<div class='" + (x.ok ? "ok" : x.warn ? "" : "bad") + "'>" + esc(x.t) + "</div>"; }).join("");
    var blocked = c.some(function (x) { return !x.ok && !x.warn; });
    $("runBtn").disabled = blocked || running;
    var n = dataRows().length;
    $("runBtn").textContent = running ? (S.output === "layout" ? "Đang tạo trang…" : "Đang xuất…")
      : (S.output === "layout" ? "Tạo " + n + " trang mới" : "Xuất " + n + " file " + S.format);
  }

  /** Vẽ lại toàn bộ */
  function refresh() {
    renderData();
    renderSlots($("textSlots"), textSlots());
    renderSlots($("imageSlots"), SI ? SI.slots : []);
    renderImg();
    $("b1").classList.toggle("done", !!(D && dataRows().length));
    $("b2").classList.toggle("done", mapped(textSlots()).length > 0);
    $("b3").classList.toggle("done", mapped(imageSlots()).length > 0 && !!IMGS);
    renderExport();
    renderPreview();
  }

  $("nameCol").onchange = function () { NAMECOL = parseInt(this.value, 10); NAMECOL_SET = true; renderExport(); };
  $("namePrefix").oninput = function () { S.namePrefix = this.value; save(); var r = dataRows(); $("nameSample").textContent = r.length ? "Ví dụ: " + fileName(r[0]) + "." + S.format.toLowerCase() : ""; renderChecklist(); };
  $("nameSuffix").oninput = function () { S.nameSuffix = this.value; save(); $("namePrefix").oninput.call($("namePrefix")); };
  $("quality").oninput = function () { S.quality = parseInt(this.value, 10); $("qualityVal").textContent = S.quality + "%"; save(); };
  $("transparent").onchange = function () { S.transparent = this.checked; save(); };
  $("dupMode").onchange = function () { S.dupMode = this.value; save(); renderChecklist(); };
  $("fitMode").onchange = function () { S.fit = this.value; save(); renderPreview(); };
  $("abSel").onchange = function () { renderExport(); renderPreview(); };
  each(document.querySelectorAll(".seg"), function (seg) {
    seg.addEventListener("click", function (e) {
      var b = e.target; while (b && b.tagName !== "BUTTON") b = b.parentNode;
      if (!b) return;
      S[seg.getAttribute("data-name")] = b.getAttribute("data-v"); save();
      var nm = seg.getAttribute("data-name");
      if (nm === "imgMode") { renderImg(); renderPreview(); }
      else if (nm === "countMode") { renderExport(); renderPreview(); if (S.countMode === "n") { $("countN").focus(); $("countN").select(); } }
      else renderExport();
    });
  });
  $("countN").oninput = function () { var v = parseInt(this.value, 10); if (v > 0) { S.countN = v; save(); pvIndex = 0; renderChecklist(); } };
  $("countN").onblur = function () { renderExport(); };
  // ----- Banner ủng hộ: nhúng trang quickform-notice ngay trong panel -----
  var NOTICE_PAGE = "https://nguyentandaizzz-alt.github.io/quickform-notice/";
  var NOTICE_KEY = "afn3.noticeSeen";
  var noticeId = "";
  // Khổ thiết kế ngang của banner (trang tự chuyển sang dọc khi hẹp hơn 660px)
  var NOTICE_W = 760, NOTICE_H = 658;
  function fitNotice() {
    var fr = $("notice").querySelector(".notice-frame");
    if (!fr) return;
    var W = window.innerWidth - 16, H = window.innerHeight - 16;
    var k = Math.min(W / NOTICE_W, H / NOTICE_H, 1);
    var w = Math.round(NOTICE_W * k), h = Math.round(NOTICE_H * k);
    fr.style.width = w + "px"; fr.style.height = h + "px";
    fr.style.left = Math.round((window.innerWidth - w) / 2) + "px";
    fr.style.top = Math.round((window.innerHeight - h) / 2) + "px";
    var f = fr.firstChild;
    f.style.transform = f.style.webkitTransform = "scale(" + k + ")";
  }
  function openNotice() {
    var box = $("notice"), old = box.querySelector(".notice-frame");
    box.appendChild($("noticeClose"));
    if (old) old.parentNode.removeChild(old);
    var fr = document.createElement("div"); fr.className = "notice-frame";
    var f = document.createElement("iframe");
    f.width = NOTICE_W; f.height = NOTICE_H;
    f.style.width = NOTICE_W + "px"; f.style.height = NOTICE_H + "px";
    f.src = NOTICE_PAGE + "?v=" + Date.now();
    f.onload = function () { var l = box.querySelector(".notice-load"); if (l) l.style.display = "none"; };
    fr.appendChild(f);
    fr.appendChild($("noticeClose"));
    box.appendChild(fr);
    box.className = "notice";
    fitNotice();
  }
  window.addEventListener("resize", fitNotice);
  function closeNotice() {
    $("notice").className = "notice hidden";
    if (noticeId) { try { localStorage.setItem(NOTICE_KEY, noticeId); } catch (e) {} }
  }
  $("donateBtn").onclick = openNotice;
  $("noticeClose").onclick = closeNotice;
  $("notice").onclick = function (e) { if (e.target === this) closeNotice(); };   // bấm ra ngoài banner để đóng
  window.addEventListener("message", function (e) { if (e.data === "qf-notice:close") closeNotice(); });
  /** Banner mới (notice-id đổi) thì tự hiện 1 lần */
  function checkNotice(firstRun) {
    var x = new XMLHttpRequest();
    x.open("GET", NOTICE_PAGE + "?v=" + Date.now(), true);
    x.onload = function () {
      var m = /<meta\s+name=["']notice-id["']\s+content=["']([^"']+)["']/i.exec(x.responseText || "");
      if (!m) return;
      noticeId = m[1];
      var seen = ""; try { seen = localStorage.getItem(NOTICE_KEY) || ""; } catch (e) {}
      if (seen === noticeId) return;
      if (firstRun) { try { localStorage.setItem(NOTICE_KEY, noticeId); } catch (e) {} return; }  // lần đầu đã có hướng dẫn, không làm phiền thêm
      setTimeout(function () { if ($("guide").className.indexOf("hidden") >= 0 && !running) openNotice(); }, 4500);
    };
    x.send();
  }
  $("advToggle").onclick = function () { var open = $("advBox").classList.toggle("hidden") === false; this.classList.toggle("open", open); };
  $("outPick").onclick = function () {
    call("AFN_pickFolder", { title: "Chọn thư mục lưu file xuất" }).then(function (r) {
      if (r.ok && r.path) { S.outFolder = r.path; save(); renderExport(); }
    }).catch(function (e) { banner(esc(e.message), "err"); });
  };

  // ----- Chạy xuất -----
  function log(msg, cls) {
    var l = $("log"); l.classList.remove("hidden");
    var d = document.createElement("div"); d.className = cls || ""; d.textContent = msg;
    l.appendChild(d); l.scrollTop = l.scrollHeight;
  }
  function setProg(p, text) {
    $("progress").classList.toggle("show", p != null);
    $("progress").firstChild.style.width = Math.round((p || 0) * 100) + "%";
    $("progText").textContent = text || "";
  }
  function beginJob(job) {
    return call("AFN_begin", job).then(function (r) {
      if (r.ok) return r;
      if (r.error === "PDF_NEED_SAVE") {
        return confirmBox("Lưu file trước khi xuất PDF",
          "Xuất PDF cần lưu file .ai hiện tại (giống bấm Ctrl+S). Xuất xong, plugin mở lại đúng file .ai này.\n\nLưu và tiếp tục?", "Lưu & tiếp tục")
          .then(function (yes) {
            if (!yes) throw new Error("Đã huỷ xuất PDF.");
            return call("AFN_saveDoc").then(function (s) {
              if (!s.ok) throw new Error("Không lưu được file: " + s.error);
              return call("AFN_begin", job).then(function (r2) { if (!r2.ok) throw new Error(errText(r2.error)); return r2; });
            });
          });
      }
      throw new Error(errText(r.error) + (r.current ? " (đang mở: " + r.current + ")" : ""));
    });
  }
  $("runBtn").onclick = function () {
    var rows = dataRows();
    if (!rows.length || running) return;
    running = true; stopFlag = false; clearTimeout(thumbTimer);
    $("log").innerHTML = ""; $("log").classList.add("hidden");
    $("stopBtn").classList.remove("hidden"); $("openOut").classList.add("hidden");
    renderChecklist();
    var d = docInfo();
    var job = {
      folder: S.outFolder, format: S.format, scale: Math.min(7.76, parseFloat(S.scale) || 1),
      quality: S.quality, transparent: !!S.transparent, artboard: abIndex(),
      overwrite: S.dupMode, docName: d ? d.doc : ""
    };
    var lay = S.output === "layout";
    var okN = 0, errN = 0, warnN = 0, skipN = 0, t0 = Date.now(), noSpace = false;
    setProg(0, "Chuẩn bị…");
    var start = lay
      ? call("AFN_layoutBegin", { artboard: abIndex(), docName: job.docName }).then(function (r) { if (!r.ok) throw new Error(errText(r.error)); })
      : beginJob(job);
    start.then(function () {
      var i = 0;
      function next() {
        if (stopFlag || noSpace || i >= rows.length) return Promise.resolve();
        var r = rows[i], spec = rowSpec(r.v);
        spec.name = fileName(r);
        if (lay) spec.images.forEach(function (im) { if (im.path && /QuickForm_AutoFill_/.test(im.path)) im.embed = true; });
        return call(lay ? "AFN_layoutRow" : "AFN_exportRow", spec).then(function (o) {
          if (!o.ok && (o.error === "NO_SPACE" || o.error === "MAX_ARTBOARDS")) {
            noSpace = true;
            log(o.error === "NO_SPACE"
              ? "Hết chỗ trên vùng làm việc Illustrator. Đã dừng ở dòng " + r.n + ". Hãy xoá bớt/thu nhỏ artboard hoặc mở file mới rồi chạy tiếp từ dòng " + r.n + "."
              : "Illustrator chỉ cho tối đa 1000 artboard. Đã dừng ở dòng " + r.n + ".", "e");
            return;
          }
          if (!o.ok) { errN++; log("Dòng " + r.n + ": " + errText(o.error), "e"); }
          else if (o.skipped) { skipN++; log("Dòng " + r.n + ": bỏ qua (trùng tên)", "w"); }
          else okN++;
          (o.warnings || []).forEach(function (w) { warnN++; log("Dòng " + r.n + ": " + w, "w"); });
          i++;
          var el = (Date.now() - t0) / 1000, eta = Math.round(el / i * (rows.length - i));
          setProg(i / rows.length, i + "/" + rows.length + (lay ? " trang" : " file") + " · còn khoảng " + eta + " giây");
          return next();
        });
      }
      return next();
    }).catch(function (e) { errN++; log(e.message || String(e), "e"); banner(esc(e.message || e), "err"); })
      .then(function () { return call(lay ? "AFN_layoutEnd" : "AFN_end").catch(function () {}); })
      .then(function () {
        running = false;
        $("stopBtn").classList.add("hidden");
        var sec = Math.round((Date.now() - t0) / 1000);
        var msg = (noSpace ? "Hết chỗ, đã tạm dừng. " : stopFlag ? "Đã dừng. " : "Xong! ") + okN + (lay ? " trang mới" : " file") + " trong " + sec + " giây" +
          (skipN ? " · bỏ qua " + skipN : "") + (errN ? " · " + errN + " lỗi" : "") + (warnN ? " · " + warnN + " cảnh báo" : "");
        setProg(1, msg); log(msg, errN || noSpace ? "e" : "s"); banner(esc(msg), errN || noSpace ? "warn" : "ok");
        if (noSpace) confirmBox("Hết chỗ trên vùng làm việc", "Đã tạo " + okN + " trang. Vùng làm việc của Illustrator không còn chỗ cho trang tiếp theo.\n\nHãy lưu file này, mở file mới (hoặc xoá bớt artboard) rồi đặt \"Từ dòng\" trong Tuỳ chọn thêm để chạy tiếp.", "Đã hiểu");
        if (okN) { if (!lay) $("openOut").classList.remove("hidden"); $("b4").classList.add("done"); }
        renderChecklist();
      });
  };
  $("stopBtn").onclick = function () { stopFlag = true; this.classList.add("hidden"); setProg(null, "Đang dừng sau file hiện tại…"); };
  $("openOut").onclick = function () { call("AFN_openFolder", { folder: S.outFolder }); };

  // ---------- Nút Cập nhật ----------
  $("reloadBtn").onclick = function () {
    this.className = "reload-btn spin";
    var base = location.href.split("?")[0].split("#")[0];
    setTimeout(function () { location.replace(base + "?v=" + Date.now()); }, 150);
  };

  // ---------- Khởi động ----------
  $("appVer").textContent = "v" + APP_VERSION;
  $("hasHeader").checked = S.hasHeader;
  if (cs) {
    $("conn").className = "conn ok"; $("conn").title = "Đã kết nối Illustrator";
    loadJsx().catch(function (e) { banner(esc(e.message), "err"); });
    if (S.imgFolder) loadImgList();
  } else {
    $("conn").title = "Chế độ xem trên trình duyệt";
    banner("Đang xem trên trình duyệt. Mở panel trong Illustrator (Window → Extensions) để điền và xuất file.", "");
  }
  setMode(S.mode);
  // lần đầu mở: tự hiện hướng dẫn
  var firstRun = !S.guided;
  if (firstRun) { S.guided = true; save(); setTimeout(function () { AFNGuide.open(S.mode); }, 4200); }
  checkNotice(firstRun);
})();
