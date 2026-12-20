// Media Downloader — turns web fonts into fonts you can install.
// Websites use WOFF / WOFF2 (compressed web formats) that Windows and macOS can't install.
// This file converts them back to the original TrueType (.ttf) or OpenType (.otf) font:
//   - WOFF:  each table is zlib-compressed → inflate it.
//   - WOFF2: the whole font is Brotli-compressed and the glyph tables are re-encoded →
//            decode Brotli (decoder below, RFC 7932) and rebuild glyf / loca / hmtx (W3C WOFF2 spec).
// Data tables for Brotli are in fontdata.js. Works in extension pages and in Node (for tests).

/* exported mdFontInit, mdFontToSfnt, mdBrotliDecode, mdFontKind, mdFontNames */

let MD_BR = null; // { dict, ctx, ps, psMap, transforms }

// inflateRaw(Uint8Array) -> Promise<Uint8Array>
async function mdFontInit(b64, inflateRaw) {
  if (MD_BR) return;
  const bin = typeof atob === "function" ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(b64, "base64"));
  const raw = await inflateRaw(bin);
  let o = 0;
  const take = (n) => { const v = raw.subarray(o, o + n); o += n; return v; };
  const dict = take(122784);
  const ctx = take(2048);
  const ps = take(217);
  const mapBytes = take(100);
  const psMap = new Uint16Array(50);
  for (let i = 0; i < 50; i++) psMap[i] = mapBytes[2 * i] | (mapBytes[2 * i + 1] << 8);
  const transforms = take(363);
  MD_BR = { dict, ctx, ps, psMap, transforms };
}

// ─────────────────────────── Brotli decoder (RFC 7932) ───────────────────────────
function mdBrotliDecode(input) {
  if (!MD_BR) throw new Error("Font converter not initialised.");
  const { dict, ctx: CTX, ps: PS, psMap: PSMAP, transforms: TR } = MD_BR;
  let pos = 0; let bitBuf = 0; let bitCnt = 0;
  const bits = (n) => {
    if (n === 0) return 0;
    while (bitCnt < n) { bitBuf |= (pos < input.length ? input[pos] : 0) << bitCnt; pos++; bitCnt += 8; }
    const v = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n; bitCnt -= n;
    return v;
  };
  const peek4 = () => { while (bitCnt < 4) { bitBuf |= (pos < input.length ? input[pos] : 0) << bitCnt; pos++; bitCnt += 8; } return bitBuf & 15; };
  const bitsLong = (n) => (n <= 16 ? bits(n) : bits(16) + bits(n - 16) * 65536);
  const alignToByte = () => { const r = bitCnt & 7; if (r) { if (bits(r) !== 0) throw new Error("Brotli: bad padding"); } };
  const fail = (m) => { throw new Error("Brotli: " + m); };

  // Canonical prefix code from code lengths (puff.c style, MSB-first codes).
  function makeCode(lengths, n) {
    const count = new Uint16Array(16);
    let nonzero = 0; let only = 0;
    for (let s = 0; s < n; s++) if (lengths[s]) { count[lengths[s]]++; nonzero++; only = s; }
    const offs = new Uint16Array(16);
    for (let l = 1; l < 15; l++) offs[l + 1] = offs[l] + count[l];
    const symbol = new Uint16Array(nonzero || 1);
    for (let s = 0; s < n; s++) if (lengths[s]) symbol[offs[lengths[s]]++] = s;
    return { count, symbol, single: nonzero === 1 ? only : -1 };
  }
  function readSym(h) {
    if (h.single >= 0) return h.single;
    let code = 0; let first = 0; let index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= bits(1);
      const c = h.count[len];
      if (code - c < first) return h.symbol[index + (code - first)];
      index += c; first += c; first <<= 1; code <<= 1;
    }
    return fail("bad prefix code");
  }
  const CL_ORDER = [1, 2, 3, 4, 0, 5, 17, 6, 16, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const CL_LEN = [2, 2, 2, 3, 2, 2, 2, 4, 2, 2, 2, 3, 2, 2, 2, 4];
  const CL_VAL = [0, 4, 3, 2, 0, 4, 3, 1, 0, 4, 3, 2, 0, 4, 3, 5];
  function readPrefixCode(alphabet) {
    const lengths = new Uint8Array(alphabet);
    const hskip = bits(2);
    if (hskip === 1) { // simple prefix code
      let maxBits = 0;
      for (let a = alphabet - 1; a; a >>= 1) maxBits++;
      const nsym = bits(2) + 1;
      const syms = [];
      for (let i = 0; i < nsym; i++) { const s = bits(maxBits); if (s >= alphabet) fail("bad symbol"); syms.push(s); }
      if (nsym === 1) { return { count: new Uint16Array(16), symbol: new Uint16Array(1), single: syms[0] }; }
      if (nsym === 2) { lengths[syms[0]] = 1; lengths[syms[1]] = 1; }
      else if (nsym === 3) { lengths[syms[0]] = 1; lengths[syms[1]] = 2; lengths[syms[2]] = 2; }
      else if (bits(1) === 0) syms.forEach((s) => { lengths[s] = 2; });
      else { lengths[syms[0]] = 1; lengths[syms[1]] = 2; lengths[syms[2]] = 3; lengths[syms[3]] = 3; }
      return makeCode(lengths, alphabet);
    }
    // complex prefix code
    const clLens = new Uint8Array(18);
    let space = 32; let num = 0;
    for (let i = hskip; i < 18; i++) {
      const p = peek4(); // code-length codes are at most 4 bits, parsed right to left
      bits(CL_LEN[p]);
      const v = CL_VAL[p];
      clLens[CL_ORDER[i]] = v;
      if (v) { space -= 32 >> v; num++; if (space <= 0) break; }
    }
    if (num !== 1 && space !== 0) fail("bad code length code");
    const clCode = makeCode(clLens, 18);
    let sym = 0; let prevLen = 8; let repeat = 0; let repeatLen = 0; space = 32768;
    while (sym < alphabet && space > 0) {
      const cl = readSym(clCode);
      if (cl < 16) {
        repeat = 0; lengths[sym++] = cl;
        if (cl) { prevLen = cl; space -= 32768 >> cl; }
      } else {
        const extra = cl === 16 ? 2 : 3;
        const newLen = cl === 16 ? prevLen : 0;
        if (repeatLen !== newLen) { repeat = 0; repeatLen = newLen; }
        const old = repeat;
        if (repeat > 0) { repeat -= 2; repeat <<= extra; }
        repeat += bits(extra) + 3;
        const delta = repeat - old;
        if (sym + delta > alphabet) fail("repeat overflow");
        for (let k = 0; k < delta; k++) lengths[sym++] = repeatLen;
        if (repeatLen) space -= delta << (15 - repeatLen);
      }
    }
    if (space !== 0) fail("code space");
    return makeCode(lengths, alphabet);
  }
  const varLenUint8 = () => { if (!bits(1)) return 0; const n = bits(3); return n === 0 ? 1 : bits(n) + (1 << n); };
  const BL_BASE = [1, 5, 9, 13, 17, 25, 33, 41, 49, 65, 81, 97, 113, 145, 177, 209, 241, 305, 369, 497, 753, 1265, 2289, 4337, 8433, 16625];
  const BL_EXTRA = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13, 24];
  const readBlockLen = (h) => { const s = readSym(h); return BL_BASE[s] + bitsLong(BL_EXTRA[s]); };
  const INS_BASE = [0, 1, 2, 3, 4, 5, 6, 8, 10, 14, 18, 26, 34, 50, 66, 98, 130, 194, 322, 578, 1090, 2114, 6210, 22594];
  const INS_EXTRA = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 12, 14, 24];
  const CPY_BASE = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 18, 22, 30, 38, 54, 70, 102, 134, 198, 326, 582, 1094, 2118];
  const CPY_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 24];
  // RFC 7932 §5: cells 448–511 are insert 16–23 × copy 0–7, cells 512–575 are insert 8–15 × copy 16–23.
  const INS_RANGE = [0, 0, 0, 0, 8, 8, 0, 16, 8, 16, 16];
  const CPY_RANGE = [0, 8, 0, 8, 0, 8, 16, 0, 16, 8, 16];
  const NDBITS = [0, 0, 0, 0, 10, 10, 11, 11, 10, 10, 10, 10, 10, 9, 9, 8, 7, 7, 8, 7, 7, 6, 6, 5, 5];
  const DOFF = new Uint32Array(25);
  for (let i = 4; i < 24; i++) DOFF[i + 1] = DOFF[i] + i * (1 << NDBITS[i]);

  function readContextMap(size, ntrees) {
    const map = new Uint8Array(size);
    if (ntrees < 2) return map;
    const rleMax = bits(1) ? bits(4) + 1 : 0;
    const h = readPrefixCode(ntrees + rleMax);
    for (let i = 0; i < size;) {
      const s = readSym(h);
      if (s === 0) { map[i++] = 0; } else if (s <= rleMax) {
        let run = (1 << s) + bits(s);
        if (i + run > size) fail("context map overflow");
        while (run--) map[i++] = 0;
      } else map[i++] = s - rleMax;
    }
    if (bits(1)) { // inverse move-to-front
      const mtf = new Uint8Array(256);
      for (let i = 0; i < 256; i++) mtf[i] = i;
      for (let i = 0; i < size; i++) {
        const idx = map[i];
        const v = mtf[idx];
        map[i] = v;
        for (let k = idx; k > 0; k--) mtf[k] = mtf[k - 1];
        mtf[0] = v;
      }
    }
    return map;
  }

  // WBITS
  let wbits;
  if (bits(1) === 0) wbits = 16;
  else {
    const n = bits(3);
    if (n) wbits = 17 + n;
    else { const m = bits(3); if (m === 1) fail("large window not supported"); wbits = m ? 8 + m : 17; }
  }
  const maxBackward = (1 << wbits) - 16;

  let out = new Uint8Array(Math.max(1024, input.length * 4));
  let outLen = 0;
  const ensure = (n) => { if (outLen + n > out.length) { let sz = out.length * 2; while (sz < outLen + n) sz *= 2; const o2 = new Uint8Array(sz); o2.set(out.subarray(0, outLen)); out = o2; } };
  const dist = [4, 11, 15, 16]; // last, second last, …

  function transformWord(wordOff, len, tid) {
    const pre = TR[tid * 3]; const type = TR[tid * 3 + 1]; const suf = TR[tid * 3 + 2];
    const pushPS = (id) => { let p = PSMAP[id]; const n = PS[p++]; ensure(n); for (let k = 0; k < n; k++) out[outLen++] = PS[p + k]; };
    pushPS(pre);
    let start = wordOff; let n = len;
    if (type >= 1 && type <= 9) n -= type; // omit last N
    else if (type >= 12 && type <= 20) { const s = type - 11; start += s; n -= s; } // omit first N
    if (n < 0) n = 0;
    ensure(n);
    const wStart = outLen;
    for (let k = 0; k < n; k++) out[outLen++] = dict[start + k];
    if (type === 10 || type === 11) { // uppercase first / all (UTF-8 aware, as in the reference decoder)
      let i = wStart; let left = type === 10 ? 1 : n;
      while (left > 0 && i < outLen) {
        const c = out[i];
        if (c < 0xc0) { if (c >= 97 && c <= 122) out[i] ^= 32; i += 1; left -= 1; }
        else if (c < 0xe0) { if (i + 1 < outLen) out[i + 1] ^= 32; i += 2; left -= 2; }
        else { if (i + 2 < outLen) out[i + 2] ^= 5; i += 3; left -= 3; }
      }
    }
    pushPS(suf);
  }

  for (;;) {
    const isLast = bits(1);
    if (isLast && bits(1)) break; // ISLASTEMPTY
    const mn = bits(2);
    if (mn === 3) { // metadata block
      if (bits(1)) fail("reserved bit");
      const skipBytes = bits(2);
      let skip = 0;
      for (let i = 0; i < skipBytes; i++) skip |= bits(8) << (8 * i);
      if (skipBytes) skip += 1;
      alignToByte();
      for (let i = 0; i < skip; i++) bits(8);
      if (isLast) break;
      continue;
    }
    const nibbles = mn + 4;
    let mlen = 0;
    for (let i = 0; i < nibbles; i++) mlen += bits(4) * Math.pow(16, i);
    mlen += 1;
    if (!isLast && bits(1)) { // uncompressed
      alignToByte();
      ensure(mlen);
      for (let i = 0; i < mlen; i++) out[outLen++] = bits(8);
      continue;
    }
    // block types / counts for L, I, D
    const nbl = [0, 0, 0]; const btCode = []; const bcCode = []; const blen = [0, 0, 0]; const btype = [0, 0, 0]; const btPrev = [1, 1, 1];
    for (let c = 0; c < 3; c++) {
      nbl[c] = varLenUint8() + 1;
      if (nbl[c] >= 2) { btCode[c] = readPrefixCode(nbl[c] + 2); bcCode[c] = readPrefixCode(26); blen[c] = readBlockLen(bcCode[c]); } else blen[c] = 1 << 28;
    }
    const npostfix = bits(2);
    const ndirect = bits(4) << npostfix;
    const cmode = new Uint8Array(nbl[0]);
    for (let i = 0; i < nbl[0]; i++) cmode[i] = bits(2);
    const ntreesL = varLenUint8() + 1;
    const cmapL = readContextMap(64 * nbl[0], ntreesL);
    const ntreesD = varLenUint8() + 1;
    const cmapD = readContextMap(4 * nbl[2], ntreesD);
    const litCodes = []; for (let i = 0; i < ntreesL; i++) litCodes.push(readPrefixCode(256));
    const cmdCodes = []; for (let i = 0; i < nbl[1]; i++) cmdCodes.push(readPrefixCode(704));
    const distAlpha = 16 + ndirect + (48 << npostfix);
    const distCodes = []; for (let i = 0; i < ntreesD; i++) distCodes.push(readPrefixCode(distAlpha));
    const postMask = (1 << npostfix) - 1;

    const switchBlock = (c) => {
      const s = readSym(btCode[c]);
      let t = s === 0 ? btPrev[c] : s === 1 ? btype[c] + 1 : s - 2;
      if (t >= nbl[c]) t -= nbl[c];
      btPrev[c] = btype[c]; btype[c] = t;
      blen[c] = readBlockLen(bcCode[c]);
    };

    let remaining = mlen;
    while (remaining > 0) {
      if (blen[1] === 0) switchBlock(1);
      blen[1]--;
      const cmd = readSym(cmdCodes[btype[1]]);
      const hi = cmd >> 6;
      const insCode = INS_RANGE[hi] + ((cmd >> 3) & 7);
      const cpyCode = CPY_RANGE[hi] + (cmd & 7);
      const insLen = INS_BASE[insCode] + bitsLong(INS_EXTRA[insCode]);
      const cpyLen = CPY_BASE[cpyCode] + bitsLong(CPY_EXTRA[cpyCode]);
      ensure(insLen);
      for (let i = 0; i < insLen; i++) {
        if (blen[0] === 0) switchBlock(0);
        blen[0]--;
        const p1 = outLen > 0 ? out[outLen - 1] : 0;
        const p2 = outLen > 1 ? out[outLen - 2] : 0;
        const m = cmode[btype[0]] * 512;
        const cid = CTX[m + p1] | CTX[m + 256 + p2];
        out[outLen++] = readSym(litCodes[cmapL[btype[0] * 64 + cid]]);
      }
      remaining -= insLen;
      if (remaining <= 0) break;
      let dcode = 0; let distance;
      if (cmd >= 128) {
        if (blen[2] === 0) switchBlock(2);
        blen[2]--;
        const dctx = cpyLen > 4 ? 3 : cpyLen - 2;
        dcode = readSym(distCodes[cmapD[btype[2] * 4 + dctx]]);
      }
      if (dcode < 16) {
        const SPECIAL_IDX = [0, 1, 2, 3, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
        const SPECIAL_OFF = [0, 0, 0, 0, -1, 1, -2, 2, -3, 3, -1, 1, -2, 2, -3, 3];
        distance = dist[SPECIAL_IDX[dcode]] + SPECIAL_OFF[dcode];
        if (distance <= 0) fail("bad distance");
      } else if (dcode < 16 + ndirect) distance = dcode - 15;
      else {
        const d = dcode - ndirect - 16;
        const ndist = 1 + (d >> (npostfix + 1));
        const hcode = d >> npostfix;
        const lcode = d & postMask;
        const offset = ((2 + (hcode & 1)) << ndist) - 4;
        distance = ((offset + bitsLong(ndist)) << npostfix) + lcode + ndirect + 1;
      }
      const maxDist = Math.min(maxBackward, outLen);
      if (distance > maxDist) { // static dictionary reference
        if (cpyLen < 4 || cpyLen > 24) fail("bad dictionary length");
        const wordId = distance - maxDist - 1;
        const nb = NDBITS[cpyLen];
        const idx = wordId & ((1 << nb) - 1);
        const tid = wordId >> nb;
        if (tid >= 121) fail("bad transform");
        const before = outLen;
        transformWord(DOFF[cpyLen] + idx * cpyLen, cpyLen, tid);
        remaining -= outLen - before;
      } else {
        ensure(cpyLen);
        let src = outLen - distance;
        for (let i = 0; i < cpyLen; i++) out[outLen++] = out[src++];
        remaining -= cpyLen;
        if (dcode !== 0) { dist[3] = dist[2]; dist[2] = dist[1]; dist[1] = dist[0]; dist[0] = distance; }
      }
    }
    if (remaining < 0) fail("meta-block overrun");
    if (isLast) break;
  }
  return out.slice(0, outLen);
}

// ─────────────────────────── sfnt helpers ───────────────────────────
const MD_TAGS = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC",
  "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB", "EBSC", "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL",
  "SVG ", "sbix", "acnt", "avar", "bdat", "bloc", "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty", "just", "lcar", "mort", "morx", "opbd",
  "prop", "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill"];
const mdTagStr = (n) => String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const mdTagNum = (s) => ((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0;

function mdChecksum(u8) {
  let sum = 0;
  const n = u8.length;
  for (let i = 0; i < n; i += 4) sum = (sum + (((u8[i] << 24) | ((u8[i + 1] || 0) << 16) | ((u8[i + 2] || 0) << 8) | (u8[i + 3] || 0)) >>> 0)) >>> 0;
  return sum;
}

// tables: [{ tag: "glyf", data: Uint8Array }] -> complete .ttf/.otf bytes
function mdBuildSfnt(flavor, tables) {
  tables = tables.slice().sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  const num = tables.length;
  let es = 0; while ((1 << (es + 1)) <= num) es++;
  const searchRange = (1 << es) * 16;
  let size = 12 + 16 * num;
  for (const t of tables) size += (t.data.length + 3) & ~3;
  const out = new Uint8Array(size);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, flavor); dv.setUint16(4, num); dv.setUint16(6, searchRange); dv.setUint16(8, es); dv.setUint16(10, num * 16 - searchRange);
  let off = 12 + 16 * num;
  let headOff = -1;
  tables.forEach((t, i) => {
    if (t.tag === "head" && t.data.length >= 12) { t.data = t.data.slice(); new DataView(t.data.buffer).setUint32(8, 0); headOff = off; }
    const r = 12 + 16 * i;
    dv.setUint32(r, mdTagNum(t.tag)); dv.setUint32(r + 4, mdChecksum(t.data)); dv.setUint32(r + 8, off); dv.setUint32(r + 12, t.data.length);
    out.set(t.data, off);
    off += (t.data.length + 3) & ~3;
  });
  if (headOff >= 0) dv.setUint32(headOff + 8, (0xb1b0afba - mdChecksum(out)) >>> 0);
  return out;
}

// ─────────────────────────── WOFF 1 ───────────────────────────
async function mdWoff1ToSfnt(u8, inflate) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const flavor = dv.getUint32(4);
  const num = dv.getUint16(12);
  const tables = [];
  for (let i = 0; i < num; i++) {
    const r = 44 + 20 * i;
    const tag = mdTagStr(dv.getUint32(r)); const off = dv.getUint32(r + 4); const comp = dv.getUint32(r + 8); const orig = dv.getUint32(r + 12);
    let data = u8.subarray(off, off + comp);
    if (comp < orig) data = await inflate(data);
    if (data.length !== orig) throw new Error("WOFF: table " + tag + " has the wrong size");
    tables.push({ tag, data: data.slice() });
  }
  return { flavor, data: mdBuildSfnt(flavor, tables) };
}

// ─────────────────────────── WOFF 2 ───────────────────────────
function mdWoff2ToSfnt(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const flavor = dv.getUint32(4);
  if (flavor === 0x74746366) throw new Error("Font collections (.ttc) aren't supported.");
  const numTables = dv.getUint16(12);
  const compressedSize = dv.getUint32(20);
  let p = 48;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = u8[p++]; if (i === 0 && b === 0x80) throw new Error("WOFF2: bad number"); v = v * 128 + (b & 127); if (!(b & 128)) return v; } throw new Error("WOFF2: bad number"); };
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = u8[p++];
    let tag;
    if ((flags & 63) === 63) { tag = mdTagStr(dv.getUint32(p)); p += 4; } else tag = MD_TAGS[flags & 63];
    const ver = flags >> 6;
    const origLength = base128();
    const transformed = (tag === "glyf" || tag === "loca") ? ver === 0 : ver !== 0;
    const length = transformed ? base128() : origLength;
    dir.push({ tag, ver, origLength, length, transformed });
  }
  const data = mdBrotliDecode(u8.subarray(p, p + compressedSize));
  let o = 0;
  for (const t of dir) { t.data = data.subarray(o, o + t.length); o += t.length; }
  const byTag = Object.fromEntries(dir.map((t) => [t.tag, t]));
  const tables = [];
  let glyfInfo = null;
  if (byTag.glyf && byTag.glyf.transformed) glyfInfo = mdRebuildGlyf(byTag.glyf.data);
  for (const t of dir) {
    if (t.tag === "glyf" && glyfInfo) tables.push({ tag: "glyf", data: glyfInfo.glyf });
    else if (t.tag === "loca" && glyfInfo) tables.push({ tag: "loca", data: glyfInfo.loca });
    else if (t.tag === "hmtx" && t.transformed) tables.push({ tag: "hmtx", data: mdRebuildHmtx(t.data, byTag, glyfInfo) });
    else if (t.transformed) throw new Error("WOFF2: unsupported transform for " + t.tag);
    else tables.push({ tag: t.tag, data: t.data.slice() });
  }
  return { flavor, data: mdBuildSfnt(flavor, tables) };
}

function mdRebuildGlyf(t) {
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const optionFlags = dv.getUint16(2);
  const numGlyphs = dv.getUint16(4);
  const indexFormat = dv.getUint16(6);
  let off = 8;
  const sizes = [];
  for (let i = 0; i < 7; i++) { sizes.push(dv.getUint32(off)); off += 4; }
  const streams = [];
  for (const s of sizes) { streams.push(off); off += s; }
  const overlapOff = optionFlags & 1 ? off : -1;
  let nContourP = streams[0]; let nPointsP = streams[1]; let flagP = streams[2]; let glyphP = streams[3];
  let compP = streams[4]; let instrP = streams[6];
  const bboxBitmapP = streams[5];
  let bboxP = bboxBitmapP + 4 * ((numGlyphs + 31) >> 5);
  const u16 = (pp) => dv.getUint16(pp);
  const i16 = (pp) => dv.getInt16(pp);
  const read255 = () => { const c = t[glyphP++]; if (c === 253) { const v = u16(glyphP); glyphP += 2; return v; } if (c === 255) return t[glyphP++] + 253; if (c === 254) return t[glyphP++] + 506; return c; };
  const readPts255 = () => { const c = t[nPointsP++]; if (c === 253) { const v = u16(nPointsP); nPointsP += 2; return v; } if (c === 255) return t[nPointsP++] + 253; if (c === 254) return t[nPointsP++] + 506; return c; };

  const glyphs = [];
  const xMins = new Int16Array(numGlyphs);
  let total = 0;
  for (let g = 0; g < numGlyphs; g++) {
    const nContours = i16(nContourP); nContourP += 2;
    const hasBbox = (t[bboxBitmapP + (g >> 3)] & (0x80 >> (g & 7))) !== 0;
    if (nContours === 0) { glyphs.push(null); continue; }
    if (nContours > 0) {
      const endPts = [];
      let nPts = 0;
      for (let c = 0; c < nContours; c++) { nPts += readPts255(); endPts.push(nPts - 1); }
      const xs = new Int32Array(nPts); const ys = new Int32Array(nPts); const on = new Uint8Array(nPts);
      let x = 0; let y = 0;
      for (let i = 0; i < nPts; i++) {
        let flag = t[flagP++];
        on[i] = (flag >> 7) ? 0 : 1;
        flag &= 0x7f;
        const ws = (f, v) => ((f & 1) ? v : -v);
        let dx; let dy; let n;
        const d0 = t[glyphP]; const d1 = t[glyphP + 1]; const d2 = t[glyphP + 2]; const d3 = t[glyphP + 3];
        if (flag < 10) { dx = 0; dy = ws(flag, ((flag & 14) << 7) + d0); n = 1; }
        else if (flag < 20) { dx = ws(flag, (((flag - 10) & 14) << 7) + d0); dy = 0; n = 1; }
        else if (flag < 84) { const b0 = flag - 20; dx = ws(flag, 1 + (b0 & 0x30) + (d0 >> 4)); dy = ws(flag >> 1, 1 + ((b0 & 0x0c) << 2) + (d0 & 0x0f)); n = 1; }
        else if (flag < 120) { const b0 = flag - 84; dx = ws(flag, 1 + (Math.floor(b0 / 12) << 8) + d0); dy = ws(flag >> 1, 1 + (((b0 % 12) >> 2) << 8) + d1); n = 2; }
        else if (flag < 124) { dx = ws(flag, (d0 << 4) + (d1 >> 4)); dy = ws(flag >> 1, ((d1 & 0x0f) << 8) + d2); n = 3; }
        else { dx = ws(flag, (d0 << 8) + d1); dy = ws(flag >> 1, (d2 << 8) + d3); n = 4; }
        glyphP += n;
        x += dx; y += dy; xs[i] = x; ys[i] = y;
      }
      const instrLen = read255();
      const instr = t.subarray(instrP, instrP + instrLen); instrP += instrLen;
      let bbox;
      if (hasBbox) { bbox = [i16(bboxP), i16(bboxP + 2), i16(bboxP + 4), i16(bboxP + 6)]; bboxP += 8; }
      else if (nPts) { let a = xs[0], b = ys[0], c = xs[0], d = ys[0]; for (let i = 1; i < nPts; i++) { a = Math.min(a, xs[i]); b = Math.min(b, ys[i]); c = Math.max(c, xs[i]); d = Math.max(d, ys[i]); } bbox = [a, b, c, d]; }
      else bbox = [0, 0, 0, 0];
      xMins[g] = bbox[0];
      const overlap = overlapOff >= 0 && (t[overlapOff + (g >> 3)] & (0x80 >> (g & 7)));
      // encode as a TrueType simple glyph
      const flags = []; const xb = []; const yb = [];
      let px = 0; let py = 0;
      for (let i = 0; i < nPts; i++) {
        let f = on[i];
        const ddx = xs[i] - px; const ddy = ys[i] - py; px = xs[i]; py = ys[i];
        if (ddx === 0) f |= 0x10; else if (ddx > -256 && ddx < 256) { f |= 0x02; if (ddx > 0) f |= 0x10; xb.push(Math.abs(ddx)); } else { xb.push((ddx >> 8) & 255, ddx & 255); }
        if (ddy === 0) f |= 0x20; else if (ddy > -256 && ddy < 256) { f |= 0x04; if (ddy > 0) f |= 0x20; yb.push(Math.abs(ddy)); } else { yb.push((ddy >> 8) & 255, ddy & 255); }
        if (i === 0 && overlap) f |= 0x40;
        flags.push(f);
      }
      // compress runs of identical flags with the repeat bit
      const fb = [];
      for (let i = 0; i < flags.length;) {
        let r = 0;
        while (i + r + 1 < flags.length && flags[i + r + 1] === flags[i] && r < 255) r++;
        if (r >= 2) { fb.push(flags[i] | 0x08, r); i += r + 1; } else { fb.push(flags[i]); i++; }
      }
      const len = 10 + 2 * nContours + 2 + instrLen + fb.length + xb.length + yb.length;
      const g8 = new Uint8Array(len); const gd = new DataView(g8.buffer);
      gd.setInt16(0, nContours); gd.setInt16(2, bbox[0]); gd.setInt16(4, bbox[1]); gd.setInt16(6, bbox[2]); gd.setInt16(8, bbox[3]);
      let q = 10;
      for (const e of endPts) { gd.setUint16(q, e); q += 2; }
      gd.setUint16(q, instrLen); q += 2;
      g8.set(instr, q); q += instrLen;
      g8.set(fb, q); q += fb.length; g8.set(xb, q); q += xb.length; g8.set(yb, q);
      glyphs.push(g8);
    } else { // composite
      const start = compP;
      let flags; let haveInstr = false;
      do {
        flags = u16(compP); compP += 4;
        compP += (flags & 0x0001) ? 4 : 2;
        if (flags & 0x0008) compP += 2; else if (flags & 0x0040) compP += 4; else if (flags & 0x0080) compP += 8;
        if (flags & 0x0100) haveInstr = true;
      } while (flags & 0x0020);
      const comp = t.subarray(start, compP);
      let instrLen = 0; let instr = null;
      if (haveInstr) { instrLen = read255(); instr = t.subarray(instrP, instrP + instrLen); instrP += instrLen; }
      if (!hasBbox) throw new Error("WOFF2: composite glyph without box");
      const bbox = [i16(bboxP), i16(bboxP + 2), i16(bboxP + 4), i16(bboxP + 6)]; bboxP += 8;
      xMins[g] = bbox[0];
      const len = 10 + comp.length + (haveInstr ? 2 + instrLen : 0);
      const g8 = new Uint8Array(len); const gd = new DataView(g8.buffer);
      gd.setInt16(0, -1); gd.setInt16(2, bbox[0]); gd.setInt16(4, bbox[1]); gd.setInt16(6, bbox[2]); gd.setInt16(8, bbox[3]);
      g8.set(comp, 10);
      if (haveInstr) { gd.setUint16(10 + comp.length, instrLen); g8.set(instr, 12 + comp.length); }
      glyphs.push(g8);
    }
  }
  for (const g of glyphs) if (g) total += (g.length + 3) & ~3;
  const glyf = new Uint8Array(total);
  const loca = new Uint8Array((numGlyphs + 1) * (indexFormat ? 4 : 2));
  const ld = new DataView(loca.buffer);
  let at = 0;
  glyphs.forEach((g, i) => {
    if (indexFormat) ld.setUint32(i * 4, at); else ld.setUint16(i * 2, at >> 1);
    if (g) { glyf.set(g, at); at += (g.length + 3) & ~3; }
  });
  if (indexFormat) ld.setUint32(numGlyphs * 4, at); else ld.setUint16(numGlyphs * 2, at >> 1);
  return { glyf, loca, xMins, numGlyphs };
}

function mdRebuildHmtx(t, byTag, glyfInfo) {
  const hhea = byTag.hhea.data;
  const numH = (hhea[34] << 8) | hhea[35];
  const numGlyphs = glyfInfo ? glyfInfo.numGlyphs : ((byTag.maxp.data[4] << 8) | byTag.maxp.data[5]);
  const dv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const flags = t[0];
  let p = 1;
  const adv = []; for (let i = 0; i < numH; i++) { adv.push(dv.getUint16(p)); p += 2; }
  const lsb = [];
  for (let i = 0; i < numH; i++) { if (flags & 1) lsb.push(glyfInfo ? glyfInfo.xMins[i] : 0); else { lsb.push(dv.getInt16(p)); p += 2; } }
  for (let i = numH; i < numGlyphs; i++) { if (flags & 2) lsb.push(glyfInfo ? glyfInfo.xMins[i] : 0); else { lsb.push(dv.getInt16(p)); p += 2; } }
  const out = new Uint8Array(numH * 4 + (numGlyphs - numH) * 2);
  const od = new DataView(out.buffer);
  let q = 0;
  for (let i = 0; i < numH; i++) { od.setUint16(q, adv[i]); od.setInt16(q + 2, lsb[i]); q += 4; }
  for (let i = numH; i < numGlyphs; i++) { od.setInt16(q, lsb[i]); q += 2; }
  return out;
}

// Reads a font's own name and style from its name and OS/2 tables (for font files the page
// loaded without a readable @font-face rule). sfnt: .ttf/.otf bytes.
function mdFontNames(sfnt) {
  const dv = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
  const n = dv.getUint16(4);
  const tbl = {};
  for (let i = 0; i < n; i++) { const r = 12 + 16 * i; tbl[mdTagStr(dv.getUint32(r))] = { off: dv.getUint32(r + 8), len: dv.getUint32(r + 12) }; }
  const out = { family: "", subfamily: "", weight: 400, italic: false };
  if (tbl.name) {
    const b = tbl.name.off;
    const count = dv.getUint16(b + 2); const strOff = b + dv.getUint16(b + 4);
    const names = {};
    for (let i = 0; i < count; i++) {
      const r = b + 6 + 12 * i;
      const plat = dv.getUint16(r); const enc = dv.getUint16(r + 2); const id = dv.getUint16(r + 6); const len = dv.getUint16(r + 8); const off = strOff + dv.getUint16(r + 10);
      let str = "";
      if (plat === 3 || plat === 0) { for (let k = 0; k + 1 < len; k += 2) str += String.fromCharCode(dv.getUint16(off + k)); }
      else if (plat === 1 && enc === 0) { for (let k = 0; k < len; k++) str += String.fromCharCode(sfnt[off + k]); }
      if (str && (!names[id] || plat === 3)) names[id] = str;
    }
    out.family = names[16] || names[1] || "";
    out.subfamily = names[17] || names[2] || "";
  }
  if (tbl["OS/2"] && tbl["OS/2"].len >= 64) {
    out.weight = dv.getUint16(tbl["OS/2"].off + 4) || 400;
    out.italic = !!(dv.getUint16(tbl["OS/2"].off + 62) & 1);
  } else out.italic = /italic|oblique/i.test(out.subfamily);
  return out;
}

// What kind of font file is this? -> "woff2" | "woff" | "ttf" | "otf" | null
function mdFontKind(u8) {
  if (!u8 || u8.length < 12) return null;
  const sig = (u8[0] << 24 | u8[1] << 16 | u8[2] << 8 | u8[3]) >>> 0;
  if (sig === 0x774f4632) return "woff2";
  if (sig === 0x774f4646) return "woff";
  if (sig === 0x00010000 || sig === 0x74727565) return "ttf";
  if (sig === 0x4f54544f) return "otf";
  return null;
}

// Any font file -> { data, ext: "ttf" | "otf" }. inflate(Uint8Array zlib) -> Promise<Uint8Array>
async function mdFontToSfnt(u8, inflate) {
  const kind = mdFontKind(u8);
  let r;
  if (kind === "woff2") r = mdWoff2ToSfnt(u8);
  else if (kind === "woff") r = await mdWoff1ToSfnt(u8, inflate);
  else if (kind === "ttf" || kind === "otf") return { data: u8, ext: kind };
  else throw new Error("This isn't a font file the converter knows.");
  return { data: r.data, ext: r.flavor === 0x4f54544f ? "otf" : "ttf" };
}

if (typeof module !== "undefined" && module.exports) module.exports = { mdFontInit, mdBrotliDecode, mdFontToSfnt, mdFontKind, mdBuildSfnt, mdFontNames };
