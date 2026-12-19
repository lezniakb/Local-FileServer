'use strict';

// Minimal, 100% offline ISO/IEC 18004 QR Code generator (Byte mode, ECC Level M,
// Versions 1-6 — supports up to 106 UTF-8 bytes, ideal for LAN URLs).
// Renders an SVG element without any external dependencies or inline styles.
(function (global) {
  // GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      EXP[j] = EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    var gen = rsGeneratorPoly(ecCount);
    var rem = new Uint8Array(ecCount);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ rem[0];
      for (var j = 0; j < ecCount - 1; j++) {
        rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
      }
      rem[ecCount - 1] = gfMul(gen[ecCount], factor);
    }
    return rem;
  }

  // Version table for ECC Level M (format bits: 00 -> ECC M)
  // [version, size, totalDataBytes, ecBytesPerBlock, numBlocks, alignmentCenters]
  var VERSIONS_M = [
    null,
    { ver: 1, size: 21, data: 16, ecPerBlock: 10, blocks: 1, align: [] },
    { ver: 2, size: 25, data: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
    { ver: 3, size: 29, data: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
    { ver: 4, size: 33, data: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
    { ver: 5, size: 37, data: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
    { ver: 6, size: 41, data: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] },
  ];

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
  }

  function pickVersion(byteLen) {
    // Byte mode overhead: 4 bits mode + 8 bits len + 4 bits terminator = 2 bytes max
    var needed = byteLen + 2;
    for (var v = 1; v < VERSIONS_M.length; v++) {
      if (VERSIONS_M[v].data >= needed) return VERSIONS_M[v];
    }
    return null;
  }

  function buildCodewords(bytes, spec) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }

    // Mode indicator: Byte (0100)
    pushBits(0x4, 4);
    // Character count (8 bits for versions 1-9)
    pushBits(bytes.length, 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    var maxBits = spec.data * 8;
    var termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    var dataCodewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byteVal = 0;
      for (var k = 0; k < 8; k++) byteVal = (byteVal << 1) | bits[b + k];
      dataCodewords.push(byteVal);
    }

    var pad = [0xec, 0x11];
    var p = 0;
    while (dataCodewords.length < spec.data) {
      dataCodewords.push(pad[p % 2]);
      p++;
    }

    // Split into blocks and compute RS ECC
    var blocks = spec.blocks;
    var blockSize = spec.data / blocks;
    var dataBlocks = [];
    var ecBlocks = [];
    for (var blk = 0; blk < blocks; blk++) {
      var slice = dataCodewords.slice(blk * blockSize, (blk + 1) * blockSize);
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
    }

    // Interleave data codewords, then EC codewords
    var result = [];
    for (var d = 0; d < blockSize; d++) {
      for (var b1 = 0; b1 < blocks; b1++) result.push(dataBlocks[b1][d]);
    }
    for (var e = 0; e < spec.ecPerBlock; e++) {
      for (var b2 = 0; b2 < blocks; b2++) result.push(ecBlocks[b2][e]);
    }
    return result;
  }

  function makeMatrix(size) {
    var m = [];
    var fn = [];
    for (var r = 0; r < size; r++) {
      m.push(new Uint8Array(size));
      fn.push(new Uint8Array(size));
    }
    return { m: m, fn: fn, size: size };
  }

  function setFunction(grid, r, c, dark) {
    if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) return;
    grid.m[r][c] = dark ? 1 : 0;
    grid.fn[r][c] = 1;
  }

  function drawFinder(grid, top, left) {
    for (var dr = -1; dr <= 7; dr++) {
      for (var dc = -1; dc <= 7; dc++) {
        var r = top + dr;
        var c = left + dc;
        if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) continue;
        var dark =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunction(grid, r, c, dark);
      }
    }
  }

  function drawAlignment(grid, centerR, centerC) {
    for (var dr = -2; dr <= 2; dr++) {
      for (var dc = -2; dc <= 2; dc++) {
        var dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFunction(grid, centerR + dr, centerC + dc, dist !== 1);
      }
    }
  }

  function formatBitsFor(mask) {
    // ECC Level M = 00
    var data = (0 << 3) | mask;
    var rem = data;
    for (var i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function drawFormatBits(grid, mask) {
    var bits = formatBitsFor(mask);
    var n = grid.size;
    // Around top-left finder
    for (var i = 0; i <= 5; i++) setFunction(grid, 8, i, ((bits >> (14 - i)) & 1) !== 0);
    setFunction(grid, 8, 7, ((bits >> 8) & 1) !== 0);
    setFunction(grid, 8, 8, ((bits >> 7) & 1) !== 0);
    setFunction(grid, 7, 8, ((bits >> 6) & 1) !== 0);
    for (var j = 9; j < 15; j++) setFunction(grid, 14 - j, 8, ((bits >> (14 - j)) & 1) !== 0);

    // Split across top-right and bottom-left finders
    for (var k = 0; k < 8; k++) setFunction(grid, 8, n - 1 - k, ((bits >> k) & 1) !== 0);
    for (var l = 8; l < 15; l++) setFunction(grid, n - 15 + l, 8, ((bits >> l) & 1) !== 0);
    // Dark module
    setFunction(grid, n - 8, 8, true);
  }

  function placePatterns(grid, spec) {
    var n = grid.size;
    drawFinder(grid, 0, 0);
    drawFinder(grid, 0, n - 7);
    drawFinder(grid, n - 7, 0);

    // Timing patterns
    for (var i = 8; i < n - 8; i++) {
      setFunction(grid, 6, i, i % 2 === 0);
      setFunction(grid, i, 6, i % 2 === 0);
    }

    // Alignment patterns
    var centers = spec.align;
    for (var a = 0; a < centers.length; a++) {
      for (var b = 0; b < centers.length; b++) {
        var r = centers[a];
        var c = centers[b];
        if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
        drawAlignment(grid, r, c);
      }
    }

    // Reserve format area
    drawFormatBits(grid, 0);
  }

  function placeData(grid, codewords) {
    var n = grid.size;
    var bitIdx = 0;
    var totalBits = codewords.length * 8;
    var upward = true;

    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var step = 0; step < n; step++) {
        var r = upward ? n - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var c = right - dx;
          if (grid.fn[r][c]) continue;
          var bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          grid.m[r][c] = bit;
        }
      }
      upward = !upward;
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function applyMask(grid, mask) {
    var n = grid.size;
    var out = [];
    for (var r = 0; r < n; r++) {
      var row = new Uint8Array(n);
      for (var c = 0; c < n; c++) {
        var v = grid.m[r][c];
        if (!grid.fn[r][c] && maskBit(mask, r, c)) v ^= 1;
        row[c] = v;
      }
      out.push(row);
    }
    var maskedGrid = { m: out, fn: grid.fn, size: n };
    drawFormatBits(maskedGrid, mask);
    return out;
  }

  function penaltyScore(m) {
    var n = m.length;
    var score = 0;
    // Rule 1: runs of 5+
    for (var r = 0; r < n; r++) {
      var runColor = m[r][0], runLen = 1;
      for (var c = 1; c < n; c++) {
        if (m[r][c] === runColor) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runColor = m[r][c];
          runLen = 1;
        }
      }
    }
    for (var c2 = 0; c2 < n; c2++) {
      var runColor2 = m[0][c2], runLen2 = 1;
      for (var r2 = 1; r2 < n; r2++) {
        if (m[r2][c2] === runColor2) {
          runLen2++;
          if (runLen2 === 5) score += 3;
          else if (runLen2 > 5) score += 1;
        } else {
          runColor2 = m[r2][c2];
          runLen2 = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (var r3 = 0; r3 < n - 1; r3++) {
      for (var c3 = 0; c3 < n - 1; c3++) {
        var v = m[r3][c3];
        if (v === m[r3][c3 + 1] && v === m[r3 + 1][c3] && v === m[r3 + 1][c3 + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio balance
    var dark = 0;
    for (var r4 = 0; r4 < n; r4++) {
      for (var c4 = 0; c4 < n; c4++) dark += m[r4][c4];
    }
    var pct = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encodeQR(text) {
    var bytes = utf8Bytes(text);
    var spec = pickVersion(bytes.length);
    if (!spec) return null;
    var codewords = buildCodewords(bytes, spec);
    var grid = makeMatrix(spec.size);
    placePatterns(grid, spec);
    placeData(grid, codewords);

    var bestMask = 0;
    var bestScore = Infinity;
    var bestMatrix = null;
    for (var mask = 0; mask < 8; mask++) {
      var candidate = applyMask(grid, mask);
      var sc = penaltyScore(candidate);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = mask;
        bestMatrix = candidate;
      }
    }
    return bestMatrix;
  }

  function renderQRSvg(text) {
    var matrix = encodeQR(text);
    if (!matrix) return null;
    var n = matrix.length;
    var quiet = 4;
    var dim = n + quiet * 2;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + dim + ' ' + dim);
    svg.setAttribute('class', 'qr-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Kod QR dla adresu ' + text);

    var bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('width', String(dim));
    bg.setAttribute('height', String(dim));
    bg.setAttribute('fill', '#ffffff');
    svg.appendChild(bg);

    var d = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (matrix[r][c]) {
          d += 'M' + (c + quiet) + ',' + (r + quiet) + 'h1v1h-1z';
        }
      }
    }
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#11161d');
    svg.appendChild(path);
    return svg;
  }

  global.HomeFSQR = {
    encode: encodeQR,
    renderSvg: renderQRSvg,
  };
})(window);
