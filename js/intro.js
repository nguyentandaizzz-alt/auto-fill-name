/* ================= QuickForm Logo Intro (Đại Nguyễn) =================
 * Chạy mỗi lần mở panel. Xong thì mờ dần và hiện giao diện.
 * Đã chỉnh để chạy được trên trình duyệt cũ trong Illustrator CC 2017+ (CEP 7):
 *  - không dùng NodeList.forEach / replaceWith / Animation.finished
 *  - tự giả lập transform-box: fill-box nếu trình duyệt chưa hỗ trợ
 */
var QF_CONFIG = {
  speed: 1,              // 1 = bình thường, 0.75 = chậm hơn, 1.3 = nhanh hơn
  hold: 350,             // giữ logo hoàn chỉnh (ms) trước khi hiện giao diện
  t: {
    dotsStart: 80,  dotGap: 120, dotDur: 640,
    spin: 760,      spinDur: 1050, spinTurns: 2,
    swirlGap: 70,
    slide: 1700,    slideDur: 640,
    letters: 1800,  letterGap: 24, letterDur: 480,
    suite: 2250,    suiteDur: 420,
    shine: 2700,    shineDur: 620
  },
  ease: {
    pop: 'cubic-bezier(.2,.75,.3,1)',
    inOut: 'cubic-bezier(.65,0,.35,1)',
    slide: 'cubic-bezier(.7,0,.2,1)'
  }
};

// ?introtest: giữ intro đứng yên để kiểm tra
if (/introtest/.test(location.search)) QF_CONFIG.hold = 1e9;

(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var intro = document.getElementById('qf-intro');
  if (!intro) { document.body.className = ''; return; }
  var svg = document.getElementById('qfLogo');
  var anims = [], endAt = 0, closed = false, endTimer = null;
  var mainLetters, suiteLetters, iconOffset, shineSpan;
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  function a(el, keyframes, o) {
    var dur = o.duration / QF_CONFIG.speed, delay = (o.delay || 0) / QF_CONFIG.speed;
    endAt = Math.max(endAt, dur + delay);
    if (!el.animate) return null;
    var an = el.animate(keyframes, { fill: 'both', easing: o.easing || 'linear', duration: dur, delay: delay });
    anims.push(an); return an;
  }

  function split(textEl) {
    var s = textEl.textContent, pos = [], i;
    for (i = 0; i < s.length; i++) pos.push(textEl.getStartPositionOfChar(i));
    var g = document.createElementNS(NS, 'g'), out = [];
    for (i = 0; i < s.length; i++) {
      if (s[i] === ' ') continue;
      var t = textEl.cloneNode(false);
      t.removeAttribute('id');
      t.setAttribute('x', pos[i].x); t.setAttribute('y', pos[i].y);
      t.setAttribute('letter-spacing', '0');
      t.setAttribute('class', 'qf-fb');
      t.textContent = s[i];
      g.appendChild(t); out.push(t);
    }
    textEl.parentNode.replaceChild(g, textEl);
    return out;
  }

  // Trình duyệt cũ chưa có transform-box: fill-box -> đặt tâm xoay/scale theo bbox từng phần tử
  function polyfillFillBox() {
    var ok = window.CSS && CSS.supports && CSS.supports('transform-box', 'fill-box');
    if (ok) return;
    each(svg.querySelectorAll('.qf-fb'), function (el) {
      try { var b = el.getBBox(); el.style.transformOrigin = (b.x + b.width / 2) + 'px ' + (b.y + b.height / 2) + 'px'; } catch (e) {}
    });
    each(svg.querySelectorAll('.qf-streak'), function (el) {
      try { var b = el.getBBox(); el.style.transformOrigin = b.x + 'px ' + (b.y + b.height / 2) + 'px'; } catch (e) {}
    });
  }

  function prepare() {
    mainLetters = split(document.getElementById('qfMain'));
    suiteLetters = split(document.getElementById('qfSuite'));
    var shine = document.getElementById('qfShine');
    suiteLetters.forEach(function (l) { var c = l.cloneNode(true); c.setAttribute('fill', '#F5FAF7'); shine.appendChild(c); });
    var sb = shine.getBBox();
    var bar = document.getElementById('qfShineBar');
    bar.setAttribute('x', sb.x - 50); bar.setAttribute('y', sb.y - 6); bar.setAttribute('height', sb.height + 12);
    shineSpan = sb.width + 100;
    var box = document.getElementById('qfAll').getBBox(), pad = 12;
    svg.setAttribute('viewBox', (box.x - pad) + ' ' + (box.y - pad) + ' ' + (box.width + pad * 2) + ' ' + (box.height + pad * 2));
    var ib = document.getElementById('qfIconMove').getBBox();
    iconOffset = (box.x + box.width / 2) - (ib.x + ib.width / 2);
    polyfillFillBox();
  }

  // Kết thúc intro: mờ overlay, hiện giao diện từng khối
  function close() {
    if (closed) return; closed = true;
    clearTimeout(endTimer);
    intro.className = 'out';
    document.body.className = 'ready';
    setTimeout(function () { if (intro.parentNode) intro.parentNode.removeChild(intro); }, 520);
    setTimeout(function () { document.body.className = ''; }, 1400);
  }

  function play() {
    prepare();
    intro.className = '';
    var T = QF_CONFIG.t, E = QF_CONFIG.ease;

    if (!svg.animate) {   // luôn chạy animation (kể cả khi Windows tắt hiệu ứng động)
      a(svg, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease' });
    } else {
      // 1) Bốn hình tròn bật ra theo chiều kim đồng hồ
      var dots = svg.querySelectorAll('.qf-dot');
      [0, 1, 3, 2].forEach(function (idx, k) {
        var d = dots[idx];
        var cx = +d.getAttribute('cx'), cy = +d.getAttribute('cy');
        var dx = (128 - cx) * .9, dy = (128 - cy) * .9;
        var op = +d.getAttribute('opacity');
        a(d, [
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0)', opacity: 0, easing: E.pop },
          { transform: 'translate(0px,0px) scale(1.12)', opacity: op, offset: .6, easing: 'ease-in-out' },
          { transform: 'translate(0px,0px) scale(.97)', opacity: op, offset: .82, easing: 'ease-in-out' },
          { transform: 'translate(0px,0px) scale(1)', opacity: op }
        ], { duration: T.dotDur, delay: T.dotsStart + k * T.dotGap });
      });
      a(document.getElementById('qfCluster'),
        [{ transform: 'rotate(-30deg)' }, { transform: 'rotate(0deg)' }],
        { duration: 800, delay: T.dotsStart, easing: E.inOut });

      // 2) Xoay nhanh như bị gió cuốn, cụm hút vào rồi bung ra
      a(document.getElementById('qfSpin'),
        [{ transform: 'rotate(0deg)' }, { transform: 'rotate(' + (360 * T.spinTurns) + 'deg)' }],
        { duration: T.spinDur, delay: T.spin, easing: 'cubic-bezier(.6,0,.2,1)' });
      a(document.getElementById('qfIconBreathe'),
        [{ transform: 'scale(1)' }, { transform: 'scale(.86)', offset: .5 }, { transform: 'scale(1.06)', offset: .85 }, { transform: 'scale(1)' }],
        { duration: T.spinDur, delay: T.spin, easing: 'ease-in-out' });
      each(svg.querySelectorAll('.qf-ring'), function (r, i) {
        var start = i * 90 + 20;
        a(r, [
          { transform: 'rotate(' + start + 'deg)', strokeDasharray: '0 100', opacity: 0 },
          { strokeDasharray: '34 66', opacity: .9, offset: .35 },
          { strokeDasharray: '18 82', opacity: .55, offset: .75 },
          { transform: 'rotate(' + (start + 760 - i * 60) + 'deg)', strokeDasharray: '0 100', opacity: 0 }
        ], { duration: T.spinDur + 80, delay: T.spin + i * T.swirlGap, easing: 'cubic-bezier(.45,0,.2,1)' });
      });

      // Icon lao sang trái nhường chỗ chữ + vệt tốc độ
      var moveKf = [{ transform: 'translateX(' + iconOffset + 'px)' }, { transform: 'translateX(0px)' }];
      a(document.getElementById('qfIconMove'), moveKf, { duration: T.slideDur, delay: T.slide, easing: E.slide });
      a(document.getElementById('qfFxMove'), moveKf, { duration: T.slideDur, delay: T.slide, easing: E.slide });
      each(svg.querySelectorAll('.qf-streak'), function (s, i) {
        a(s, [
          { transform: 'scaleX(0)', opacity: 0 },
          { transform: 'scaleX(1)', opacity: .85, offset: .4 },
          { transform: 'scaleX(0)', opacity: 0 }
        ], { duration: T.slideDur + 120, delay: T.slide + 40 + i * 40, easing: 'cubic-bezier(.3,0,.2,1)' });
      });

      // 3) Chữ bị icon "kéo" ra từ sau lưng
      var edge = document.getElementById('qfTextEdge');
      mainLetters[0].parentNode.setAttribute('clip-path', 'url(#qfTextClip)');
      suiteLetters[0].parentNode.setAttribute('clip-path', 'url(#qfTextClip)');
      a(edge, moveKf, { duration: T.slideDur, delay: T.slide, easing: E.slide });
      mainLetters.forEach(function (l, i) {
        a(l, [
          { transform: 'translateX(-90px) skewX(-28deg) scaleX(1.7)', opacity: 0, easing: 'cubic-bezier(.15,.6,.25,1)' },
          { transform: 'translateX(10px) skewX(8deg) scaleX(.9)', opacity: 1, offset: .55, easing: 'cubic-bezier(.3,0,.3,1)' },
          { transform: 'translateX(-2px) skewX(-2deg) scaleX(1.02)', opacity: 1, offset: .8 },
          { transform: 'translateX(0px) skewX(0deg) scaleX(1)', opacity: 1 }
        ], { duration: T.letterDur, delay: T.letters + i * T.letterGap });
      });
      // 4) SUITE phóng ra theo sau
      suiteLetters.forEach(function (l, i) {
        a(l, [
          { transform: 'translateX(-70px) skewX(-25deg)', opacity: 0, easing: 'cubic-bezier(.15,.6,.25,1)' },
          { transform: 'translateX(5px) skewX(6deg)', opacity: 1, offset: .6 },
          { transform: 'translateX(0px) skewX(0deg)', opacity: 1 }
        ], { duration: T.suiteDur, delay: T.suite + i * 34 });
      });
      // Vệt sáng quét qua SUITE
      a(document.getElementById('qfShineBar'),
        [{ transform: 'translateX(0px) skewX(-20deg)' }, { transform: 'translateX(' + shineSpan + 'px) skewX(-20deg)' }],
        { duration: T.shineDur, delay: T.shine, easing: 'ease-in-out' });
    }
    // 5) Logo đứng yên một nhịp rồi hiện giao diện
    endTimer = setTimeout(close, endAt + QF_CONFIG.hold);
  }

  // Bấm vào intro hoặc nhấn phím: nhảy tới logo hoàn chỉnh rồi vào giao diện
  function skip() {
    if (closed) return;
    anims.forEach(function (x) { try { x.finish(); } catch (e) {} });
    clearTimeout(endTimer);
    endTimer = setTimeout(close, 250);
  }
  intro.addEventListener('click', skip);
  document.addEventListener('keydown', skip);

  // Đợi font Inter (tối đa 1.2s) rồi mới chạy, tránh chữ bị nhảy
  var started = false;
  function start() { if (started) return; started = true; try { play(); } catch (e) { close(); } }
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('700 75px Inter'), document.fonts.load('600 22px Inter')]).then(start, start);
  }
  setTimeout(start, 1200);
})();
