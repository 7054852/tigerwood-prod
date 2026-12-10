// tw-shape.js — настоящая площадь детали по картинке (04.12.2026).
// Картинка: контур или заливка на однотонном фоне; одна деталь или раскладка на лист. Владелец вписывает габариты (длина × ширина),
// здесь находим на картинке фигуры с такими пропорциями и считаем:
//   fill — какую долю своего прямоугольника занимает деталь (вырезы и отверстия не в счёт): сторона = длина × ширина × fill;
//   edge — во сколько раз контур детали (с вырезами и отверстиями) длиннее периметра прямоугольника: торцы = 2 × (длина + ширина) × толщина × edge.
// Ограничение: фон однотонный, деталь на раскладке лежит ровно (0° или 90°); повёрнутые под углом не узнаются.
(function (root) {
  // допуск по цвету: что отличается от фона сильнее — линия или заливка
  var INK = 40;
  // рамка листа на чертежах бывает бледно-серой — её ищем с меньшим допуском
  var INK_SHEET = 22;
  // фигуры мельче этой доли картинки — подписи и мусор
  var MIN_SHARE = 0.003;
  // на сколько пропорции фигуры могут расходиться с габаритами детали
  var RATIO_TOL = 1.1;

  // связные области: mask[i]===want; conn8 — считать соседями и по диагонали. Возвращает метки и список областей.
  function label(mask, w, h, want, conn8) {
    var n = w * h, lab = new Int32Array(n), stack = new Int32Array(n), comps = [null], i, sp, p, x, y, id = 0, c, q, dx, dy;
    for (i = 0; i < n; i++) {
      if (mask[i] !== want || lab[i]) continue;
      id++; c = { id: id, n: 0, x0: w, y0: h, x1: 0, y1: 0, edge: false };
      sp = 0; stack[sp++] = i; lab[i] = id;
      while (sp) {
        p = stack[--sp]; x = p % w; y = (p - x) / w; c.n++;
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) c.edge = true;
        for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || (!conn8 && dx && dy)) continue;
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          q = p + dy * w + dx;
          if (mask[q] === want && !lab[q]) { lab[q] = id; stack[sp++] = q; }
        }
      }
      comps.push(c);
    }
    return { lab: lab, comps: comps };
  }
  function inside(a, b) { return a !== b && a.x0 >= b.x0 && a.y0 >= b.y0 && a.x1 <= b.x1 && a.y1 <= b.y1; }
  function bw(c) { return c.x1 - c.x0 + 1; }
  function bh(c) { return c.y1 - c.y0 + 1; }
  function median(a) { a = a.slice().sort(function (p, q) { return p - q; }); return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2; }
  function inkOf(px, n, bg, tol) {
    var m = new Uint8Array(n), i;
    for (i = 0; i < n; i++) if (Math.abs(px[i * 4] - bg[0]) > tol || Math.abs(px[i * 4 + 1] - bg[1]) > tol || Math.abs(px[i * 4 + 2] - bg[2]) > tol) m[i] = 1;
    return m;
  }
  // рамка: внутри несколько фигур, и они занимают заметную её часть (у детали внутри — вырезы, а не такие же детали)
  function isFrame(c, among) {
    var kids = among.filter(function (o) { return inside(o, c); }), area = 0;
    kids.forEach(function (o) { area += bw(o) * bh(o); });
    return kids.length >= 2 && area >= 0.25 * bw(c) * bh(c);
  }
  // длина контура фигуры own===id: «шагающие квадраты» — прямые участки точно, наклонные с ошибкой до 8 %
  function contour(own, w, h, c) {
    var x, y, k, a, b, d, e, len = 0, D = Math.SQRT2;
    for (y = c.y0 - 1; y <= c.y1; y++) for (x = c.x0 - 1; x <= c.x1; x++) {
      a = x >= 0 && y >= 0 && own[y * w + x] === c.id ? 1 : 0; b = x + 1 < w && y >= 0 && own[y * w + x + 1] === c.id ? 1 : 0;
      d = x >= 0 && y + 1 < h && own[(y + 1) * w + x] === c.id ? 1 : 0; e = x + 1 < w && y + 1 < h && own[(y + 1) * w + x + 1] === c.id ? 1 : 0;
      k = a + b + d + e;
      if (k === 1 || k === 3) len += D / 2; else if (k === 2) len += (a === e) ? D : 1;
    }
    return len;
  }

  // один проход: grow — линии утолщены на точку (спасает порванный контур, но на мелкой картинке рвёт узкие детали)
  function scan(raw, inkN, w, h, ratio, grow) {
    var n = w * h, i, x, y, k, ink = raw;
    if (grow) {
      ink = new Uint8Array(n);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        if (!raw[y * w + x]) continue;
        for (k = 0; k < 9; k++) { var xx = x + (k % 3) - 1, yy = y + ((k / 3) | 0) - 1; if (xx >= 0 && xx < w && yy >= 0 && yy < h) ink[yy * w + xx] = 1; }
      }
    }
    var paper = label(ink, w, h, 0, false), closedN = 0;
    for (i = 1; i < paper.comps.length; i++) if (!paper.comps[i].edge) closedN += paper.comps[i].n;
    // закрашенная фигура или контур: чего на картинке больше — краски или замкнутого пустого места
    var solid = inkN > closedN, src = solid ? label(raw, w, h, 1, true) : paper;
    // у контура деталь шире внутренней области на толщину линии (по пол-линии с каждой стороны)
    var pad = solid ? 0 : (grow ? 3 : 1);
    var cands = src.comps.filter(function (c) { return c && (solid || !c.edge) && bw(c) >= 10 && bh(c) >= 10 && bw(c) * bh(c) >= MIN_SHARE * n; });
    var match = cands.filter(function (c) { var a = bw(c) + pad, b = bh(c) + pad, r = a > b ? a / b : b / a; return r / ratio <= RATIO_TOL && ratio / r <= RATIO_TOL; });
    match.sort(function (a, b) { return bw(b) * bh(b) - bw(a) * bh(a); });
    // лист: область почти во всю картинку с фигурами внутри. Одна деталь на листе — тоже лист («Стойка арки S», 10.12.2026):
    // контур, внутри деталь нужных пропорций, а сама область почти пустая — у детали с вырезом вырез отнимает заметную часть
    var isSheet = function (c) {
      return bw(c) >= 0.6 * w && bh(c) >= 0.6 * h && (isFrame(c, cands) || (!solid && c.n >= 0.9 * bw(c) * bh(c) && match.some(function (o) { return inside(o, c); })));
    };
    var drop = {}, picks = [];
    match.forEach(function (c) {
      if (drop[c.id]) return;
      var live = match.filter(function (o) { return !drop[o.id]; });
      // рамка: внутри такие же по пропорциям фигуры; а область почти во всю картинку с любыми фигурами внутри — лист, не деталь
      if (isFrame(c, live) || isSheet(c)) { drop[c.id] = 1; return; }
      live.forEach(function (o) { if (inside(o, c)) drop[o.id] = 1; });
      picks.push(c);
    });
    // что на картинке есть: самая заметная группа одинаковых фигур (рамка листа не в счёт)
    var free = cands.filter(function (c) { return !isSheet(c); }), bestG = null;
    free.forEach(function (c) {
      var g = free.filter(function (o) { return Math.abs(bw(o) - bw(c)) <= 0.06 * bw(c) + 1 && Math.abs(bh(o) - bh(c)) <= 0.06 * bh(c) + 1; });
      var score = g.length * bw(c) * bh(c);
      if (!bestG || score > bestG.score) bestG = { score: score, count: g.length, w: bw(c) + pad, h: bh(c) + pad, items: g };
    });
    // по пропорциям нашлось что-то вдвое мельче главных фигур картинки: внутри главной фигуры — это её вырез, не деталь;
    // лежит отдельно и таких несколько — мелкие детали, которыми заняли свободное место листа
    if (picks.length && bestG && bw(picks[0]) * bh(picks[0]) < 0.5 * (bestG.w - pad) * (bestG.h - pad)) {
      picks = picks.filter(function (c) { return !bestG.items.some(function (o) { return inside(c, o); }); });
      if (picks.length < 2) picks = [];
    }
    // детали на раскладке одинаковые: фигура тех же пропорций, но другого размера (промежуток у края листа) — не деталь;
    // и наоборот, фигура того же размера — та же деталь, даже если её пропорции чуть дальше от габаритов карточки
    // (ручка Пиклера 73 × 84 точки при 250 × 200 мм: находилось 48 из 56, 10.12.2026)
    if (picks.length) {
      var mL = median(picks.map(function (c) { return Math.max(bw(c), bh(c)); })), mS = median(picks.map(function (c) { return Math.min(bw(c), bh(c)); }));
      var same = function (c, k) { return Math.abs(Math.max(bw(c), bh(c)) - mL) <= k * mL + 1 && Math.abs(Math.min(bw(c), bh(c)) - mS) <= k * mS + 1; };
      if (picks.length > 2) picks = picks.filter(function (c) { return same(c, 0.1); });
      cands.forEach(function (c) { if (picks.indexOf(c) < 0 && same(c, 0.06) && !isSheet(c) && !picks.some(function (o) { return inside(c, o) || inside(o, c); })) picks.push(c); });
    }
    var res = { ok: picks.length > 0, mode: solid ? 'fill' : 'line', pad: pad };
    if (!picks.length) { res.seen = bestG && { score: bestG.score, count: bestG.count, w: bestG.w, h: bestG.h }; res.why = 'нет фигуры'; return res; }
    var ids = {}, own = new Int32Array(n), mask = new Uint8Array(n), c2, q2, x2, y2;
    picks.forEach(function (c) { ids[c.id] = c; c.area = c.n; });
    for (i = 0; i < n; i++) if (ids[src.lab[i]]) { own[i] = src.lab[i]; mask[i] = 1; }
    if (!solid) {
      // утолщение отъело у фигуры кромку в точку — возвращаем
      if (grow) for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x; if (!ink[i] || raw[i]) continue;
        for (k = 0, c2 = null; k < 9 && !c2; k++) { x2 = x + (k % 3) - 1; y2 = y + ((k / 3) | 0) - 1; if (x2 >= 0 && x2 < w && y2 >= 0 && y2 < h) { q2 = src.lab[y2 * w + x2]; if (q2 && ids[q2]) c2 = ids[q2]; } }
        if (!c2) continue;
        own[i] = c2.id; mask[i] = 1; c2.area++;
        if (x < c2.x0) c2.x0 = x; if (x > c2.x1) c2.x1 = x; if (y < c2.y0) c2.y0 = y; if (y > c2.y1) c2.y1 = y;
      }
      // граница детали — середина линии: половина точек линии вокруг фигуры — её
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        if (!raw[y * w + x]) continue;
        var seenA = 0, seenB = 0;
        for (k = 0; k < 9; k++) {
          x2 = x + (k % 3) - 1; y2 = y + ((k / 3) | 0) - 1; if (x2 < 0 || x2 >= w || y2 < 0 || y2 >= h) continue;
          q2 = own[y2 * w + x2]; if (!q2 || q2 === seenA || q2 === seenB) continue;
          ids[q2].area += 0.5; if (!seenA) seenA = q2; else seenB = q2;
        }
      }
    }
    var half = solid ? 0 : 1, fills = [], edges = [], ws = [], hs = [];
    picks.forEach(function (c) {
      var a = bw(c) + half, b = bh(c) + half;
      fills.push(c.area / (a * b)); edges.push(contour(own, w, h, c) / (2 * (a + b)));
      ws.push(Math.min(a, b)); hs.push(Math.max(a, b));
    });
    // одна деталь — её можно поправить вручную (set): нужны области картинки и линии
    if (picks.length === 1) {
      var c0 = picks[0];
      res.box = { x0: c0.x0, y0: c0.y0, x1: c0.x1, y1: c0.y1, a: bw(c0) + half, b: bh(c0) + half };
      res.w = w; res.h = h; res.solid = solid; res.line = solid ? raw : ink;
      if (!solid) { res.lab = src.lab; res.comps = src.comps; }
    }
    res.fill = Math.min(1, Math.round(median(fills) * 1000) / 1000);
    res.edge = Math.max(0.5, Math.round(median(edges) * 100) / 100);
    res.count = picks.length; res.mask = mask;
    // деталь в точках картинки (длинная сторона, короткая) — чтобы сверить с листом
    res.part = { long: median(hs), short: median(ws) };
    return res;
  }

  // px — RGBA из canvas (прозрачное заранее залито белым), ratio — длина ÷ ширина детали.
  // Ответ: { ok, fill, edge, count — сколько таких деталей на картинке, mask — что посчитано (для подсветки), part — деталь в точках,
  //          sheet — рамка листа в точках (если нарисована), share — какую часть листа занимают эти детали } или { ok:false, why, seen — какие фигуры на картинке есть, sheet }.
  function analyze(px, w, h, ratio) {
    var n = w * h, i, x, y, bins = {}, best = '', bestN = 0;
    if (!(ratio > 0)) return { ok: false, why: 'нет габаритов' };
    if (ratio < 1) ratio = 1 / ratio;
    // фон — самый частый цвет по краю картинки
    function edgePx(p) {
      var key = (px[p * 4] >> 4) + ',' + (px[p * 4 + 1] >> 4) + ',' + (px[p * 4 + 2] >> 4), e = bins[key] || (bins[key] = [0, 0, 0, 0]);
      e[0]++; e[1] += px[p * 4]; e[2] += px[p * 4 + 1]; e[3] += px[p * 4 + 2];
      if (e[0] > bestN) { bestN = e[0]; best = key; }
    }
    for (x = 0; x < w; x++) { edgePx(x); edgePx((h - 1) * w + x); }
    for (y = 0; y < h; y++) { edgePx(y * w); edgePx(y * w + w - 1); }
    var bg = [bins[best][1] / bestN, bins[best][2] / bestN, bins[best][3] / bestN];
    var raw = inkOf(px, n, bg, INK), inkN = 0;
    for (i = 0; i < n; i++) inkN += raw[i];
    // сначала как есть; не нашлось — с утолщением линий (контур мог порваться при сжатии картинки)
    var res = scan(raw, inkN, w, h, ratio, false);
    if (!res.ok) { var r2 = scan(raw, inkN, w, h, ratio, true); if (r2.ok) res = r2; }
    // рамка листа: самая большая замкнутая область почти во всю картинку
    var sh = label(inkOf(px, n, bg, INK_SHEET), w, h, 0, false).comps, sheet = null;
    for (i = 1; i < sh.length; i++) if (!sh[i].edge && bw(sh[i]) >= 0.6 * w && bh(sh[i]) >= 0.6 * h && (!sheet || sh[i].n > sheet.n)) sheet = sh[i];
    res.sheet = sheet ? { w: bw(sheet) + 1, h: bh(sheet) + 1 } : null;
    // какую часть листа занимают найденные детали (по их прямоугольникам): мало — лист не про них, ими заняли свободное место
    if (res.ok && sheet) res.share = Math.round(res.count * res.part.long * res.part.short / (res.sheet.w * res.sheet.h) * 1000) / 1000;
    return res;
  }

  // пересчитать долю и контур по маске (после ручной правки): линия, окружённая деталью со всех сторон, — целиком детали, по краю — половина
  function measure(res) {
    var w = res.w, h = res.h, m = res.mask, L = res.line, area = 0, i, x, y, k, x2, y2, q, hasM, bx = { id: 1, x0: w, y0: h, x1: 0, y1: 0 }, own = new Int32Array(w * h);
    for (i = 0; i < w * h; i++) if (m[i]) {
      area++; own[i] = 1; x = i % w; y = (i - x) / w;
      if (x < bx.x0) bx.x0 = x; if (x > bx.x1) bx.x1 = x; if (y < bx.y0) bx.y0 = y; if (y > bx.y1) bx.y1 = y;
    }
    if (!res.solid) {
      // линии, со всех сторон окружённые деталью (контур отверстия, которое отметили деталью), — целиком деталь
      var lm = new Uint8Array(w * h);
      for (i = 0; i < w * h; i++) if (L[i] && !m[i]) lm[i] = 1;
      var ll = label(lm, w, h, 1, true), touch = new Uint8Array(ll.comps.length), near = new Uint8Array(ll.comps.length);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x; if (!lm[i]) continue;
        for (k = 0; k < 9; k++) {
          x2 = x + (k % 3) - 1; y2 = y + ((k / 3) | 0) - 1; if (x2 < 0 || x2 >= w || y2 < 0 || y2 >= h) continue;
          q = y2 * w + x2; if (m[q]) near[ll.lab[i]] = 1; else if (!L[q]) touch[ll.lab[i]] = 1;
        }
      }
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = y * w + x; if (!lm[i]) continue;
        if (near[ll.lab[i]] && !touch[ll.lab[i]]) {
          area++; own[i] = 1;
          if (x < bx.x0) bx.x0 = x; if (x > bx.x1) bx.x1 = x; if (y < bx.y0) bx.y0 = y; if (y > bx.y1) bx.y1 = y;
          continue;
        }
        // линия по краю детали — как в analyze: граница посередине линии, точке рядом с деталью — половина
        if (near[ll.lab[i]]) {
          for (k = 0, hasM = false; k < 9 && !hasM; k++) {
            x2 = x + (k % 3) - 1; y2 = y + ((k / 3) | 0) - 1; if (x2 < 0 || x2 >= w || y2 < 0 || y2 >= h) continue;
            if (m[y2 * w + x2]) hasM = true;
          }
          if (hasM) area += 0.5;
        }
      }
    }
    var b = res.box;
    res.fill = Math.min(1, Math.round(area / (b.a * b.b) * 1000) / 1000);
    res.edge = area ? Math.max(0.5, Math.round(contour(own, w, h, bx) / (2 * (b.a + b.b)) * 100) / 100) : 0;
  }
  // область картинки под точкой (x, y): замкнутое пустое место внутри детали; попали на линию — ближайшее в 3 точках
  function regionAt(res, x, y) {
    var w = res.w, h = res.h, lab, comps, r, dx, dy, id, c;
    if (res.solid) { if (!res.pl) res.pl = label(res.line, w, h, 0, false); lab = res.pl.lab; comps = res.pl.comps; }
    else { lab = res.lab; comps = res.comps; }
    x = Math.round(x); y = Math.round(y);
    for (r = 0; r <= 3; r++) for (dy = -r; dy <= r; dy++) for (dx = -r; dx <= r; dx++) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
      id = lab[(y + dy) * w + x + dx]; if (!id) continue;
      c = comps[id];
      // снаружи детали или за её габаритом — не трогаем
      if (c.edge || c.x0 < res.box.x0 - 2 || c.y0 < res.box.y0 - 2 || c.x1 > res.box.x1 + 2 || c.y1 > res.box.y1 + 2) continue;
      return { id: id, lab: lab };
    }
    return null;
  }
  // ручная правка: область под точкой — деталь (on) или отверстие; on не задан — переключить. Только для одной детали на картинке.
  function set(res, x, y, on) {
    if (!res || !res.box) return { ok: false, why: 'one' };
    var g = regionAt(res, x, y), i, n = res.w * res.h, first = -1;
    if (!g) return { ok: false, why: 'none' };
    for (i = 0; i < n; i++) if (g.lab[i] === g.id) { first = i; break; }
    if (on == null) on = !res.mask[first];
    for (i = first; i < n; i++) if (g.lab[i] === g.id) res.mask[i] = on ? 1 : 0;
    measure(res);
    return { ok: true, on: on };
  }

  root.twShape = { analyze: analyze, set: set, measure: measure };
})(typeof window !== 'undefined' ? window : globalThis);
