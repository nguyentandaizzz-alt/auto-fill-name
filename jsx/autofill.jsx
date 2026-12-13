/*
 * QuickForm Auto Fill v3 - lõi chạy trong Illustrator (ExtendScript, ES3).
 * Web (GitHub Pages) tải file này rồi nạp vào Illustrator qua evalScript.
 * Mọi hàm AFN_* nhận object (đã escape \uXXXX) và trả về chuỗi JSON.
 *
 * Nguyên tắc an toàn:
 *  - Trước khi điền, NHÂN BẢN khung gốc rồi ẩn bản sao (note "afn-bak:<id>").
 *    Khôi phục = xoá khung đã điền, hiện lại bản sao -> giữ nguyên 100% định dạng chữ.
 *  - Lỡ Illustrator bị tắt giữa chừng: AFN_restore() tìm các bản sao "afn-bak" và trả lại.
 *  - Không bao giờ lưu đè file .ai gốc.
 */
var AFN = AFN || {};
AFN.VERSION = "3.0.0";

// ---------------- JSON tối giản (ExtendScript cũ không có JSON) ----------------
function AFN_json(v) {
    var t = typeof v;
    if (v === null || v === undefined) return "null";
    if (t === "number") return isFinite(v) ? String(v) : "null";
    if (t === "boolean") return v ? "true" : "false";
    if (t === "string") {
        var s = "\"";
        for (var i = 0; i < v.length; i++) {
            var c = v.charAt(i), code = v.charCodeAt(i);
            if (c === "\"" || c === "\\") s += "\\" + c;
            else if (code < 32 || code > 126) {
                var h = code.toString(16);
                while (h.length < 4) h = "0" + h;
                s += "\\u" + h;
            } else s += c;
        }
        return s + "\"";
    }
    if (v instanceof Array) {
        var a = [];
        for (var j = 0; j < v.length; j++) a.push(AFN_json(v[j]));
        return "[" + a.join(",") + "]";
    }
    var o = [];
    for (var k in v) if (v.hasOwnProperty(k) && typeof v[k] !== "function") o.push(AFN_json(k) + ":" + AFN_json(v[k]));
    return "{" + o.join(",") + "}";
}
function AFN_ok(data) { data = data || {}; data.ok = true; return AFN_json(data); }
function AFN_err(msg, extra) { var d = extra || {}; d.ok = false; d.error = String(msg); return AFN_json(d); }
function AFN_errMsg(e) { return (e && e.message ? e.message : String(e)) + (e && e.line ? " (line " + e.line + ")" : ""); }

// ---------------- Tiện ích ----------------
function AFN_doc() { return app.documents.length ? app.activeDocument : null; }
function AFN_uid() { return (new Date().getTime()).toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

function AFN_bounds(it) {
    try { return it.visibleBounds; } catch (e) { try { return it.geometricBounds; } catch (e2) { return [0, 0, 0, 0]; } }
}
function AFN_round(a) { var r = []; for (var i = 0; i < a.length; i++) r.push(Math.round(a[i] * 10) / 10); return r; }

/** artboard chứa tâm của item (hoặc -1) */
function AFN_artboardOf(doc, it) {
    var b = AFN_bounds(it), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    for (var i = 0; i < doc.artboards.length; i++) {
        var r = doc.artboards[i].artboardRect;
        if (cx >= r[0] && cx <= r[2] && cy <= r[1] && cy >= r[3]) return i;
    }
    return -1;
}

/** Item đang bị khoá/ẩn do chính nó hoặc layer cha */
function AFN_layerChain(it) {
    var chain = [], p = it.layer;
    while (p && p.typename === "Layer") { chain.push(p); p = p.parent; }
    return chain;
}
function AFN_unlockFor(it) {
    var undo = [];
    try {
        var ch = AFN_layerChain(it);
        for (var i = 0; i < ch.length; i++) {
            if (ch[i].locked) { ch[i].locked = false; undo.push({ o: ch[i], k: "locked", v: true }); }
            if (!ch[i].visible) { ch[i].visible = true; undo.push({ o: ch[i], k: "visible", v: false }); }
        }
        var p = it;
        while (p && p.typename !== "Layer") {
            try { if (p.locked) { p.locked = false; undo.push({ o: p, k: "locked", v: true }); } } catch (e) {}
            p = p.parent;
        }
    } catch (e) {}
    return undo;
}
function AFN_relock(undo) {
    for (var i = undo.length - 1; i >= 0; i--) { try { undo[i].o[undo[i].k] = undo[i].v; } catch (e) {} }
}

/** Tìm item theo note */
function AFN_findByNote(doc, note) {
    var items = doc.pageItems;
    for (var i = 0; i < items.length; i++) { try { if (items[i].note === note) return items[i]; } catch (e) {} }
    return null;
}
function AFN_item(doc, id) {
    AFN.cache = AFN.cache || {};
    var it = AFN.cache[id];
    try { if (it && it.note === "afn:" + id) return it; } catch (e) {}
    it = AFN_findByNote(doc, "afn:" + id);
    AFN.cache[id] = it;
    return it;
}

function AFN_isImageSlot(it) {
    var t = it.typename;
    if (t === "PlacedItem" || t === "RasterItem") return true;
    if (t === "PathItem") { try { return it.closed && it.pathPoints.length >= 3; } catch (e) { return false; } }
    if (t === "CompoundPathItem") return true;
    return false;
}

// ---------------- Quét vùng chọn ----------------
function AFN_collect(items, out) {
    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var t = it.typename;
        if (t === "TextFrame") out.push({ it: it, kind: "text" });
        else if (t === "GroupItem") {
            // nhóm thường: đi vào trong; nhóm có clipping: coi cả nhóm là 1 khung ảnh
            if (it.clipped) out.push({ it: it, kind: "image" });
            else AFN_collect(it.pageItems, out);
        } else if (AFN_isImageSlot(it)) out.push({ it: it, kind: "image" });
    }
}

/**
 * Quét các khung đang chọn, gắn id ổn định (note) và trả về danh sách đã sắp xếp theo vị trí
 * o.kind = "text" | "image" | (bỏ trống = cả hai)
 */
function AFN_scan(o) {
    try {
        var doc = AFN_doc();
        if (!doc) return AFN_err("NO_DOC");
        var want = o && o.kind ? o.kind : "";
        var sel = doc.selection;
        var found = [], all = [];
        if (sel && sel.length) AFN_collect(sel, all);
        for (var f0 = 0; f0 < all.length; f0++) if (!want || all[f0].kind === want) found.push(all[f0]);
        var slots = [];
        for (var i = 0; i < found.length; i++) {
            var it = found[i].it, id;
            var note = "";
            try { note = it.note || ""; } catch (e) {}
            if (note.indexOf("afn:") === 0) id = note.substring(4);
            else { id = AFN_uid(); try { it.note = "afn:" + id; } catch (e) {} }
            var b = AFN_bounds(it);
            var s = { id: id, kind: found[i].kind, bounds: AFN_round(b), artboard: AFN_artboardOf(doc, it) };
            if (found[i].kind === "text") {
                var tr = it.textRange, ca = tr.characterAttributes;
                s.text = String(it.contents).substring(0, 120);
                s.textType = String(it.kind).replace("TextType.", "");
                try { s.font = ca.textFont.name; } catch (e) { s.font = ""; }
                try { s.size = Math.round(ca.size * 10) / 10; } catch (e) {}
                try { s.align = String(tr.paragraphAttributes.justification).replace("Justification.", ""); } catch (e) {}
            } else {
                s.shape = it.typename;
            }
            try { s.layer = it.layer.name; } catch (e) { s.layer = ""; }
            try { s.locked = it.locked || it.layer.locked; s.hidden = it.hidden || !it.layer.visible; } catch (e) {}
            slots.push(s);
        }
        // sắp xếp: trên xuống dưới, trái sang phải (sửa lỗi thứ tự chọn của Illustrator)
        slots.sort(function (a, b) {
            var dy = b.bounds[1] - a.bounds[1];
            if (Math.abs(dy) > 4) return dy;
            return a.bounds[0] - b.bounds[0];
        });
        var abs = [];
        for (var k = 0; k < doc.artboards.length; k++) {
            var ar = doc.artboards[k].artboardRect;
            abs.push({ index: k, name: doc.artboards[k].name, w: Math.round(ar[2] - ar[0]), h: Math.round(ar[1] - ar[3]) });
        }
        var path = "";
        try { path = doc.fullName.fsName; } catch (e) {}
        return AFN_ok({
            doc: doc.name, path: path, saved: doc.saved, hasPath: path !== "",
            artboards: abs, activeArtboard: doc.artboards.getActiveArtboardIndex(),
            slots: slots, version: AFN.VERSION, app: app.version,
            selected: all.length, otherKind: all.length - found.length,
            pendingRestore: AFN_countBackups(doc)
        });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

function AFN_countBackups(doc) {
    var n = 0, items = doc.pageItems;
    for (var i = 0; i < items.length; i++) { try { if (String(items[i].note).indexOf("afn-bak:") === 0) n++; } catch (e) {} }
    return n;
}

// ---------------- Co chữ cho vừa khung ----------------
function AFN_textWidth(tf) { var b = tf.geometricBounds; return b[2] - b[0]; }

/** Area text: còn chữ bị giấu (tràn khung)? */
function AFN_areaOverflow(tf) {
    try {
        var shown = 0, lines = tf.lines;
        for (var i = 0; i < lines.length; i++) shown += lines[i].characters.length;
        var total = tf.characters.length;
        // ký tự xuống dòng không nằm trong line
        var breaks = String(tf.contents).split(/\r|\n|\u0003/).length - 1;
        return shown + breaks < total;
    } catch (e) { return false; }
}

function AFN_scaleSizes(tf, k) {
    var chars = tf.textRanges;
    try {
        for (var i = 0; i < chars.length; i++) {
            var ca = chars[i].characterAttributes;
            ca.size = Math.max(1, ca.size * k);
            try { if (!ca.autoLeading) ca.leading = ca.leading * k; } catch (e) {}
        }
    } catch (e) {
        tf.textRange.characterAttributes.size = tf.textRange.characterAttributes.size * k;
    }
}

/** maxW: bề rộng tối đa (pt). Trả về tỉ lệ đã co (1 = không co) */
function AFN_fitText(tf, maxW, minRatio) {
    var ratio = 1;
    minRatio = minRatio || 0.3;
    if (tf.kind === TextType.AREATEXT) {
        var guard = 0;
        while (AFN_areaOverflow(tf) && ratio > minRatio && guard++ < 40) {
            AFN_scaleSizes(tf, 0.94); ratio *= 0.94;
        }
        return ratio;
    }
    // point text / path text: co theo bề rộng
    for (var n = 0; n < 4; n++) {
        var w = AFN_textWidth(tf);
        if (w <= maxW + 0.5 || w <= 0) break;
        var k = Math.max(minRatio / ratio, (maxW / w) * 0.995);
        AFN_scaleSizes(tf, k); ratio *= k;
        if (ratio <= minRatio) break;
    }
    return ratio;
}

/**
 * Bề rộng tối đa cho chữ:
 *  fit = "artboard" (mặc định): không cho chữ vượt mép artboard (trừ lề), tính theo căn lề
 *  fit = "frame": không rộng hơn khung gốc × framePct%
 */
function AFN_maxWidth(doc, tf, s) {
    var origW = AFN_textWidth(tf);
    if (s.fit === "frame") return origW * ((s.framePct || 100) / 100);
    var abi = AFN_artboardOf(doc, tf);
    if (abi < 0) return origW * 3;
    var r = doc.artboards[abi].artboardRect; // [L, T, R, B]
    var m = (r[2] - r[0]) * ((s.marginPct == null ? 5 : s.marginPct) / 100);
    var L = r[0] + m, R = r[2] - m;
    var b = tf.geometricBounds, just = "LEFT", ax;
    try { just = String(tf.textRange.paragraphAttributes.justification).replace("Justification.", ""); } catch (e) {}
    try { ax = tf.anchor[0]; } catch (e) { ax = null; }
    if (just.indexOf("CENTER") >= 0) {
        var cx = ax != null && tf.kind === TextType.POINTTEXT ? ax : (b[0] + b[2]) / 2;
        return Math.max(10, 2 * Math.min(cx - L, R - cx));
    }
    if (just === "RIGHT") {
        var rx = ax != null && tf.kind === TextType.POINTTEXT ? ax : b[2];
        return Math.max(10, rx - L);
    }
    var lx = ax != null && tf.kind === TextType.POINTTEXT ? ax : b[0];
    return Math.max(10, R - lx);
}

// ---------------- Điền 1 dòng ----------------
/*
 * spec = {
 *   texts: [{ id, value, fit: true, maxWidthPct: 100, keepIfEmpty: false }],
 *   images: [{ id, path, mode: "fill"|"fit", hideFrame: true, embed: false }]
 * }
 */
function AFN_applyRow(doc, spec) {
    var warnings = [];
    AFN.applied = AFN.applied || [];
    var i, s, it;

    var texts = spec.texts || [];
    for (i = 0; i < texts.length; i++) {
        s = texts[i];
        it = AFN_item(doc, s.id);
        if (!it) { warnings.push("Không tìm thấy khung chữ #" + (i + 1) + " (có thể đã bị xoá)"); continue; }
        if (s.value === "" && s.keepIfEmpty) continue;
        var undo = AFN_unlockFor(it);
        try {
            var maxW = AFN_maxWidth(doc, it, s);
            var bak = it.duplicate(it, ElementPlacement.PLACEAFTER);
            bak.note = "afn-bak:" + s.id;
            bak.hidden = true;
            it.contents = s.value;
            if (s.fit !== "none" && s.value !== "") {
                var minR = (s.minPct || 30) / 100;
                var r = AFN_fitText(it, maxW, minR);
                if (r < minR + 0.01) warnings.push("Chữ \"" + String(s.value).substring(0, 30) + "\" quá dài, đã co tới giới hạn " + Math.round(minR * 100) + "%");
            }
            AFN.applied.push({ type: "text", id: s.id, item: it, bak: bak });
        } catch (e) {
            warnings.push("Lỗi điền chữ #" + (i + 1) + ": " + AFN_errMsg(e));
        }
        AFN_relock(undo);
    }

    var imgs = spec.images || [];
    for (i = 0; i < imgs.length; i++) {
        s = imgs[i];
        if (!s.path) continue;
        it = AFN_item(doc, s.id);
        if (!it) { warnings.push("Không tìm thấy khung ảnh #" + (i + 1)); continue; }
        var f = new File(s.path);
        if (!f.exists) { warnings.push("Không có file ảnh: " + decodeURI(f.name)); continue; }
        var undo2 = AFN_unlockFor(it);
        try {
            AFN_placeImage(doc, it, f, s, warnings);
        } catch (e2) {
            warnings.push("Lỗi đặt ảnh " + decodeURI(f.name) + ": " + AFN_errMsg(e2));
        }
        AFN_relock(undo2);
    }
    return warnings;
}

function AFN_placeImage(doc, slot, file, s, warnings) {
    var b = slot.geometricBounds; // [l, t, r, b]
    var sw = b[2] - b[0], sh = b[1] - b[3];
    var grp = slot.parent.groupItems.add();
    grp.move(slot, ElementPlacement.PLACEBEFORE);
    var pi = grp.placedItems.add();
    pi.file = file;
    var iw = pi.width, ih = pi.height;
    if (iw <= 0 || ih <= 0) throw new Error("ảnh lỗi hoặc không đọc được");
    var k = (s.mode === "fit") ? Math.min(sw / iw, sh / ih) : Math.max(sw / iw, sh / ih);
    pi.width = iw * k; pi.height = ih * k;
    pi.position = [b[0] + (sw - pi.width) / 2, b[1] - (sh - pi.height) / 2];
    // mặt nạ cắt theo đúng hình khung (fill) - với fit vẫn cắt để không lòi ra ngoài
    var clip = null;
    if (slot.typename === "PathItem" || slot.typename === "CompoundPathItem") {
        clip = slot.duplicate(grp, ElementPlacement.PLACEATBEGINNING);
    } else {
        clip = grp.pathItems.rectangle(b[1], b[0], sw, sh);
        clip.move(grp, ElementPlacement.PLACEATBEGINNING);
    }
    try { clip.note = ""; } catch (e) {}
    if (clip.typename === "CompoundPathItem") { try { clip.pathItems[0].clipping = true; } catch (e) {} }
    else clip.clipping = true;
    grp.clipped = true;
    if (s.embed) { try { pi.embed(); } catch (e) {} }
    var wasHidden = slot.hidden;
    if (s.hideFrame !== false) slot.hidden = true;
    AFN.applied.push({ type: "image", id: s.id, group: grp, slot: slot, wasHidden: wasHidden });
}

/** Trả lại trạng thái gốc sau khi điền */
function AFN_undoApplied() {
    var list = AFN.applied || [];
    for (var i = list.length - 1; i >= 0; i--) {
        var a = list[i];
        try {
            if (a.type === "text") {
                var undo = AFN_unlockFor(a.bak);
                a.bak.hidden = false;
                a.bak.note = "afn:" + a.id;
                try { a.item.remove(); } catch (e) {}
                AFN_relock(undo);
                AFN.cache = AFN.cache || {};
                AFN.cache[a.id] = a.bak;
            } else {
                try { a.group.remove(); } catch (e) {}
                try { a.slot.hidden = a.wasHidden; } catch (e) {}
            }
        } catch (e) {}
    }
    AFN.applied = [];
}

// ---------------- API cho web ----------------
/** Xem thử 1 dòng ngay trên artboard (không xuất) */
function AFN_preview(spec) {
    try {
        var doc = AFN_doc();
        if (!doc) return AFN_err("NO_DOC");
        AFN_undoApplied();
        var w = AFN_applyRow(doc, spec);
        app.redraw();
        return AFN_ok({ warnings: w });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

/** Huỷ xem thử / dọn dẹp, kể cả bản sao sót lại từ lần chạy bị gián đoạn */
function AFN_restore() {
    try {
        var doc = AFN_doc();
        if (!doc) return AFN_ok({ restored: 0 });
        AFN_undoApplied();
        var n = 0, items = doc.pageItems, baks = [];
        for (var i = 0; i < items.length; i++) {
            try { if (String(items[i].note).indexOf("afn-bak:") === 0) baks.push(items[i]); } catch (e) {}
        }
        for (var j = 0; j < baks.length; j++) {
            var id = String(baks[j].note).substring(8);
            var cur = AFN_findByNote(doc, "afn:" + id);
            var undo = AFN_unlockFor(baks[j]);
            if (cur && cur !== baks[j]) { try { cur.remove(); } catch (e) {} }
            baks[j].hidden = false; baks[j].note = "afn:" + id; n++;
            AFN_relock(undo);
        }
        AFN.cache = {};
        app.redraw();
        return AFN_ok({ restored: n });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

// ---------------- Xuất ----------------
var AFN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function AFN_safeName(name) {
    var s = String(name || "").replace(/[\\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\s+|\s+$/g, "").replace(/[. ]+$/, "");
    if (!s) s = "file";
    if (AFN_RESERVED.test(s)) s = "_" + s;
    if (s.length > 150) s = s.substring(0, 150);
    return s;
}

/*
 * job = { folder, format: "JPG"|"PNG"|"PDF", scale: 1..7.76, quality: 10..100, transparent: bool,
 *         artboard: index, overwrite: "suffix"|"overwrite"|"skip" }
 */
function AFN_begin(job) {
    try {
        var doc = AFN_doc();
        if (!doc) return AFN_err("NO_DOC");
        if (job.docName && doc.name !== job.docName) return AFN_err("DOC_CHANGED", { current: doc.name });
        var fol = new Folder(job.folder);
        if (!fol.exists && !fol.create()) return AFN_err("Không tạo được thư mục lưu: " + job.folder);
        // thử ghi để chắc chắn có quyền
        var probe = new File(fol.fsName + "/.afn_write_test");
        if (!probe.open("w")) return AFN_err("Không có quyền ghi vào thư mục: " + fol.fsName);
        probe.close(); probe.remove();
        var origPath = "";
        try { origPath = doc.fullName.fsName; } catch (e) {}
        if (job.format === "PDF") {
            // Xuất PDF phải "Save As" -> cần file .ai đã lưu để mở lại nguyên vẹn sau khi xong
            if (!origPath || !/\.ai$/i.test(origPath)) return AFN_err("PDF_NEED_SAVED_AI");
            if (!doc.saved) return AFN_err("PDF_NEED_SAVE");
        }
        AFN.job = job;
        AFN.job.origPath = origPath;
        AFN.job.uil = app.userInteractionLevel;
        app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
        AFN_undoApplied();
        AFN.job.used = {};
        return AFN_ok({});
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

function AFN_target(job, base, ext) {
    var name = AFN_safeName(base);
    var f = new File(job.folder + "/" + name + "." + ext);
    if (job.overwrite === "overwrite") return f;
    if (!f.exists && !job.used[f.fsName.toLowerCase()]) return f;
    if (job.overwrite === "skip") return null;
    for (var n = 2; n < 10000; n++) {
        f = new File(job.folder + "/" + name + " (" + n + ")." + ext);
        if (!f.exists && !job.used[f.fsName.toLowerCase()]) return f;
    }
    return null;
}

/** Điền + xuất 1 dòng. row = { name, texts, images } */
/** Lưu file .ai hiện tại (chỉ gọi khi người dùng đồng ý, dùng trước khi xuất PDF) */
function AFN_saveDoc() {
    try {
        var doc = AFN_doc();
        if (!doc) return AFN_err("NO_DOC");
        AFN_undoApplied();
        doc.save();
        return AFN_ok({ path: doc.fullName.fsName });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

function AFN_exportRow(row) {
    var job = AFN.job;
    if (!job || !job.used) return AFN_err("NO_JOB");
    var doc = AFN_doc();
    if (!doc) return AFN_err("NO_DOC");
    var warnings = [], out = null;
    try {
        warnings = AFN_applyRow(doc, row);
        var ext = job.format === "PNG" ? "png" : (job.format === "PDF" ? "pdf" : "jpg");
        var f = AFN_target(job, row.name, ext);
        if (!f) { AFN_undoApplied(); return AFN_ok({ skipped: true, warnings: warnings }); }
        job.used[f.fsName.toLowerCase()] = true;
        var ab = (job.artboard >= 0 && job.artboard < doc.artboards.length) ? job.artboard : doc.artboards.getActiveArtboardIndex();
        doc.artboards.setActiveArtboardIndex(ab);
        var pct = Math.max(10, Math.min(776, Math.round((job.scale || 1) * 100)));
        if (job.format === "PNG") {
            var po = new ExportOptionsPNG24();
            po.antiAliasing = true; po.transparency = !!job.transparent; po.artBoardClipping = true;
            po.horizontalScale = pct; po.verticalScale = pct;
            doc.exportFile(f, ExportType.PNG24, po);
        } else if (job.format === "JPG") {
            var jo = new ExportOptionsJPEG();
            jo.antiAliasing = true; jo.artBoardClipping = true;
            jo.qualitySetting = Math.max(10, Math.min(100, job.quality || 90));
            jo.horizontalScale = pct; jo.verticalScale = pct;
            doc.exportFile(f, ExportType.JPEG, jo);
        } else {
            var pd = new PDFSaveOptions();
            pd.compatibility = PDFCompatibility.ACROBAT7;
            pd.preserveEditability = false;
            pd.generateThumbnails = true;
            pd.viewAfterSaving = false;
            pd.artboardRange = String(ab + 1);
            doc.saveAs(f, pd);
        }
        out = f.fsName;
        // Illustrator tự đổi dấu cách thành "-" (và đôi khi thêm hậu tố) -> tìm file thật rồi đổi lại đúng tên
        if (!new File(out).exists) {
            var alt = AFN_findExported(f);
            if (alt) {
                var want = decodeURI(f.name);
                if (new File(out).exists) new File(out).remove();
                alt.rename(want);
            }
            if (!new File(out).exists) throw new Error("Illustrator không tạo ra file (ảnh quá lớn hoặc thư mục không ghi được)");
        }
    } catch (e) {
        AFN_undoApplied();
        return AFN_err(AFN_errMsg(e), { warnings: warnings });
    }
    AFN_undoApplied();
    return AFN_ok({ file: out, warnings: warnings });
}

function AFN_findExported(f) {
    var full = decodeURI(f.name), ext = full.replace(/^.*\./, "").toLowerCase();
    var base = full.replace(/\.[^.]+$/, "");
    var dash = base.replace(/ /g, "-");
    var since = new Date().getTime() - 120000;
    var list = f.parent.getFiles(function (x) {
        if (!(x instanceof File)) return false;
        var n = decodeURI(x.name);
        if (n.replace(/^.*\./, "").toLowerCase() !== ext) return false;
        var nb = n.replace(/\.[^.]+$/, "");
        return nb === dash || nb.indexOf(dash + "-") === 0 || nb.indexOf(base) === 0;
    });
    var best = null;
    for (var i = 0; i < list.length; i++) {
        if (list[i].modified.getTime() < since) continue;
        if (!best || list[i].modified > best.modified) best = list[i];
    }
    return best;
}

/** Kết thúc: trả lại cảnh báo, với PDF mở lại đúng file .ai gốc (chưa từng bị lưu đè) */
function AFN_end() {
    var job = AFN.job;
    try {
        AFN_undoApplied();
        if (job) {
            try { app.userInteractionLevel = job.uil; } catch (e) { app.userInteractionLevel = UserInteractionLevel.DISPLAYALERTS; }
            if (job.format === "PDF" && job.origPath) {
                var d = AFN_doc();
                if (d && !/\.ai$/i.test(d.fullName.fsName)) {
                    d.close(SaveOptions.DONOTSAVECHANGES);
                    app.open(new File(job.origPath));
                }
            }
        }
        AFN.job = null; AFN.cache = {};
        return AFN_ok({});
    } catch (e) { AFN.job = null; return AFN_err(AFN_errMsg(e)); }
}

// ---------------- Tạo trang (artboard) mới cho mỗi dòng ----------------
/*
 * Mỗi dòng: điền vào artboard mẫu -> nhân bản toàn bộ nội dung sang artboard mới kế bên -> trả mẫu về như cũ.
 * Xếp sang phải; hết vùng làm việc thì xuống hàng; hết chỗ thì dừng và báo NO_SPACE.
 * job = { artboard, docName, gap }
 */
function AFN_allLayers(container, out) {
    for (var i = 0; i < container.layers.length; i++) {
        out.push(container.layers[i]);
        AFN_allLayers(container.layers[i], out);
    }
    return out;
}
/**
 * Đo vùng làm việc (canvas) của file: Illustrator tự kẹp đối tượng vào mép canvas,
 * nên đẩy 1 hình nhỏ ra thật xa rồi đọc vị trí là biết mép.
 * QUAN TRỌNG: không được tạo artboard ngoài canvas - Illustrator báo lỗi AOoC và XOÁ các thay đổi vừa làm.
 */
function AFN_canvas(doc) {
    var lyr = doc.layers.add(), p = lyr.pathItems.rectangle(0, 0, 1, 1), c;
    try {
        p.position = [1e7, 1e7]; var a = p.position;
        p.position = [-1e7, -1e7]; var b = p.position;
        c = [b[0], a[1], a[0] + 1, b[1] - 1];   // [L, T, R, B]
    } catch (e) { c = null; }
    try { lyr.remove(); } catch (e) {}
    if (!c || c[2] - c[0] < 100 || c[1] - c[3] < 100) {
        // dự phòng: canvas chuẩn 16383pt quanh artboard đầu tiên
        var r = doc.artboards[0].artboardRect, cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
        c = [cx - 8191, cy + 8191, cx + 8191, cy - 8191];
    }
    // chừa lề an toàn
    return [c[0] + 2, c[1] - 2, c[2] - 2, c[3] + 2];
}
function AFN_inside(r, c) { return r[0] >= c[0] && r[2] <= c[2] && r[1] <= c[1] && r[3] >= c[3]; }
function AFN_rectHit(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] > b[3] && a[3] < b[1]; }

function AFN_layoutBegin(job) {
    try {
        var doc = AFN_doc();
        if (!doc) return AFN_err("NO_DOC");
        if (job.docName && doc.name !== job.docName) return AFN_err("DOC_CHANGED", { current: doc.name });
        AFN_undoApplied();
        var ab = (job.artboard >= 0 && job.artboard < doc.artboards.length) ? job.artboard : doc.artboards.getActiveArtboardIndex();
        var r = doc.artboards[ab].artboardRect, w = r[2] - r[0], h = r[1] - r[3];
        // mở khoá layer để nhân bản được (khoá lại khi xong)
        var layers = AFN_allLayers(doc, []), locks = [];
        for (var i = 0; i < layers.length; i++) if (layers[i].locked) { locks.push(layers[i]); layers[i].locked = false; }
        AFN.lay = {
            ab: ab, rect: r, w: w, h: h, gap: job.gap > 0 ? job.gap : Math.max(20, Math.round(Math.min(w, h) * 0.08)),
            col: 0, row: 0, locks: locks, uil: app.userInteractionLevel, made: 0, canvas: AFN_canvas(doc)
        };
        app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
        return AFN_ok({ w: w, h: h });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

/** Tìm chỗ trống & tạo artboard. Trả về index hoặc -1 (hết chỗ) */
function AFN_layoutSlot(doc, name) {
    var L = AFN.lay, r0 = L.rect, stepX = L.w + L.gap, stepY = L.h + L.gap;
    if (doc.artboards.length >= 1000) throw new Error("MAX_ARTBOARDS");
    for (var guard = 0; guard < 5000; guard++) {
        L.col++;
        var x = r0[0] + L.col * stepX, y = r0[1] - L.row * stepY;
        var rect = [x, y, x + L.w, y - L.h];
        var busy = false;
        for (var i = 0; i < doc.artboards.length; i++) {
            var o = doc.artboards[i].artboardRect;
            if (AFN_rectHit(rect, [o[0] - L.gap / 2, o[1] + L.gap / 2, o[2] + L.gap / 2, o[3] - L.gap / 2])) { busy = true; break; }
        }
        if (busy) continue;
        var ab = null;
        if (AFN_inside(rect, L.canvas)) {
            var n0 = doc.artboards.length;
            doc.artboards.add(rect);
            if (doc.artboards.length > n0) ab = doc.artboards[doc.artboards.length - 1];
        }
        // một số bản Illustrator không báo lỗi mà tự kẹp vào mép -> kiểm tra lại vị trí
        if (ab) {
            var got = ab.artboardRect;
            if (Math.abs(got[0] - rect[0]) > 1 || Math.abs(got[1] - rect[1]) > 1 || Math.abs(got[2] - rect[2]) > 1) { try { ab.remove(); } catch (e) {} ab = null; }
        }
        if (ab) {
            try { ab.name = String(name || ("Trang " + (doc.artboards.length))).substring(0, 100); } catch (e) {}
            return doc.artboards.length - 1;
        }
        // vượt mép phải -> xuống hàng mới, bắt đầu ngay dưới artboard mẫu
        if (L.row > 0 && L.col === 0) return -1;    // đầu hàng mới cũng không đặt được: hết chỗ
        L.row++; L.col = -1;
    }
    return -1;
}

/** Xoá bản sao lưu & bỏ đánh dấu "afn" trong nội dung vừa nhân bản */
function AFN_cleanCopy(it) {
    var n = "";
    try { n = String(it.note || ""); } catch (e) {}
    if (n.indexOf("afn-bak:") === 0) { try { it.locked = false; it.remove(); } catch (e) {} return; }
    if (n.indexOf("afn:") === 0) { try { it.note = ""; } catch (e) {} }
    if (it.typename === "GroupItem") {
        var kids = [];
        for (var i = 0; i < it.pageItems.length; i++) kids.push(it.pageItems[i]);
        for (var j = 0; j < kids.length; j++) AFN_cleanCopy(kids[j]);
    }
}

/** row = { name, texts, images } */
function AFN_layoutRow(row) {
    var L = AFN.lay;
    if (!L) return AFN_err("NO_JOB");
    var doc = AFN_doc();
    if (!doc) return AFN_err("NO_DOC");
    var warnings = [], idx;
    try { idx = AFN_layoutSlot(doc, row.name); }
    catch (e) { return AFN_err(String(e.message) === "MAX_ARTBOARDS" ? "MAX_ARTBOARDS" : AFN_errMsg(e)); }
    if (idx < 0) return AFN_err("NO_SPACE", { made: L.made });
    try {
        warnings = AFN_applyRow(doc, row);
        var nr = doc.artboards[idx].artboardRect;
        var dx = nr[0] - L.rect[0], dy = nr[1] - L.rect[1];
        // gom nội dung đang nằm trên artboard mẫu (chỉ lớp/đối tượng đang hiện)
        var layers = AFN_allLayers(doc, []), src = [];
        for (var i = 0; i < layers.length; i++) {
            var lyr = layers[i];
            if (!lyr.visible) continue;
            for (var j = 0; j < lyr.pageItems.length; j++) {
                var it = lyr.pageItems[j], note = "";
                try { if (it.hidden) continue; note = String(it.note || ""); } catch (e) { continue; }
                if (note.indexOf("afn-bak:") === 0) continue;
                if (AFN_rectHit(AFN_bounds(it), L.rect)) src.push(it);
            }
        }
        for (var k = 0; k < src.length; k++) {
            try {
                var c = src[k].duplicate(src[k], ElementPlacement.PLACEBEFORE);
                var wasLocked = false;
                try { wasLocked = c.locked; if (wasLocked) c.locked = false; } catch (e) {}
                c.translate(dx, dy);
                AFN_cleanCopy(c);
                if (wasLocked) { try { c.locked = true; } catch (e) {} }
            } catch (e2) { warnings.push("Không chép được 1 đối tượng: " + AFN_errMsg(e2)); }
        }
    } catch (e) {
        AFN_undoApplied();
        return AFN_err(AFN_errMsg(e), { warnings: warnings });
    }
    AFN_undoApplied();
    L.made++;
    return AFN_ok({ artboard: idx, warnings: warnings });
}

function AFN_layoutEnd() {
    var L = AFN.lay;
    try {
        AFN_undoApplied();
        if (L) {
            for (var i = 0; i < L.locks.length; i++) { try { L.locks[i].locked = true; } catch (e) {} }
            try { app.userInteractionLevel = L.uil; } catch (e) { app.userInteractionLevel = UserInteractionLevel.DISPLAYALERTS; }
            var doc = AFN_doc();
            if (doc) { try { doc.artboards.setActiveArtboardIndex(L.ab); } catch (e) {} }
            try { app.executeMenuCommand("fitall"); } catch (e) {}
        }
        AFN.lay = null; AFN.cache = {};
        app.redraw();
        return AFN_ok({ made: L ? L.made : 0 });
    } catch (e) { AFN.lay = null; return AFN_err(AFN_errMsg(e)); }
}

// ---------------- Base64 (ExtendScript không có sẵn) ----------------
var AFN_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function AFN_b64encode(bin) {
    var out = [], i = 0, n = bin.length, a, b, c;
    while (i < n) {
        a = bin.charCodeAt(i++) & 255; b = i < n ? bin.charCodeAt(i++) & 255 : -1; c = i < n ? bin.charCodeAt(i++) & 255 : -1;
        out.push(AFN_B64.charAt(a >> 2));
        out.push(AFN_B64.charAt(((a & 3) << 4) | (b < 0 ? 0 : b >> 4)));
        out.push(b < 0 ? "=" : AFN_B64.charAt(((b & 15) << 2) | (c < 0 ? 0 : c >> 6)));
        out.push(c < 0 ? "=" : AFN_B64.charAt(c & 63));
    }
    return out.join("");
}
function AFN_b64decode(s) {
    var map = AFN.b64map;
    if (!map) { map = {}; for (var k = 0; k < 64; k++) map[AFN_B64.charAt(k)] = k; AFN.b64map = map; }
    s = s.replace(/[^A-Za-z0-9+\/]/g, "");
    var out = [], buf = [], i = 0, n = s.length;
    while (i < n) {
        var e1 = map[s.charAt(i++)], e2 = map[s.charAt(i++)], e3 = map[s.charAt(i++)], e4 = map[s.charAt(i++)];
        buf.push((e1 << 2) | (e2 >> 4));
        if (e3 !== undefined) buf.push(((e2 & 15) << 4) | (e3 >> 2));
        if (e4 !== undefined) buf.push(((e3 & 3) << 6) | e4);
        if (buf.length >= 8192) { out.push(String.fromCharCode.apply(null, buf)); buf = []; }
    }
    if (buf.length) out.push(String.fromCharCode.apply(null, buf));
    return out.join("");
}

// ---------------- Ảnh xem trước nhỏ ----------------
/**
 * Điền 1 dòng, xuất 1 PNG nhỏ của artboard ra thư mục tạm, rồi trả về ĐƯỜNG DẪN file.
 * KHÔNG mã hoá base64 trong Illustrator nữa (việc đó rất nặng, dễ làm Illustrator hết bộ nhớ
 * và crash với file nhiều chi tiết). Panel tự đọc & mã hoá ảnh — nhẹ hơn nhiều.
 */
function AFN_thumb(spec) {
    var doc = AFN_doc();
    if (!doc) return AFN_err("NO_DOC");
    var uil = app.userInteractionLevel;
    app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
    var warnings = [], path = "";
    try {
        AFN_undoApplied();
        warnings = AFN_applyRow(doc, spec);
        var ab = (spec.artboard >= 0 && spec.artboard < doc.artboards.length) ? spec.artboard : doc.artboards.getActiveArtboardIndex();
        var prevAb = doc.artboards.getActiveArtboardIndex();
        doc.artboards.setActiveArtboardIndex(ab);
        var r = doc.artboards[ab].artboardRect, w = r[2] - r[0], h = r[1] - r[3];
        var px = spec.maxPx || 440;
        var pct = Math.max(1, Math.min(100, Math.floor(px / Math.max(w, h) * 100 * 100) / 100));
        // dọn các file thumb cũ còn sót
        try {
            var old = Folder.temp.getFiles("afn_thumb_*.png");
            for (var oi = 0; oi < old.length; oi++) { try { old[oi].remove(); } catch (eo) {} }
        } catch (ec) {}
        var f = new File(Folder.temp.fsName + "/afn_thumb_" + new Date().getTime() + ".png");
        var po = new ExportOptionsPNG24();
        po.antiAliasing = true; po.transparency = false; po.artBoardClipping = true;
        po.horizontalScale = pct; po.verticalScale = pct;
        doc.exportFile(f, ExportType.PNG24, po);
        if (!f.exists) { var alt = AFN_findExported(f); if (alt) f = alt; }
        path = f.exists ? f.fsName : "";
        try { doc.artboards.setActiveArtboardIndex(prevAb); } catch (e) {}
    } catch (e) {
        AFN_undoApplied(); app.userInteractionLevel = uil;
        return AFN_err(AFN_errMsg(e));
    }
    AFN_undoApplied();
    app.userInteractionLevel = uil;
    return AFN_ok({ path: path, warnings: warnings });
}

// ---------------- Nhận ảnh kéo thả từ panel (ghi vào thư mục tạm) ----------------
function AFN_tempImages(o) {
    try {
        var fol = new Folder(Folder.temp.fsName + "/QuickForm_AutoFill_" + (o && o.tag ? o.tag : "imgs"));
        if (!fol.exists) fol.create();
        return AFN_ok({ folder: fol.fsName });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}
/** o = { path, b64, append } - ghi từng khúc base64 vào file */
function AFN_writeB64(o) {
    try {
        var f = new File(o.path);
        f.encoding = "BINARY";
        if (!f.open(o.append ? "a" : "w")) return AFN_err("Không ghi được file tạm");
        f.write(AFN_b64decode(o.b64));
        f.close();
        return AFN_ok({});
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

/** Hộp "Lưu thành" -> trả về đường dẫn (rỗng nếu Huỷ). o = { name, ext } */
function AFN_saveDialog(o) {
    try {
        var ext = (o && o.ext) || "xlsx";
        var f = new File(Folder.desktop + "/" + (o.name || ("Mau." + ext))).saveDlg("Lưu file mẫu", "Excel:*." + ext);
        if (!f) return AFN_ok({ path: "" });
        if (!new RegExp("\\." + ext + "$", "i").test(f.name)) f = new File(f.fsName + "." + ext);
        return AFN_ok({ path: f.fsName });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

/** Lưu file chữ (CSV mẫu) - người dùng chọn chỗ lưu */
function AFN_saveText(o) {
    try {
        var f = new File(Folder.desktop + "/" + (o.name || "Mau.csv")).saveDlg("Lưu file mẫu", "CSV:*.csv");
        if (!f) return AFN_ok({ path: "" });
        if (!/\.csv$/i.test(f.name)) f = new File(f.fsName + ".csv");
        f.encoding = "UTF-8";
        f.lineFeed = "Windows";
        if (!f.open("w")) return AFN_err("Không ghi được file");
        f.write("﻿" + o.text);
        f.close();
        return AFN_ok({ path: f.fsName });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

// ---------------- Hộp thoại chọn file/thư mục ----------------
function AFN_pickFolder(o) {
    try {
        var f = Folder.selectDialog(o && o.title ? o.title : "Chọn thư mục");
        return AFN_ok({ path: f ? f.fsName : "" });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

/** Liệt kê file ảnh trong thư mục (không phân biệt hoa thường) */
function AFN_listImages(o) {
    try {
        var fol = new Folder(o.folder);
        if (!fol.exists) return AFN_err("Thư mục ảnh không tồn tại");
        var files = fol.getFiles(function (x) { return x instanceof File && /\.(jpe?g|png|tiff?|psd|gif|bmp|webp|svg|pdf|ai|eps|heic)$/i.test(x.name); });
        var names = [];
        for (var i = 0; i < files.length; i++) names.push(decodeURI(files[i].name));
        return AFN_ok({ folder: fol.fsName, files: names });
    } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

function AFN_openFolder(o) {
    try { var f = new Folder(o.folder); if (f.exists) f.execute(); return AFN_ok({}); } catch (e) { return AFN_err(AFN_errMsg(e)); }
}

"AFN_READY";
