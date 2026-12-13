/*
 * Auto Fill Name v3 - đọc dữ liệu (CSV / TXT / TSV / Excel / dán từ Sheets)
 * Sửa tận gốc các lỗi của v1/v2:
 *  - Không bắt buộc "CSV UTF-8": tự nhận UTF-8, UTF-16 (Excel "Unicode Text"), ANSI tiếng Việt (windows-1258)
 *  - Ô có dấu phẩy / ngoặc kép / xuống dòng được đọc đúng (chuẩn RFC 4180)
 *  - Tự đoán dấu phân cách (, ; tab |) theo cấu trúc, không tách bừa
 *  - Chuẩn hoá Unicode NFC -> hết lỗi "mất dấu khi xuất" do chữ tổ hợp (dấu tách rời)
 * Viết theo ES5 để chạy được trên CEP 7 (Illustrator CC 2017).
 */
(function (global) {
  var XLSX_URL = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";

  // ---------- Làm sạch 1 ô ----------
  function clean(v) {
    if (v === null || v === undefined) return "";
    var s = String(v);
    if (s.normalize) s = s.normalize("NFC");                 // dấu tổ hợp -> dựng sẵn
    s = s.replace(/[​-‍⁠﻿]/g, "")         // ký tự vô hình
         .replace(/ /g, " ")                            // non-breaking space
         .replace(/\r\n|\n|\r/g, "\r")                       // xuống dòng kiểu Illustrator
         .replace(/^[ \t]+|[ \t]+$/g, "");
    return s;
  }

  // ---------- Giải mã bytes ----------
  function decode(buf) {
    var b = new Uint8Array(buf);
    function dec(enc, fatal) { return new TextDecoder(enc, fatal ? { fatal: true } : undefined).decode(b); }
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return { text: dec("utf-16le"), enc: "UTF-16" };
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return { text: dec("utf-16be"), enc: "UTF-16" };
    // UTF-16 không BOM: nhiều byte 0 xen kẽ
    var zeros = 0, n = Math.min(b.length, 400);
    for (var i = 1; i < n; i += 2) if (b[i] === 0) zeros++;
    if (n > 20 && zeros > n / 5) return { text: dec("utf-16le"), enc: "UTF-16" };
    try { return { text: dec("utf-8", true), enc: "UTF-8" }; }
    catch (e) {
      try { return { text: dec("windows-1258"), enc: "ANSI tiếng Việt (1258)" }; }
      catch (e2) { return { text: dec("windows-1252"), enc: "ANSI" }; }
    }
  }

  // ---------- CSV chuẩn RFC 4180 ----------
  function parseDelimited(text, delim) {
    var rows = [], row = [], cell = "", q = false, i = 0, c, L = text.length;
    if (text.charCodeAt(0) === 0xFEFF) i = 1;
    for (; i < L; i++) {
      c = text.charAt(i);
      if (q) {
        if (c === '"') {
          if (text.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false;
        } else cell += c;
      } else if (c === '"' && cell.replace(/\s/g, "") === "") { q = true; cell = ""; }
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\r" || c === "\n") {
        if (c === "\r" && text.charAt(i + 1) === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  /** Chọn dấu phân cách cho ra số cột ổn định nhất */
  function guessDelim(text) {
    var sample = text.substring(0, 20000), best = ",", bestScore = -1;
    var cands = ["\t", ";", ",", "|"];
    for (var k = 0; k < cands.length; k++) {
      var rows = parseDelimited(sample, cands[k]).slice(0, 30).filter(function (r) { return r.join("").replace(/\s/g, "") !== ""; });
      if (!rows.length) continue;
      var counts = {}, mode = 0, modeN = 0;
      for (var r = 0; r < rows.length; r++) {
        var n = rows[r].length; counts[n] = (counts[n] || 0) + 1;
        if (counts[n] > modeN) { modeN = counts[n]; mode = n; }
      }
      if (mode < 2) continue;
      var score = (modeN / rows.length) * 100 + Math.min(mode, 30);
      if (score > bestScore) { bestScore = score; best = cands[k]; }
    }
    return best;
  }

  function tidy(rows) {
    // bỏ dòng trống, làm sạch ô, cân số cột
    var out = [], maxC = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i].map(clean);
      if (r.join("") === "") continue;
      out.push(r);
      if (r.length > maxC) maxC = r.length;
    }
    // bỏ cột trống ở cuối (Excel hay để thừa ;;;;)
    while (maxC > 1) {
      var empty = true;
      for (var j = 0; j < out.length; j++) if (out[j][maxC - 1]) { empty = false; break; }
      if (!empty) break;
      maxC--;
    }
    for (var m = 0; m < out.length; m++) {
      out[m].length = Math.min(out[m].length, maxC);
      while (out[m].length < maxC) out[m].push("");
    }
    return out;
  }

  function parseText(text) {
    var d = guessDelim(text);
    return { rows: tidy(parseDelimited(text, d)), delim: d };
  }

  // ---------- Excel ----------
  var xlsxLoading = null;
  function loadXLSX() {
    if (global.XLSX) return Promise.resolve(global.XLSX);
    if (xlsxLoading) return xlsxLoading;
    xlsxLoading = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = XLSX_URL;
      s.onload = function () { global.XLSX ? res(global.XLSX) : rej(new Error("Không tải được bộ đọc Excel")); };
      s.onerror = function () { xlsxLoading = null; rej(new Error("Không tải được bộ đọc Excel (kiểm tra mạng)")); };
      document.head.appendChild(s);
    });
    return xlsxLoading;
  }
  function parseXLSX(buf) {
    return loadXLSX().then(function (X) {
      var wb = X.read(new Uint8Array(buf), { type: "array" });
      var name = wb.SheetNames[0];
      var rows = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: "" });
      return { rows: tidy(rows), sheet: name };
    });
  }

  function readBuffer(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { rej(new Error("Không đọc được file")); };
      fr.readAsArrayBuffer(file);
    });
  }

  /** Đọc File (input/kéo thả) -> { rows, info } */
  function readFile(file) {
    var isX = /\.xlsx?$/i.test(file.name);
    return readBuffer(file).then(function (buf) {
      if (isX) return parseXLSX(buf).then(function (r) { return { rows: r.rows, info: "Excel · sheet \"" + r.sheet + "\"" }; });
      var d = decode(buf);
      var p = parseText(d.text);
      var dn = { "\t": "Tab", ";": "dấu ;", ",": "dấu ,", "|": "dấu |" }[p.delim];
      return { rows: p.rows, info: d.enc + " · phân cách " + dn };
    });
  }

  /** Dán từ Google Sheets / Excel (luôn là tab) */
  function readPaste(text) {
    var hasTab = text.indexOf("\t") >= 0;
    var p = hasTab ? { rows: tidy(parseDelimited(text, "\t")), delim: "\t" } : parseText(text);
    return { rows: p.rows, info: "Dữ liệu dán" };
  }

  /** Tạo file Excel .xlsx từ mảng dòng -> base64 */
  function makeXLSX(rows, sheetName) {
    return loadXLSX().then(function (X) {
      var ws = X.utils.aoa_to_sheet(rows);
      ws["!cols"] = rows[0].map(function (h, i) {
        var w = 6;
        rows.forEach(function (r) { w = Math.max(w, String(r[i] || "").length + 2); });
        return { wch: Math.min(w, 40) };
      });
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, sheetName || "Du lieu");
      return X.write(wb, { bookType: "xlsx", type: "base64" });
    });
  }

  global.AFNData = { readFile: readFile, readPaste: readPaste, clean: clean, makeXLSX: makeXLSX };
})(window);
