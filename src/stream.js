// Media Downloader — saving streamed (HLS) videos as one file.
// Sites like X play video as an .m3u8 playlist: many small pieces, often with the picture and the
// sound in separate playlists. This file reads the playlists, downloads the best-quality pieces and
// joins them into one playable file:
//   - fragmented MP4 pieces (.m4s): picture + sound are combined into a single .mp4 with two tracks
//   - MPEG-TS pieces (.ts): joined into one .ts file (plays in VLC and most players)
// Encrypted (DRM) streams are refused. Works in extension pages and in Node (for tests).

/* exported mdParseM3U8, mdHlsPlan, mdMergeFmp4, mdHlsDownload */

function mdParseM3U8(text, base) {
  const abs = (u) => new URL(u, base).href;
  const attrs = (s) => {
    const o = {};
    const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
    let m;
    while ((m = re.exec(s))) o[m[1]] = m[2].replace(/^"|"$/g, "");
    return o;
  };
  const range = (s, prevEnd) => { if (!s) return null; const [len, off] = s.split("@"); const start = off != null ? +off : prevEnd; return { start, end: start + +len - 1 }; };
  const out = { master: false, variants: [], media: [], segments: [], map: null, encrypted: false, duration: 0 };
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let pending = null;
  let dur = 0;
  let br = null;
  let lastEnd = 0;
  for (const l of lines) {
    if (l.startsWith("#EXT-X-STREAM-INF:")) { out.master = true; pending = attrs(l.slice(18)); } else if (l.startsWith("#EXT-X-MEDIA:")) {
      const a = attrs(l.slice(13));
      if (a.URI) out.media.push({ type: a.TYPE, group: a["GROUP-ID"], uri: abs(a.URI), def: a.DEFAULT === "YES", name: a.NAME || "" });
    } else if (l.startsWith("#EXT-X-MAP:")) {
      const a = attrs(l.slice(11));
      out.map = { uri: abs(a.URI), range: a.BYTERANGE ? range(a.BYTERANGE, 0) : null };
    } else if (l.startsWith("#EXT-X-KEY:")) {
      const a = attrs(l.slice(11));
      if (a.METHOD && a.METHOD !== "NONE") out.encrypted = true;
    } else if (l.startsWith("#EXTINF:")) dur = parseFloat(l.slice(8)) || 0;
    else if (l.startsWith("#EXT-X-BYTERANGE:")) br = l.slice(17);
    else if (!l.startsWith("#")) {
      if (pending) {
        const res = (pending.RESOLUTION || "").split("x").map(Number);
        out.variants.push({ uri: abs(l), bw: +pending.BANDWIDTH || +pending["AVERAGE-BANDWIDTH"] || 0, w: res[0] || 0, h: res[1] || 0, audio: pending.AUDIO || null, codecs: pending.CODECS || "" });
        pending = null;
      } else {
        const r = range(br, lastEnd);
        if (r) lastEnd = r.end + 1;
        out.segments.push({ uri: abs(l), dur, range: r });
        out.duration += dur;
        br = null;
      }
    }
  }
  return out;
}

// Works out which playlists to download: the best picture, and its sound if that is separate.
async function mdHlsPlan(url, getText) {
  let pl = mdParseM3U8(await getText(url), url);
  let video = pl;
  let audio = null;
  let w = 0;
  let h = 0;
  if (pl.master) {
    const vs = pl.variants.filter((v) => !/^mp4a|^ac-3|^ec-3/.test(v.codecs) || v.w);
    vs.sort((a, b) => (b.w * b.h - a.w * a.h) || (b.bw - a.bw));
    const best = vs[0] || pl.variants[0];
    if (!best) throw new Error("The playlist lists no videos.");
    w = best.w; h = best.h;
    video = mdParseM3U8(await getText(best.uri), best.uri);
    const tracks = pl.media.filter((m) => m.type === "AUDIO" && (!best.audio || m.group === best.audio));
    const pick = tracks.find((m) => m.def) || tracks[0];
    if (pick) audio = mdParseM3U8(await getText(pick.uri), pick.uri);
  }
  if (video.encrypted || (audio && audio.encrypted)) throw new Error("This video is protected (encrypted), so it can't be saved.");
  if (!video.segments.length) throw new Error("The playlist has no video pieces.");
  const fmp4 = !!video.map || /\.(m4s|mp4|cmfv)(\?|$)/i.test(video.segments[0].uri);
  return { video, audio, fmp4, w, h, duration: video.duration, pieces: video.segments.length + (audio ? audio.segments.length : 0) };
}

// ── Minimal MP4 box tools ──
function mdBoxes(u8, start, end) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const out = [];
  let p = start;
  while (p + 8 <= end) {
    let size = dv.getUint32(p);
    const type = String.fromCharCode(u8[p + 4], u8[p + 5], u8[p + 6], u8[p + 7]);
    let hdr = 8;
    if (size === 1) { size = Number(dv.getBigUint64(p + 8)); hdr = 16; } else if (size === 0) size = end - p;
    if (size < hdr || p + size > end) break;
    out.push({ type, start: p, size, hdr, end: p + size });
    p += size;
  }
  return out;
}
const mdU32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0); return b; };
function mdBox(type, ...parts) {
  const len = 8 + parts.reduce((s, p) => s + p.length, 0);
  const b = new Uint8Array(len);
  new DataView(b.buffer).setUint32(0, len);
  for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
  let o = 8;
  for (const p of parts) { b.set(p, o); o += p.length; }
  return b;
}
const mdChild = (u8, box, type) => mdBoxes(u8, box.start + box.hdr, box.end).find((b) => b.type === type);
const mdCopy = (u8, box) => u8.slice(box.start, box.end);

function mdInitInfo(init) {
  const top = mdBoxes(init, 0, init.length);
  const moov = top.find((b) => b.type === "moov");
  if (!moov) throw new Error("Unexpected video format (no moov box).");
  const kids = mdBoxes(init, moov.start + moov.hdr, moov.end);
  const trak = kids.find((b) => b.type === "trak");
  const mdia = mdChild(init, trak, "mdia");
  const mdhd = mdChild(init, mdia, "mdhd");
  const v = init[mdhd.start + 8];
  const timescale = new DataView(init.buffer, init.byteOffset).getUint32(mdhd.start + (v === 1 ? 28 : 20));
  const mvex = kids.find((b) => b.type === "mvex");
  return { top, moov, kids, trak, timescale, mvex };
}

// Joins a picture-only and a sound-only fragmented MP4 into one MP4 with both tracks.
// vSegs / aSegs: arrays of Uint8Array (the media pieces, in order). Returns an array of Uint8Array parts.
function mdMergeFmp4(vInit, vSegs, aInit, aSegs, durationSec) {
  const V = mdInitInfo(vInit);
  const ftyp = V.top.find((b) => b.type === "ftyp");
  const mvhdBox = V.kids.find((b) => b.type === "mvhd");
  const mvhd = mdCopy(vInit, mvhdBox);
  const mdv = new DataView(mvhd.buffer);
  const mvVer = mvhd[8];
  const mvTimescale = mdv.getUint32(mvVer === 1 ? 28 : 20);
  const total = Math.round((durationSec || 0) * mvTimescale);
  if (mvVer === 0) mdv.setUint32(24, Math.min(total, 0xffffffff));
  mdv.setUint32(mvhd.length - 4, aInit ? 3 : 2); // next_track_ID

  const setTrack = (trakU8, id) => {
    const t = mdBoxes(trakU8, 8, trakU8.length).find((b) => b.type === "tkhd");
    const dv = new DataView(trakU8.buffer);
    const ver = trakU8[t.start + 8];
    dv.setUint32(t.start + (ver === 1 ? 28 : 20), id);
    if (ver === 0 && total) dv.setUint32(t.start + 28, Math.min(total, 0xffffffff));
    return trakU8;
  };
  const trex = (init, info, id) => {
    const b = info.mvex ? mdChild(init, info.mvex, "trex") : null;
    const out = b ? mdCopy(init, b) : mdBox("trex", new Uint8Array(4), mdU32(id), mdU32(1), mdU32(0), mdU32(0), mdU32(0));
    new DataView(out.buffer).setUint32(12, id);
    return out;
  };
  const vTrak = setTrack(mdCopy(vInit, V.trak), 1);
  const parts = [mdCopy(vInit, ftyp)];
  let moovKids = [mvhd, vTrak];
  const mvexKids = [];
  if (total) mvexKids.push(mdBox("mehd", new Uint8Array(4), mdU32(Math.min(total, 0xffffffff))));
  mvexKids.push(trex(vInit, V, 1));
  let A = null;
  if (aInit) {
    A = mdInitInfo(aInit);
    moovKids.push(setTrack(mdCopy(aInit, A.trak), 2));
    mvexKids.push(trex(aInit, A, 2));
  }
  moovKids.push(mdBox("mvex", ...mvexKids));
  parts.push(mdBox("moov", ...moovKids));

  // Collect every moof+mdat fragment with its start time, then write them in time order.
  const frags = [];
  const collect = (segs, id, timescale) => {
    for (const seg of segs) {
      const bx = mdBoxes(seg, 0, seg.length);
      for (let i = 0; i < bx.length; i++) {
        if (bx[i].type !== "moof") continue;
        const moof = mdCopy(seg, bx[i]);
        const dv = new DataView(moof.buffer);
        let t = 0;
        for (const traf of mdBoxes(moof, 8, moof.length).filter((b) => b.type === "traf")) {
          for (const c of mdBoxes(moof, traf.start + 8, traf.end)) {
            if (c.type === "tfhd") {
              if (dv.getUint32(c.start + 8) & 1) throw new Error("Unsupported stream layout (absolute offsets).");
              dv.setUint32(c.start + 12, id);
            } else if (c.type === "tfdt") t = moof[c.start + 8] === 1 ? Number(dv.getBigUint64(c.start + 12)) : dv.getUint32(c.start + 12);
          }
        }
        const data = [moof];
        for (let j = i + 1; j < bx.length && bx[j].type !== "moof"; j++) if (bx[j].type === "mdat") data.push(seg.subarray(bx[j].start, bx[j].end));
        frags.push({ t: t / timescale, id, data });
      }
    }
  };
  collect(vSegs, 1, V.timescale);
  if (A) collect(aSegs, 2, A.timescale);
  frags.sort((a, b) => a.t - b.t || a.id - b.id);
  let seq = 1;
  for (const f of frags) {
    const moof = f.data[0];
    const mfhd = mdBoxes(moof, 8, moof.length).find((b) => b.type === "mfhd");
    if (mfhd) new DataView(moof.buffer).setUint32(mfhd.start + 12, seq++);
    parts.push(...f.data);
  }
  return parts;
}

// Downloads and joins a stream. fetchBytes(url, range) -> Uint8Array, getText(url) -> string.
// onProgress(done, total); shouldStop() -> true to abort. Returns { parts, ext, mime, w, h, hasAudio }.
async function mdHlsDownload(url, io, onProgress, shouldStop) {
  const plan = await mdHlsPlan(url, io.getText);
  let done = 0;
  const grab = async (list) => {
    const out = new Array(list.length);
    let i = 0;
    const worker = async () => {
      while (i < list.length) {
        if (shouldStop && shouldStop()) throw new Error("Stopped.");
        const k = i++;
        let tries = 0;
        for (;;) {
          try { out[k] = await io.fetchBytes(list[k].uri, list[k].range); break; } catch (e) { if (++tries >= 3) throw e; await new Promise((r) => setTimeout(r, 600 * tries)); }
        }
        done++;
        if (onProgress) onProgress(done, plan.pieces);
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, list.length) }, worker));
    return out;
  };
  const initOf = async (pl) => (pl.map ? io.fetchBytes(pl.map.uri, pl.map.range) : null);
  if (!plan.fmp4) {
    if (plan.audio && plan.audio.segments.length) throw new Error("This stream keeps its sound in separate .ts pieces, which can't be joined here.");
    return { parts: await grab(plan.video.segments), ext: "ts", mime: "video/mp2t", w: plan.w, h: plan.h, hasAudio: true };
  }
  const vInit = await initOf(plan.video);
  const vSegs = await grab(plan.video.segments);
  if (!plan.audio) {
    return { parts: vInit ? [vInit, ...vSegs] : vSegs, ext: "mp4", mime: "video/mp4", w: plan.w, h: plan.h, hasAudio: null };
  }
  const aInit = await initOf(plan.audio);
  const aSegs = await grab(plan.audio.segments);
  const vFirst = vInit || vSegs[0];
  const aFirst = aInit || aSegs[0];
  const parts = mdMergeFmp4(vFirst, vInit ? vSegs : vSegs.slice(0), aFirst, aInit ? aSegs : aSegs.slice(0), plan.duration);
  return { parts, ext: "mp4", mime: "video/mp4", w: plan.w, h: plan.h, hasAudio: true };
}

if (typeof module !== "undefined" && module.exports) module.exports = { mdParseM3U8, mdHlsPlan, mdMergeFmp4, mdHlsDownload };
