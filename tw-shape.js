// tw-shape.js — настоящая площадь детали по картинке (04.12.2026).
// Картинка: контур или заливка на однотонном фоне; одна деталь или раскладка на лист. Владелец вписывает габариты (длина × ширина),
// здесь находим на картинке фигуры с такими пропорциями и считаем, какую долю своего прямоугольника занимает деталь (вырезы и отверстия
// не в счёт). Площадь лицевой стороны = длина × ширина × доля.
// Ограничение: фон должен быть однотонным, деталь на раскладке — лежать ровно (0° или 90°); повёрнутые под углом не узнаются.
(function (root) {
  // допуск по цвету: что отличается от фона сильнее — линия или заливка
  var INK = 40;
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

  // px — RGBA из canvas (прозрачное заранее залито белым), ratio — длина ÷ ширина детали.
  // Ответ: { ok, fill — доля прямоугольника, count — сколько таких деталей на картинке, mask — что посчитано (для подсветки), mode } или { ok:false, why }.
  function analyze(px, w, h, ratio) {
    var n = w * h, i, x, y, k, bins = {}, best = '', bestN = 0;
    if (!(ratio > 0)) return { ok: false, why: 'нет габаритов' };
    if (ratio < 1) ratio = 1 / ratio;
    // фон — самый частый цвет по краю картинки
    function edgePx(p) { var key = (px[p * 4] >> 4) + ',' + (px[p * 4 + 1] >> 4) + ',' + (px[p * 4 + 2] >> 4); bins[key] = (bins[key] || 0) + 1; if (bins[key] > bestN) { bestN = bins[key]; best = key; } }
    for (x = 0; x < w; x++) { edgePx(x); edgePx((h - 1) * w + x); }
    for (y = 0; y < h; y++) { edgePx(y * w); edgePx(y * w + w - 1); }
    var bg = best.split(',').map(function (v) { return Number(v) * 16 + 8; });
    var raw = new Uint8Array(n), ink = new Uint8Array(n), inkN = 0;
    for (i = 0; i < n; i++) if (Math.abs(px[i * 4] - bg[0]) > INK || Math.abs(px[i * 4 + 1] - bg[1]) > INK || Math.abs(px[i * 4 + 2] - bg[2]) > INK) { raw[i] = 1; inkN++; }
    // линию утолщаем на точку: тонкий контур после сжатия картинки рвётся, и фигура «вытекает» наружу
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; if (!raw[i]) continue;
      for (k = 0; k < 9; k++) { var xx = x + (k % 3) - 1, yy = y + ((k / 3) | 0) - 1; if (xx >= 0 && xx < w && yy >= 0 && yy < h) ink[yy * w + xx] = 1; }
    }
    var paper = label(ink, w, h, 0, false), closedN = 0;
    for (i = 1; i < paper.comps.length; i++) if (!paper.comps[i].edge) closedN += paper.comps[i].n;
    // закрашенная фигура или контур: чего на картинке больше — краски или замкнутого пустого места
    var solid = inkN > closedN, src = solid ? label(raw, w, h, 1, true) : paper;
    var cands = src.comps.filter(function (c) { return c && (solid || !c.edge) && bw(c) >= 10 && bh(c) >= 10 && bw(c) * bh(c) >= MIN_SHARE * n; });
    // пропорции сравниваем с запасом на толщину линии: область внутри контура чуть меньше самой детали
    var pad = solid ? 0 : 3;
    var match = cands.filter(function (c) { var a = bw(c) + pad, b = bh(c) + pad, r = a > b ? a / b : b / a; return r / ratio <= RATIO_TOL && ratio / r <= RATIO_TOL; });
    match.sort(function (a, b) { return bw(b) * bh(b) - bw(a) * bh(a); });
    var drop = {}, picks = [];
    match.forEach(function (c) {
      if (drop[c.id]) return;
      var kids = match.filter(function (o) { return !drop[o.id] && inside(o, c); }), area = 0;
      kids.forEach(function (o) { area += bw(o) * bh(o); });
      // рамка листа: внутри несколько таких же фигур; у детали внутри — вырез, он не деталь
      if (kids.length >= 2 && area >= 0.25 * bw(c) * bh(c)) { drop[c.id] = 1; return; }
      kids.forEach(function (o) { drop[o.id] = 1; });
      picks.push(c);
    });
    if (!picks.length) return { ok: false, why: 'нет фигуры', mode: solid ? 'fill' : 'line' };
    var ids = {}, mask = new Uint8Array(n), c2, q2;
    picks.forEach(function (c) { ids[c.id] = c; });
    // утолщение линии отъело у фигуры кромку в точку — возвращаем её, иначе площадь занижена на 1–3 %
    if (!solid) for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; if (!ink[i] || raw[i]) continue;
      for (k = 0, c2 = null; k < 9 && !c2; k++) { var x2 = x + (k % 3) - 1, y2 = y + ((k / 3) | 0) - 1; if (x2 >= 0 && x2 < w && y2 >= 0 && y2 < h) { q2 = src.lab[y2 * w + x2]; if (q2 && ids[q2]) c2 = ids[q2]; } }
      if (!c2) continue;
      c2.n++; mask[i] = 1;
      if (x < c2.x0) c2.x0 = x; if (x > c2.x1) c2.x1 = x; if (y < c2.y0) c2.y0 = y; if (y > c2.y1) c2.y1 = y;
    }
    var fills = picks.map(function (c) { return c.n / (bw(c) * bh(c)); }).sort(function (a, b) { return a - b; });
    var fill = fills.length % 2 ? fills[(fills.length - 1) / 2] : (fills[fills.length / 2 - 1] + fills[fills.length / 2]) / 2;
    for (i = 0; i < n; i++) if (ids[src.lab[i]]) mask[i] = 1;
    return { ok: true, fill: Math.min(1, Math.round(fill * 1000) / 1000), count: picks.length, mask: mask, mode: solid ? 'fill' : 'line' };
  }

  root.twShape = { analyze: analyze };
})(typeof window !== 'undefined' ? window : globalThis);
