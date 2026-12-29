/**
 * Brand colors: reading what people type, and a chart palette that carries the brand without losing
 * the color-blind-friendly design.
 *
 * Accepted: #0033A0, 0033A0, #03A, "0, 51, 160", rgb(0, 51, 160). Pantone (PMS) numbers are print inks with no
 * single screen equivalent, so they are not converted: brand guides list the screen (HEX or RGB) value for
 * each Pantone color, and that is the value to use.
 *
 * Chart palette: the muted palette by Paul Tol (designed to stay distinct for the common kinds of color
 * blindness). The brand color takes the first place and the second brand color the second, but only when each
 * stays distinct from the other under simulated protanopia, deuteranopia and tritanopia and is dark enough to
 * see on white; palette colors too close to a brand color are dropped.
 */
Engine.colors = (function () {
  var TOL = ['#332288', '#44AA99', '#CC6677', '#DDCC77', '#88CCEE', '#882255', '#117733', '#AA4499', '#999933', '#DDDDDD'];
  var MIN_DE = 20;        // smallest color difference (CIE76) between two series, in every simulation
  var MIN_GRAPHIC = 2.2;  // smallest contrast with white for a chart mark (light tints are still used for earlier years)

  /** '#rrggbb', or null. { pantone: true } when the text is a Pantone number. */
  function parse(v) {
    var s = String(v === undefined || v === null ? '' : v).trim();
    if (!s) return null;
    if (/pantone|pms|\b\d{3,4}\s*[cu]\b/i.test(s)) return { pantone: true };
    var m = /^#?([0-9a-f]{6})$/i.exec(s);
    if (m) return '#' + m[1].toLowerCase();
    m = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (m) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toLowerCase();
    m = /^(?:rgb\s*\()?\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*\)?$/i.exec(s);
    if (m && +m[1] <= 255 && +m[2] <= 255 && +m[3] <= 255) return '#' + [m[1], m[2], m[3]].map(function (x) { var h = (+x).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
    return null;
  }

  function rgb(hex) { var c = String(hex).replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(c.substr(i, 2), 16) / 255; }); }
  function lin(x) { return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }
  function unlin(x) { x = Math.max(0, Math.min(1, x)); return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; }

  // Color-blindness simulation (Viénot, Brettel & Mollon 1999 for protan/deutan; Brettel-style matrix for tritan), on linear RGB.
  var SIM = {
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
  };

  function simulate(hex, kind) {
    var c = rgb(hex).map(lin);
    if (!kind) return c;
    var M = SIM[kind];
    return M.map(function (row) { return Math.max(0, Math.min(1, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])); });
  }

  function lab(linRgb) {
    var r = linRgb[0], g = linRgb[1], b = linRgb[2];
    var X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; };
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }

  /** Smallest CIE76 difference between two colors, for normal vision and the three simulations. */
  function difference(a, b) {
    var worst = Infinity;
    [null, 'protanopia', 'deuteranopia', 'tritanopia'].forEach(function (k) {
      var x = lab(simulate(a, k)), y = lab(simulate(b, k));
      var d = Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2));
      if (d < worst) worst = d;
    });
    return worst;
  }

  function contrastWhite(hex) {
    var v = rgb(hex).map(lin);
    var L = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    return 1.05 / (L + 0.05);
  }

  /**
   * The chart palette and the reasons for it.
   * Returns { palette: [...10 colors], usesBrand, usesAccent, notes: [plain-language notes] }.
   */
  function palette(brand, accent) {
    brand = typeof parse(brand) === 'string' ? parse(brand) : null;
    accent = typeof parse(accent) === 'string' ? parse(accent) : null;
    var notes = [], lead = [];
    if (brand) {
      if (contrastWhite(brand) >= MIN_GRAPHIC) lead.push(brand);
      else notes.push('The brand color is too light to draw chart marks on white, so charts start with the standard palette.');
    }
    if (accent) {
      var ok = contrastWhite(accent) >= MIN_GRAPHIC, d = lead.length ? difference(lead[0], accent) : Infinity;
      if (!ok) notes.push('The second brand color is too light to draw chart marks on white, so charts use the standard palette for the second series.');
      else if (d < MIN_DE) notes.push('The two brand colors look too alike for people with some kinds of color blindness, so charts use the standard palette for the second series. The header still shows both.');
      else lead.push(accent);
    }
    var out = lead.slice();
    TOL.forEach(function (c) {
      if (out.indexOf(c.toLowerCase()) >= 0 || out.indexOf(c) >= 0) return;
      if (lead.some(function (l) { return difference(l, c) < MIN_DE; })) return;
      out.push(c);
    });
    if (brand && accent && lead.length === 2) notes.push('Charts with two or more series use the brand color, then the second brand color, then the color-blind-friendly palette.');
    return { palette: out.slice(0, 10), usesBrand: lead.indexOf(brand) >= 0, usesAccent: !!accent && lead.indexOf(accent) >= 0, notes: notes };
  }

  return { TOL: TOL, parse: parse, difference: difference, contrastWhite: contrastWhite, palette: palette, simulate: simulate };
})();
