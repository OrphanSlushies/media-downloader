// Media Downloader — app page.
// House rules (Glass UI kit / Watch Later Manager):
//   - bump "version" in manifest.json on every update (the header badge reads it)
//   - never use innerHTML; build UI with GlassUI.h(...)
//   - glass components only (no native <select>)
/* global GlassUI, mdScanPage, mdAutoScroll, mdPageFetch, mdUpgrades, MD_CHANGELOG, MD_BROTLI_DATA, mdFontInit, mdFontToSfnt, mdFontKind, mdFontNames */
(() => {
  "use strict";
  const { h, progress, themeSwitch, versionBadge, handleEscape, select, modal, plural } = GlassUI;
  const VERSION = chrome.runtime.getManifest().version;
  const params = new URLSearchParams(location.search);
  const TAB_ID = Number(params.get("tab")) || null;
  const OVERLAY = params.get("overlay") === "1"; // shown on top of the web page (in a frame) instead of in its own tab
  const closeOverlay = () => parent.postMessage({ md: "close" }, "*");

  // ── Settings ──
  const DEFAULTS = { folder: "site", saveAs: false, upgrade: true, minSize: 100, view: "grid", sort: "page", type: "all", shape: "any", hidePosters: true, fontFormat: "install" };
  let S = { ...DEFAULTS };
  const saveSettings = () => chrome.storage.local.set({ "md:settings": S }).catch(() => {});

  // ── State ──
  let page = { title: "", url: "", host: "" };
  let items = [];
  let shown = [];
  let cat = "all";
  let query = "";
  let limit = 400;
  let busy = false;
  let deepRunning = false;
  let lastClicked = null;
  const selected = new Set();
  let nextId = 1;

  // ── Small helpers ──
  const KNOWN = new Set(["jpg", "jpeg", "jpe", "jfif", "png", "gif", "webp", "avif", "svg", "ico", "bmp", "tif", "tiff", "heic",
    "mp4", "webm", "mov", "m4v", "ogv", "mkv", "m3u8", "mpd"]);
  const normExt = (e) => ({ jpeg: "jpg", jpe: "jpg", jfif: "jpg", tiff: "tif" }[e] || e);
  const MIME_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif", "image/svg+xml": "svg",
    "image/x-icon": "ico", "image/vnd.microsoft.icon": "ico", "image/bmp": "bmp", "video/mp4": "mp4", "video/webm": "webm" };
  function extOf(url) {
    if (!url) return "";
    if (url.startsWith("data:")) { const m = url.match(/^data:([^;,]+)/); return (m && MIME_EXT[m[1].toLowerCase()]) || ""; }
    try {
      const x = new URL(url);
      const m = x.pathname.match(/\.([a-z0-9]{2,5})$/i);
      if (m && KNOWN.has(m[1].toLowerCase())) return normExt(m[1].toLowerCase());
      const f = (x.searchParams.get("format") || x.searchParams.get("fm") || "").toLowerCase();
      if (KNOWN.has(f)) return normExt(f);
    } catch (e) { /* not a URL */ }
    return "";
  }
  const GENERIC = /^(maxresdefault|hqdefault|mqdefault|sddefault|default|hq\d+|image|img|photo|picture|original|orig|large|full|index|download|file|media|thumb|thumbnail|\d{1,4})$/i;
  const slug = (s) => String(s || "").replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 80);
  function nameOf(it) {
    const ext = extOf(it.url);
    if (it.kind === "video" && it.tweet) return `X-${slug(it.tweetUser || "post")}-${it.tweet}.mp4`;
    if (it.kind === "video" && /^(m3u8|mpd)$/.test(ext)) return `${slug(page.host.replace(/^www\./, "")) || "page"}-video.mp4`;
    if (it.url.startsWith("blob:")) return `streamed-video-${slug(page.host.replace(/^www\./, "")) || "page"}`;
    if (it.url.startsWith("data:")) return `${it.cat === "logo" ? "logo" : "image"}-${slug(page.host.replace(/^www\./, "")) || "page"}${ext ? "." + ext : ""}`;
    let base = "file";
    try {
      const x = new URL(it.url);
      const segs = x.pathname.split("/").filter(Boolean);
      const dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
      base = dec(segs.pop() || x.hostname);
      if (GENERIC.test(base.replace(/\.[^.]+$/, "")) && segs.length) base = dec(segs.pop()) + "-" + base;
    } catch (e) { /* keep "file" */ }
    base = base.replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_").replace(/^\.+/, "").slice(-140) || "file";
    if (ext && !new RegExp("\\." + ext + "$", "i").test(base)) {
      if (!(ext === "jpg" && /\.jpe?g$/i.test(base))) base = base.replace(/\.(jpe?g|jfif|png|gif|webp|avif)$/i, "") + "." + ext;
    }
    return base;
  }
  const hasExt = (n) => /\.[a-z0-9]{2,5}$/i.test(n);
  const hostOf = (u) => { if (u.startsWith("data:")) return "inline"; try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  const fmtDur = (s) => { if (!s || !isFinite(s)) return ""; s = Math.round(s); const m = Math.floor(s / 60); return `${Math.floor(m / 60) ? Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") : m}:${String(s % 60).padStart(2, "0")}`; };
  const CAT_LABEL = { image: "Image", thumb: "Thumbnail", logo: "Logo / icon", video: "Video" };
  const RANK = { logo: 3, image: 2, thumb: 1, video: 0 };
  const typeLabel = (it) => (extOf(it.url) || (it.kind === "video" ? "video" : "img")).toUpperCase();
  const pixels = (it) => (it.w || 0) * (it.h || 0);

  // ── UI skeleton ──
  const panel = h("div", { class: "panel full" + (OVERLAY ? " ov" : "") });
  if (OVERLAY) document.documentElement.classList.add("md-ov");
  const prog = progress();
  const msg = h("span", { class: "msg" }, "Scanning…");
  const countPill = h("span", { class: "count" }, "0 items");
  const siteChip = h("span", { class: "priv site", title: "" });

  const catEls = {};
  const mkPl = (key, ic, label) => {
    const n = h("span", { class: "n" });
    const el = h("div", { class: "pl", onclick: () => { cat = key; limit = 400; render(); } }, h("span", { class: "ic" }, ic), h("span", { class: "nm" }, label), n);
    catEls[key] = { el, n };
    return el;
  };
  const pageNote = h("div", { class: "note" });
  const aside = h("aside", { class: "pls" },
    h("div", { class: "list2" },
      h("div", { class: "sec" }, "Media"),
      mkPl("all", "▦", "All media"),
      mkPl("image", "🖼", "Images"),
      mkPl("thumb", "🎞", "Thumbnails"),
      mkPl("logo", "✦", "Logos & icons"),
      mkPl("video", "▶", "Videos"),
      h("div", { class: "sec" }, "More"),
      mkPl("selected", "✓", "Selected"),
      mkPl("fonts", "Aa", "Fonts"),
      mkPl("small", "·", "Small images")),
    pageNote);

  const search = h("input", { type: "search", placeholder: "Search by file name, alt text or link…", oninput: () => { query = search.value.trim().toLowerCase(); limit = 400; render(); } });
  const typeSel = select([["all", "All types"], ["JPG", "JPG"], ["PNG", "PNG"], ["WEBP", "WebP"], ["GIF", "GIF"], ["SVG", "SVG"], ["AVIF", "AVIF"],
    ["ICO", "ICO"], ["MP4", "MP4"], ["WEBM", "WebM"], ["M3U8", "HLS stream"], ["other", "Other"]], S.type, (v) => { S.type = v; saveSettings(); render(); });
  const sizeSel = select([[0, "Any size"], [50, "50 px and up"], [100, "100 px and up"], [200, "200 px and up"], [400, "400 px and up"], [800, "800 px and up"], [1200, "1200 px and up"]],
    S.minSize, (v) => { S.minSize = v; saveSettings(); render(); });
  sizeSel.title = "Images smaller than this (on their longest side) move to “Small images”. Logos always stay.";
  const shapeSel = select([["any", "Any shape"], ["portrait", "Portrait (phone)"], ["landscape", "Landscape"], ["square", "Square"]],
    S.shape, (v) => { S.shape = v; saveSettings(); render(); });
  shapeSel.title = "Portrait is handy for phone wallpapers";
  const sortSel = select([["page", "Page order"], ["big", "Largest first"], ["small", "Smallest first"], ["name", "Name A–Z"], ["type", "Type"]],
    S.sort, (v) => { S.sort = v; saveSettings(); render(); });
  const PANGRAM = "The quick brown fox jumps over the lazy dog";
  const fontFmtSel = select([["install", "Save as installable .ttf / .otf"], ["original", "Save the original web files"]], S.fontFormat,
    (v) => { S.fontFormat = v; saveSettings(); render(); });
  fontFmtSel.title = "Websites use WOFF/WOFF2 files, which computers can't install. Installable converts them to TrueType/OpenType.";
  const previewInput = h("input", { type: "text", class: "fprev-in", placeholder: "Type your own preview text…", oninput: () => render() });
  const viewChips = h("div", { class: "chips", title: "Layout" },
    [["grid", "▦ Grid"], ["list", "☰ List"]].map(([k, l]) => h("button", { class: "chip", "data-k": k, onclick: () => { S.view = k; saveSettings(); render(); } }, l)));

  const selAll = h("input", { type: "checkbox", title: "Select everything shown", onclick: () => {
    const all = shown.filter(canSave);
    const every = all.length && all.every((it) => selected.has(it.id));
    for (const it of all) every ? selected.delete(it.id) : selected.add(it.id);
    render();
  } });
  const info = h("span", { class: "info" });
  const copyBtn = h("button", { onclick: copyLinks, title: "Copy the links of the selected items (or of everything shown)" }, "⧉ Copy links");
  const clearBtn = h("button", { onclick: () => { selected.clear(); render(); } }, "Clear selection");
  const dlBtn = h("button", { class: "primary", onclick: downloadClicked }, "⬇ Download");
  const grid = h("div", { class: "list grid" });

  const main = h("main", null,
    h("div", { class: "filters" }, search, typeSel, sizeSel, shapeSel, sortSel, viewChips, previewInput, fontFmtSel),
    h("div", { class: "bar" }, h("label", { class: "inline", style: "margin:0" }, selAll), info, h("span", { class: "sp" }), copyBtn, clearBtn, dlBtn),
    grid);

  const rescanBtn = h("button", { onclick: () => scan(), title: "Scan the page again" }, "↻ Rescan");
  const deepBtn = h("button", { onclick: deepScan, title: "Scroll through the whole page so lazy-loaded images and videos load, then scan" }, "⇣ Deep scan");
  const gearBtn = h("button", { class: "icon", title: "Settings", onclick: openSettings }, "⚙");

  // ── Update bar (Firefox auto-update from GitHub; background.js sets md:pendingUpdate) ──
  const updVer = h("b");
  const updBtn = h("button", { class: "primary", type: "button", onclick: () => {
    updBtn.disabled = true; updBtn.textContent = "Installing…";
    chrome.runtime.sendMessage({ type: "md:installUpdate" }).catch(() => {});
    if (OVERLAY) setTimeout(closeOverlay, 300); // the app restarts; click the icon again to reopen it
  } }, "Install update");
  const updLater = h("button", { type: "button", onclick: async () => {
    const r = await chrome.storage.local.get("md:pendingUpdate");
    if (r["md:pendingUpdate"]) sessionStorage.setItem("md-upd-later-" + r["md:pendingUpdate"], "1");
    updBar.hidden = true;
  } }, "Later");
  const updBar = h("div", { class: "update-bar", role: "status", hidden: true },
    h("span", null, "🎉 Media Downloader ", updVer, " is ready to install."),
    h("span", { class: "update-actions" }, updLater, updBtn));
  const showUpdate = (v) => {
    updVer.textContent = v && v !== "new" ? v : "";
    updBar.hidden = !(v && v !== VERSION && !sessionStorage.getItem("md-upd-later-" + v));
  };
  chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch["md:pendingUpdate"]) showUpdate(ch["md:pendingUpdate"].newValue); });
  chrome.storage.local.get("md:pendingUpdate").then((r) => showUpdate(r["md:pendingUpdate"])).catch(() => {});

  panel.append(
    h("header", null,
      h("span", { class: "logo-mark" }, "⬇"),
      h("h1", null, "Media Downloader"), versionBadge(VERSION), countPill, siteChip, h("span", { class: "sp" }),
      rescanBtn, deepBtn, gearBtn, themeSwitch(panel, { key: "md:theme" }),
      OVERLAY ? h("button", { class: "icon close", title: "Close (Esc)", onclick: closeOverlay }, "✕") : null),
    updBar,
    prog.el,
    h("div", { class: "body" }, aside, main),
    h("footer", null, msg));
  document.body.append(OVERLAY ? "" : h("div", { class: "gl-bg" }), panel);

  const setMsg = (t, err) => { msg.textContent = t; msg.classList.toggle("err", !!err); };
  const setBusy = (b) => { busy = b; for (const x of [rescanBtn, deepBtn, dlBtn]) x.disabled = b; };

  // ── Building the item list ──
  const isStreamUrl = (u) => u.startsWith("blob:") ? "blob" : /\.m3u8(\?|#|$)/i.test(u) ? "hls" : /\.mpd(\?|#|$)/i.test(u) ? "dash" : null;
  // Best playable file among a video's links: a real file beats a playlist, which beats a blob stream.
  function pickVideoUrl(it) {
    const files = it.cands.filter((u) => !isStreamUrl(u) && !mdIsAudioOnly(u));
    const url = files.find((u) => !mdIsPictureOnly(u)) || files[0] || it.cands.find((u) => isStreamUrl(u) !== "blob") || it.cands[0];
    it.url = url;
    it.stream = isStreamUrl(url);
  }
  function makeItem(raw) {
    const cands = raw.cands.filter((u) => /^(https?:|data:|blob:)/i.test(u));
    if (!cands.length) return null;
    if (raw.kind === "video") {
      if (cands.every(mdIsAudioOnly)) return null; // sound track on its own, not a video
      const it = { id: nextId++, kind: "video", cat: "video", cands, url: "", preview: null, poster: raw.poster, w: raw.vw || 0, h: raw.vh || 0,
        dur: raw.dur || 0, alt: raw.alt || "", order: raw.order, src: raw.kind, frame: raw.frame, tweet: raw.tweet || null, tweetUser: raw.tweetUser || null };
      pickVideoUrl(it);
      return it;
    }
    const cat = raw.logo ? "logo" : (raw.thumb || raw.kind === "poster") ? "thumb" : (raw.kind === "meta-img" ? "thumb" : "image");
    const preview = raw.preview || cands[cands.length - 1];
    return { id: nextId++, kind: "image", cat, cands, url: cands[0], preview, w: raw.nw || raw.rw || 0, h: raw.nh || raw.rh || 0,
      pageW: raw.nw || 0, pageH: raw.nh || 0, guess: !raw.nw, alt: raw.alt || "", order: raw.order, src: raw.kind, frame: raw.frame };
  }
  const keyOf = (u) => u.replace(/#.*$/, "");
  // Every key an item can be recognised by: the same picture at another size, or the same video at another resolution.
  function keysOf(it) {
    if (it.kind === "video") {
      const keys = it.cands.filter((u) => !u.startsWith("blob:")).map((u) => "v|" + mdVideoKey(u)).concat(it.cands.filter((u) => u.startsWith("blob:")).map((u) => "b|" + u));
      const mid = mdXMediaId(it.poster); // X: the poster carries the same id as the video's playlist and files
      if (mid) keys.push("v|x-video:" + mid);
      return keys;
    }
    return it.cands.map((u) => "i|" + mdImageKey(keyOf(u)));
  }
  function addAll(rawList) {
    const map = new Map();
    const out = [];
    for (const raw of rawList) {
      const it = makeItem(raw);
      if (!it) continue;
      const keys = keysOf(it);
      const prev = keys.map((k) => map.get(k)).find(Boolean);
      if (prev) { merge(prev, it); for (const k of keysOf(prev)) map.set(k, prev); continue; }
      for (const k of keys) map.set(k, it);
      out.push(it);
    }
    return out;
  }
  function merge(a, b) {
    if (RANK[b.cat] > RANK[a.cat]) a.cat = b.cat;
    a.order = Math.min(a.order, b.order);
    a.cands = [...new Set([...b.cands.filter((u) => !a.cands.includes(u)), ...a.cands])];
    if (!a.alt) a.alt = b.alt;
    if (!a.poster && b.poster) a.poster = b.poster;
    if (b.pageW > (a.pageW || 0)) { a.pageW = b.pageW; a.pageH = b.pageH; a.preview = b.preview || a.preview; }
    if (a.kind === "image" && b.w * b.h > a.w * a.h) { a.w = b.w; a.h = b.h; }
    if (a.kind === "video") {
      if (b.w * b.h > a.w * a.h) { a.w = b.w; a.h = b.h; }
      a.dur = a.dur || b.dur;
      if (!a.tweet && b.tweet) { a.tweet = b.tweet; a.tweetUser = b.tweetUser; }
      pickVideoUrl(a);
    }
  }

  // ── Finding the real (largest) size ──
  const probes = new Map();
  function probeImg(url) {
    if (probes.has(url)) return probes.get(url);
    const p = new Promise((resolve) => {
      const img = new Image();
      let done = false;
      const fin = (ok) => {
        if (done) return;
        done = true;
        clearInterval(poll); clearTimeout(timer);
        const r = { ok, w: ok ? img.naturalWidth : 0, h: ok ? img.naturalHeight : 0 };
        img.onload = img.onerror = null;
        img.src = ""; // we only needed the size; stop downloading the rest
        resolve(r);
      };
      img.onload = () => fin(true);
      img.onerror = () => fin(false);
      const poll = setInterval(() => { if (img.naturalWidth > 0) fin(true); }, 60); // size is known before the file finishes
      const timer = setTimeout(() => fin(img.naturalWidth > 0), 20000);
      img.src = url;
    });
    probes.set(url, p);
    return p;
  }
  function probeVideo(url) {
    if (probes.has(url)) return probes.get(url);
    const p = new Promise((resolve) => {
      const v = document.createElement("video");
      let done = false;
      const fin = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        const r = { ok, w: v.videoWidth, h: v.videoHeight, dur: isFinite(v.duration) ? v.duration : 0 };
        v.removeAttribute("src"); v.load();
        resolve(r);
      };
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => fin(true);
      v.onerror = () => fin(false);
      const timer = setTimeout(() => fin(false), 15000);
      v.src = url;
    });
    probes.set(url, p);
    return p;
  }
  async function findBest(it) {
    if (it.kind === "video") {
      if (it.tweet && !it.xChecked) await xResolve(it); // X: swap the stream for X's own MP4 files once access is allowed
      // Try every resolution we know of and keep the biggest one that plays. A version with sound
      // beats a bigger picture-only file (Reddit stores sound separately in its DASH_ files).
      let list = it.cands.filter((u) => !isStreamUrl(u) && !mdIsAudioOnly(u));
      for (const c of it.cands) list.push(...mdVideoUpgrades(c));
      list = [...new Set(list)].slice(0, 14);
      let best = null;
      for (const u of list) {
        const r = await probeVideo(u);
        if (!r.ok || !r.w) continue;
        const sound = !mdIsPictureOnly(u);
        const score = r.w * r.h * (sound ? 4 : 1);
        if (!best || score > best.score) best = { u, w: r.w, h: r.h, dur: r.dur, score, sound };
      }
      if (best) { it.url = best.u; it.stream = null; it.w = best.w; it.h = best.h; it.dur = best.dur || it.dur; it.noSound = !best.sound; it.failed = false; }
      else if (!it.stream) it.failed = true;
      it.name = nameOf(it);
      return;
    }
    let list = [...it.cands];
    const tiny = it.w && Math.max(it.w, it.h) < 40 && it.cat !== "logo";
    if (S.upgrade && !tiny) for (const c of it.cands.slice(0, 8)) list.push(...mdUpgrades(c));
    list = [...new Set(list)].slice(0, 16);
    let best = null;
    for (const u of list) {
      const r = await probeImg(u);
      if (!r.ok) continue;
      const area = r.w * r.h;
      if (!best || area > best.area) best = { u, w: r.w, h: r.h, area };
    }
    if (best) {
      it.url = best.u;
      if (best.w) { it.w = best.w; it.h = best.h; it.guess = false; } else it.vector = true;
      it.upgraded = !!(best.u !== it.preview && it.pageW && best.area > it.pageW * it.pageH * 1.05);
      it.failed = false;
    } else it.failed = true;
    it.name = nameOf(it);
  }
  // After sizes are known: fold together anything that turned out to be the same file or picture.
  function removeDuplicates() {
    const seen = new Map();
    const live = items.filter((it) => !it.dup);
    const fold = (keep, drop) => {
      if (RANK[drop.cat] > RANK[keep.cat]) keep.cat = drop.cat;
      keep.order = Math.min(keep.order, drop.order);
      if (!keep.alt) keep.alt = drop.alt;
      if (!keep.poster) keep.poster = drop.poster;
      drop.dup = true;
      if (selected.delete(drop.id)) selected.add(keep.id);
    };
    for (const it of live) {
      const k = it.kind === "video" ? (it.stream === "blob" ? "b|" + it.url : "v|" + mdVideoKey(it.url)) : "i|" + mdImageKey(keyOf(it.url));
      const prev = seen.get(k);
      if (!prev) { seen.set(k, it); continue; }
      const keep = (prev.stream && !it.stream) || (!it.stream === !prev.stream && pixels(it) > pixels(prev)) ? it : prev;
      fold(keep, keep === it ? prev : it);
      seen.set(k, keep);
    }
    // A streamed player is usually the same video as a downloadable file we found: match them by length.
    const files = live.filter((it) => it.kind === "video" && !it.dup && !it.stream && it.dur);
    for (const it of live) {
      if (it.dup || it.kind !== "video" || it.stream !== "blob" || !it.dur || it.tweet) continue; // X posts have a better route
      const twin = files.find((f) => Math.abs(f.dur - it.dur) < 1.5);
      if (twin) fold(twin, it);
    }
  }
  async function pool(list, n, fn, onEach) {
    let i = 0;
    let done = 0;
    const worker = async () => {
      while (i < list.length && !prog.stopRequested) {
        const x = list[i++];
        try { await fn(x); } catch (e) { /* keep going */ }
        done++;
        if (onEach) onEach(done);
      }
    };
    await Promise.all(Array.from({ length: Math.min(n, list.length) }, worker));
    return done;
  }

  // ── Scanning ──
  function friendlyError(e) {
    const m = String((e && e.message) || e);
    if (/chrome:\/\/|chrome-extension|webstore|extensions gallery|cannot be scripted|edge:\/\//i.test(m)) return "Chrome doesn't let extensions read this kind of page (browser pages and the Chrome Web Store).";
    if (/permission|Cannot access/i.test(m)) return "Media Downloader can't see the page anymore (it was reloaded, changed or closed). Go back to the page and click the Media Downloader icon again.";
    if (/No tab with id/i.test(m)) return "That tab was closed. Open the page and click the Media Downloader icon again.";
    return m;
  }

  async function scan() {
    if (!TAB_ID) { setMsg("Open a web page, then click the Media Downloader icon in the toolbar."); render(); return; }
    if (busy) return;
    setBusy(true);
    const keepSel = new Set(items.filter((it) => selected.has(it.id)).map((it) => it.url));
    prog.start("Scanning the page…", { max: null, stoppable: false });
    setMsg("Scanning the page…");
    let results;
    try {
      results = await chrome.scripting.executeScript({ target: { tabId: TAB_ID, allFrames: true }, func: mdScanPage });
    } catch (e) {
      try { results = await chrome.scripting.executeScript({ target: { tabId: TAB_ID }, func: mdScanPage }); } catch (e2) {
        prog.done(); setBusy(false); items = []; setMsg(friendlyError(e2), true); render(); return;
      }
    }
    const raws = [];
    const fontRaw = [];
    let frames = 0;
    for (const r of results || []) {
      const d = r && r.result;
      if (!d) continue;
      frames++;
      if (r.frameId === 0 || d.top) page = { title: d.title, url: d.url, host: d.host };
      for (const x of d.items) { x.frame = r.frameId; raws.push(x); }
      if (d.fonts) fontRaw.push(d.fonts);
    }
    document.title = (page.title ? page.title + " – " : "") + "Media Downloader";
    siteChip.textContent = page.host || "";
    siteChip.title = page.title + "\n" + page.url;
    pageNote.replaceChildren(h("div", null, h("b", null, page.title || page.host), h("br"), h("span", { class: "muted" }, page.host),
      frames > 1 ? h("div", { class: "muted" }, `Includes ${plural(frames - 1, "embedded frame")}`) : null));

    selected.clear();
    const orphanFonts = buildFonts(fontRaw);
    resolveHiddenFonts(false); // only if access to those servers was allowed before
    items = addAll(raws);
    for (const it of items) { it.name = nameOf(it); if (keepSel.has(it.url)) selected.add(it.id); }
    render();

    // Look for the original (largest) version of each image and read real sizes.
    prog.start("Finding original quality…", { max: items.length });
    let lastPaint = 0;
    await pool(items, 6, findBest, (d) => {
      prog.update(d, items.length);
      if (Date.now() - lastPaint > 400) { lastPaint = Date.now(); render(); }
    });
    const stopped = prog.stopRequested;
    identifyFontFiles(orphanFonts); // in the background: name font files that had no readable @font-face rule
    items = items.filter((it) => !(it.failed && it.src === "icon")); // e.g. a /favicon.ico guess that doesn't exist
    removeDuplicates();
    prog.done();
    setBusy(false);
    render();
    computePosters();
    const vis = items.filter((it) => !it.dup && !isVideoPoster(it));
    const small = vis.filter(isSmall).length;
    const up = vis.filter((it) => it.upgraded).length;
    setMsg(`Found ${plural(vis.length - small, "item")} on ${page.host || "the page"}` + (small ? ` (plus ${small} small)` : "") +
      (up ? ` · ${plural(up, "image")} upgraded to a larger original` : "") +
      (stopped ? " · size check stopped early, some sizes are estimates" : "") + ".");
  }

  async function deepScan() {
    if (!TAB_ID || busy) return;
    setBusy(true);
    if (OVERLAY) { // the page is right behind us, so scroll it in place
      prog.start("Scrolling the page to load everything…", { max: null });
      const stopper = setInterval(() => {
        if (prog.stopRequested) { clearInterval(stopper); chrome.scripting.executeScript({ target: { tabId: TAB_ID }, func: () => { window.__mdStop = true; } }).catch(() => {}); }
      }, 200);
      let res = null;
      deepRunning = true;
      try { [{ result: res }] = await chrome.scripting.executeScript({ target: { tabId: TAB_ID }, func: mdAutoScroll, args: [true] }); } catch (e) { setMsg(friendlyError(e), true); }
      deepRunning = false;
      clearInterval(stopper);
      prog.done();
      setBusy(false);
      await scan();
      if (res && res.stopped) setMsg(msg.textContent + " Deep scan was stopped early.");
      return;
    }
    let me = null;
    try {
      me = await chrome.tabs.getCurrent();
      const t = await chrome.tabs.get(TAB_ID);
      await chrome.tabs.update(TAB_ID, { active: true });
      await chrome.windows.update(t.windowId, { focused: true });
    } catch (e) { setBusy(false); setMsg(friendlyError(e), true); return; }
    prog.start("Scrolling the page to load everything… (press Esc on the page to stop)", { max: null, stoppable: false });
    let res = null;
    try { [{ result: res }] = await chrome.scripting.executeScript({ target: { tabId: TAB_ID }, func: mdAutoScroll }); } catch (e) { setMsg(friendlyError(e), true); }
    try { if (me) await chrome.tabs.update(me.id, { active: true }); } catch (e) { /* app tab gone */ }
    prog.done();
    setBusy(false);
    await scan();
    if (res && res.stopped) setMsg(msg.textContent + " Deep scan was stopped early.");
  }

  // ── Filtering & sorting ──
  const isSmall = (it) => it.kind === "image" && it.cat !== "logo" && !it.vector && it.w > 0 && (Math.max(it.w, it.h) < S.minSize || Math.max(it.w, it.h) <= 2);
  function typeMatch(it) {
    if (S.type === "all") return true;
    const t = typeLabel(it);
    if (S.type === "other") return !["JPG", "PNG", "WEBP", "GIF", "SVG", "AVIF", "ICO", "MP4", "WEBM", "M3U8"].includes(t);
    return t === S.type;
  }
  // Thumbnails of videos that can be downloaded are hidden (the video tile already shows them).
  let posterSet = new Set();
  function computePosters() {
    posterSet = new Set();
    if (!S.hidePosters) return;
    for (const it of items) {
      if (it.dup || it.kind !== "video" || !it.poster || !canSave(it)) continue;
      posterSet.add(mdImageKey(keyOf(it.poster)));
      const mid = mdXMediaId(it.poster);
      if (mid) posterSet.add("x:" + mid);
    }
  }
  function imageKeys(it) {
    if (it._ikFor !== it.url) {
      it._ikFor = it.url;
      const us = [it.url, ...it.cands];
      it._ik = [...new Set(us.map((u) => mdImageKey(keyOf(u))).concat(us.map(mdXMediaId).filter(Boolean).map((m) => "x:" + m)))];
    }
    return it._ik;
  }
  const isVideoPoster = (it) => it.kind === "image" && posterSet.size > 0 && imageKeys(it).some((k) => posterSet.has(k));
  function visible() {
    computePosters();
    const list = items.filter((it) => {
      if (it.dup) return false;
      if (cat !== "selected" && isVideoPoster(it)) return false;
      if (cat === "selected") { if (!selected.has(it.id)) return false; } else if (cat === "small") { if (!isSmall(it)) return false; } else {
        if (isSmall(it)) return false;
        if (cat !== "all" && it.cat !== cat) return false;
      }
      if (!typeMatch(it)) return false;
      if (S.shape !== "any") {
        if (!it.w || !it.h) return false;
        const r = it.h / it.w;
        if (S.shape === "portrait" ? r < 1.1 : S.shape === "landscape" ? r > 1 / 1.1 : r >= 1.1 || r <= 1 / 1.1) return false;
      }
      if (query && !(it.name + " " + it.alt + " " + it.url.slice(0, 500)).toLowerCase().includes(query)) return false;
      return true;
    });
    const by = {
      page: (a, b) => a.order - b.order,
      big: (a, b) => pixels(b) - pixels(a) || a.order - b.order,
      small: (a, b) => pixels(a) - pixels(b) || a.order - b.order,
      name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      type: (a, b) => typeLabel(a).localeCompare(typeLabel(b)) || a.order - b.order,
    }[S.sort];
    return list.sort(by);
  }

  // ── Tiles ──
  const lazyVideos = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) { const v = e.target; if (!v.src && v.dataset.src) v.src = v.dataset.src + "#t=0.5"; lazyVideos.unobserve(v); }
  }, { root: grid, rootMargin: "300px" });

  function placeholder(text) { return h("div", { class: "ph" }, text); }
  function previewEl(it) {
    if (it.kind === "video") {
      const wrap = [];
      if (it.poster) wrap.push(h("img", { src: it.poster, loading: "lazy", alt: "", onerror: (e) => e.target.replaceWith(placeholder("▶")) }));
      else if (!it.stream) { const v = h("video", { muted: true, preload: "metadata", playsInline: true }); v.dataset.src = it.url; lazyVideos.observe(v); wrap.push(v); }
      else wrap.push(placeholder("▶"));
      wrap.push(h("span", { class: "play" }, "▶"));
      return wrap;
    }
    const img = h("img", { src: it.preview || it.url, loading: "lazy", decoding: "async", alt: it.alt || "" });
    img.onerror = () => {
      if (img.src !== it.url && it.url) { img.src = it.url; return; }
      img.onerror = null;
      img.replaceWith(placeholder("Preview blocked by the site"));
    };
    return [img];
  }
  function tile(it) {
    if (it._t) return it._t;
    const ck = h("input", { type: "checkbox", class: "ck", title: "Select", onclick: (e) => { e.stopPropagation(); toggle(it, e.shiftKey); } });
    const pv = h("div", { class: "pv checker", title: "Preview", onclick: () => openViewer(it) }, previewEl(it));
    const tags = h("div", { class: "tags" });
    const dim = h("span", { class: "dim" });
    const nm = h("div", { class: "nm" });
    const sub = h("div", { class: "sub" });
    const dl = h("button", { class: "icon", title: "Download", onclick: (e) => { e.stopPropagation(); downloadItems([it]); } }, "⬇");
    const el = h("div", { class: "tile", onclick: (e) => { if (!e.target.closest("button, .pv, input")) toggle(it, e.shiftKey); } },
      ck, pv, tags,
      h("div", { class: "info" },
        h("div", { class: "txt" }, nm, h("div", { class: "sub2" }, dim, sub)),
        h("div", { class: "acts" },
          h("button", { class: "icon", title: "Copy link", onclick: (e) => { e.stopPropagation(); copyOne(it); } }, "⧉"),
          h("button", { class: "icon", title: "Open the file in a new tab", onclick: (e) => { e.stopPropagation(); openUrl(it.url); } }, "↗"),
          dl)));
    it._t = { el, ck, tags, dim, nm, sub, dl };
    return it._t;
  }
  function tag(text, cls, title) { return h("span", { class: "tag " + (cls || ""), title: title || "" }, text); }
  function updateTile(it) {
    const t = tile(it);
    const sel = selected.has(it.id);
    t.ck.checked = sel;
    t.ck.disabled = !canSave(it);
    t.el.classList.toggle("sel", sel);
    const tg = [tag(typeLabel(it))];
    if (it.upgraded) tg.push(tag("Original ↑", "up", `Larger than the copy shown on the page (${it.pageW}×${it.pageH})`));
    if (it.cat === "logo") tg.push(tag("Logo", "lg"));
    if (it.noSound) tg.push(tag("No sound", "st", "The site only offers this video's picture as one file (its sound is kept separately), so the download is silent."));
    if (it.stream && canSave(it)) tg.push(it.tweet ? tag("X video", "hl", "Download gets this video's MP4 file from X") : tag("HLS", "hl", "Saved by downloading the stream's pieces and joining them into one file"));
    else if (it.stream) tg.push(tag("Stream", "st", it.stream === "blob" ? "The player streams this video in pieces and doesn't say where from, so it can't be saved." : "This stream format (" + it.stream.toUpperCase() + ") can't be saved here. Copy its link to use with a stream downloader."));
    t.tags.replaceChildren(...tg);
    const size = it.w && it.h ? `${it.w}×${it.h}` : it.vector ? "Vector" : it.failed ? "Unknown size" : "…";
    t.dim.textContent = it.kind === "video" ? [fmtDur(it.dur), it.w ? `${it.w}×${it.h}` : ""].filter(Boolean).join(" · ") || (it.stream ? "Streamed" : "Video") : (it.guess && it.w ? "~" : "") + size;
    t.nm.textContent = it.name;
    t.nm.title = it.alt ? `${it.name}\n${it.alt}` : it.name;
    t.sub.textContent = hostOf(it.url);
    t.dl.disabled = !canSave(it);
    t.dl.title = !canSave(it) ? "Streamed video: can't be saved as a file" : "Download " + (it.w ? `(${it.w}×${it.h})` : "");
  }

  // ── Render ──
  let rq = false;
  function render() { if (rq) return; rq = true; requestAnimationFrame(() => { rq = false; paint(); }); }
  function paint() {
    const fontsView = cat === "fonts";
    for (const x of [typeSel, sizeSel, shapeSel, sortSel, viewChips, selAll.parentNode, copyBtn]) x.style.display = fontsView ? "none" : "";
    for (const x of [previewInput, fontFmtSel]) x.style.display = fontsView ? "" : "none";
    search.placeholder = fontsView ? "Search fonts by name…" : "Search by file name, alt text or link…";
    if (fontsView) { paintFonts(); return; }
    shown = visible();
    grid.className = "list " + (S.view === "grid" ? "grid" : "lst");
    for (const b of viewChips.children) b.classList.toggle("on", b.getAttribute("data-k") === S.view);
    const frag = document.createDocumentFragment();
    for (const it of shown.slice(0, limit)) { updateTile(it); frag.append(it._t.el); }
    if (shown.length > limit) frag.append(h("button", { class: "more", onclick: () => { limit += 400; render(); } }, `Show ${Math.min(400, shown.length - limit)} more (${(shown.length - limit).toLocaleString()} left)`));
    if (!shown.length) frag.append(h("div", { class: "empty" }, emptyText()));
    grid.replaceChildren(frag);

    // sidebar
    const live = items.filter((it) => !it.dup && !isVideoPoster(it));
    const big = live.filter((it) => !isSmall(it));
    const counts = { all: big.length, image: 0, thumb: 0, logo: 0, video: 0, selected: selected.size, small: live.length - big.length };
    for (const it of big) counts[it.cat]++;
    counts.fonts = fontList().length;
    for (const [k, o] of Object.entries(catEls)) { o.el.classList.toggle("on", k === cat); o.n.textContent = counts[k] ? counts[k].toLocaleString() : ""; }
    countPill.textContent = plural(big.length, "item");

    // action bar
    const selectable = shown.filter(canSave);
    const nSelShown = selectable.filter((it) => selected.has(it.id)).length;
    selAll.checked = selectable.length > 0 && nSelShown === selectable.length;
    selAll.indeterminate = nSelShown > 0 && nSelShown < selectable.length;
    info.textContent = `Showing ${shown.length.toLocaleString()}` + (selected.size ? ` · ${selected.size.toLocaleString()} selected` : "");
    clearBtn.style.display = selected.size ? "" : "none";
    dlBtn.textContent = selected.size ? `⬇ Download selected (${selected.size.toLocaleString()})` : `⬇ Download all shown (${selectable.length.toLocaleString()})`;
    dlBtn.disabled = busy || !(selected.size || selectable.length);
  }
  function emptyText() {
    if (!TAB_ID) return "Open a web page and click the Media Downloader icon in the toolbar.";
    if (busy) return "Scanning…";
    if (!items.length) return "Nothing found yet. Try ↻ Rescan, or ⇣ Deep scan for pages that load images as you scroll.";
    if (query || S.type !== "all" || S.shape !== "any") return "Nothing matches these filters.";
    if (cat === "selected") return "Nothing selected. Tick the box on any item.";
    if (cat === "small") return "No small images (or the size filter is set to Any size).";
    return "Nothing here. Check “Small images”, or lower the size filter.";
  }

  // ── Fonts ──
  // Families come from the page's @font-face rules (with their files), from the fonts its text uses
  // (system fonts like Arial have no file), and from font files whose rule we couldn't read
  // (named by reading the font file itself).
  let fontFams = new Map();
  let fontSeq = 1;
  const GENERIC_FAMS = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|inherit|initial|unset|revert|-apple-system|blinkmacsystemfont|apple color emoji|segoe ui emoji|segoe ui symbol|noto color emoji)$/i;
  const ICON_FAMS = /icon|awesome|glyph|symbol|material|feather|ionicons|dashicons|fontello|icomoon|codicon|remixicon|lucide|bootstrap-icons/i;
  const WEIGHT_NAMES = { 100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };
  const splitStack = (st) => st.split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const normWeight = (w) => { w = String(w || "400").trim().toLowerCase(); if (w === "normal") return "400"; if (w === "bold") return "700"; return w.replace(/\s+/g, " "); };
  function styleName(face) {
    const ital = /italic|oblique/i.test(face.style || "");
    if (/\s/.test(face.weight)) return "Variable" + (ital ? " Italic" : "");
    const n = WEIGHT_NAMES[Math.round(+face.weight / 100) * 100] || face.weight;
    return ital ? (n === "Regular" ? "Italic" : n + " Italic") : n;
  }
  const fontFileExt = (face) => {
    const m = face.url.split(/[?#]/)[0].match(/\.(woff2|woff|ttf|otf)$/i);
    if (m) return m[1].toLowerCase();
    return { woff2: "woff2", woff: "woff", truetype: "ttf", opentype: "otf" }[face.format] || "woff2";
  };
  function rangeHas(range, cp) {
    if (!range) return true;
    return range.split(",").some((t) => {
      const m = t.trim().match(/^u\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i);
      if (!m) return false;
      const lo = parseInt(m[1].replace(/\?/g, "0"), 16);
      const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "f"), 16);
      return cp >= lo && cp <= hi;
    });
  }
  function parseSrc(src, base) {
    const out = [];
    const re = /url\(\s*(['"]?)(.*?)\1\s*\)\s*(?:format\(\s*['"]?([\w-]+)['"]?\s*\))?/g;
    let m;
    while ((m = re.exec(src))) { try { out.push({ url: new URL(m[2], base).href, format: (m[3] || "").toLowerCase() }); } catch (e) { /* bad url */ } }
    return out;
  }
  function famFor(name) {
    const k = name.toLowerCase();
    if (!fontFams.has(k)) fontFams.set(k, { key: k, family: name, faces: [], used: 0, id: fontSeq++ });
    return fontFams.get(k);
  }
  function addFontFace(fam, face) {
    const k = face.url + "|" + face.weight + "|" + face.style + "|" + face.range;
    if (fam.faces.some((f) => f.k === k)) return;
    face.k = k;
    fam.faces.push(face);
  }
  // Returns the font files that couldn't be matched to a family yet.
  let blockedSheets = [];
  function addFacesFromCss(txt, href) {
    const sh = new CSSStyleSheet();
    sh.replaceSync(txt.replace(/@import[^;]*;/g, ""));
    const walk = (rules) => {
      for (const r of rules) {
        if (r.type === 5) {
          const fam = (r.style.getPropertyValue("font-family") || "").trim().replace(/^["']|["']$/g, "");
          const srcs = parseSrc(r.style.getPropertyValue("src") || "", href);
          if (!fam || !srcs.length) continue;
          const F = famFor(fam);
          F.pending = false;
          addFontFace(F, { url: srcs[0].url, format: srcs[0].format, srcs, weight: normWeight(r.style.getPropertyValue("font-weight")), style: r.style.getPropertyValue("font-style") || "normal", range: r.style.getPropertyValue("unicode-range") || "" });
        } else if (r.cssRules) walk(r.cssRules);
      }
    };
    walk(sh.cssRules);
    return [...txt.matchAll(/@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g)].map((m) => new URL(m[1], href).href);
  }
  // Reads stylesheets on other servers (needs that server's access, asked with an explanation).
  async function resolveHiddenFonts(ask) {
    const origins = [...new Set(blockedSheets.map((u) => { try { return new URL(u).origin + "/*"; } catch (e) { return null; } }).filter(Boolean))];
    if (!origins.length) return false;
    if (ask) { if (!(await askOrigins(origins, "to read the stylesheet that says where this website's font files are."))) return false; }
    else if (!(await chrome.permissions.contains({ origins }).catch(() => false))) return false;
    const queue = blockedSheets.slice(0, 20);
    blockedSheets = [];
    for (let i = 0; i < queue.length && i < 30; i++) {
      try {
        const r = await fetch(queue[i], { credentials: "omit" });
        if (r.ok) for (const u of addFacesFromCss(await r.text(), queue[i])) if (!queue.includes(u)) queue.push(u);
      } catch (e) { /* unreachable */ }
    }
    render();
    return true;
  }
  function buildFonts(list) {
    fontFams = new Map();
    blockedSheets = [...new Set(list.flatMap((fr) => fr.blocked || []))];
    const known = new Set();
    const files = new Set();
    for (const fr of list) {
      for (const f of fr.faces) {
        const srcs = parseSrc(f.src, f.base);
        if (!srcs.length) continue;
        addFontFace(famFor(f.family), { url: srcs[0].url, format: srcs[0].format, srcs, weight: normWeight(f.weight), style: f.style || "normal", range: f.range || "" });
        srcs.forEach((x) => known.add(x.url));
      }
      for (const l of fr.loaded || []) {
        if (fontFams.has(l.family.toLowerCase()) && !fontFams.get(l.family.toLowerCase()).pending) continue;
        const F = famFor(l.family);
        F.pending = true;
        (F.loadedStyles = F.loadedStyles || []).push(`${normWeight(l.weight)}|${/italic|oblique/.test(l.style) ? "italic" : "normal"}`);
      }
      for (const u of fr.files || []) files.add(u);
    }
    for (const fr of list) {
      for (const [stack, n] of fr.used) {
        const names = splitStack(stack);
        const web = names.find((x) => fontFams.has(x.toLowerCase()));
        if (web) { fontFams.get(web.toLowerCase()).used += n; continue; }
        const sys = names.find((x) => !GENERIC_FAMS.test(x));
        if (sys) famFor(sys).used += n;
      }
    }
    return [...files].filter((u) => !known.has(u));
  }
  // Fonts shown in the Fonts section, most used first.
  function fontList(all) {
    let list = [...fontFams.values()].filter((f) => f.faces.length || (f.used && !f.pending) || (f.pending && f.used));
    if (!all && query) list = list.filter((f) => f.family.toLowerCase().includes(query));
    return list.sort((a, b) => (!!b.faces.length - !!a.faces.length) || (b.used - a.used) || a.family.localeCompare(b.family));
  }
  // Font bytes, fetched the way the page itself loaded them (no cross-site errors from the extension).
  const fontBytes = new Map();
  function getFontBytes(url) {
    if (!fontBytes.has(url)) {
      fontBytes.set(url, (async () => {
        try {
          if (url.startsWith("data:")) return new Uint8Array(await (await fetch(url)).arrayBuffer());
          const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: TAB_ID }, func: mdPageFetch, args: [url] });
          return result ? Uint8Array.from(atob(result), (c) => c.charCodeAt(0)) : null;
        } catch (e) { return null; }
      })());
    }
    return fontBytes.get(url);
  }
  const inflate = async (u8, raw) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream(raw ? "deflate-raw" : "deflate"))).arrayBuffer());
  let convReady = null;
  const converter = () => (convReady = convReady || mdFontInit(MD_BROTLI_DATA, (u) => inflate(u, true)));
  async function toInstallable(bytes) { await converter(); return mdFontToSfnt(bytes, (u) => inflate(u, false)); }

  async function identifyFontFiles(urls) {
    if (!urls.length) return;
    await pool(urls.slice(0, 40), 3, async (url) => {
      const bytes = await getFontBytes(url);
      if (!bytes || !mdFontKind(bytes)) return;
      let nm;
      try { nm = mdFontNames((await toInstallable(bytes)).data); } catch (e) { return; }
      if (!nm.family) return;
      const squash = (x) => x.toLowerCase().replace(/[\s_-]+/g, "");
      const hidden = [...fontFams.values()].filter((f) => f.pending && f.loadedStyles && f.loadedStyles.includes(`${nm.weight}|${nm.italic ? "italic" : "normal"}`));
      const fam = [...fontFams.values()].find((f) => squash(f.family) === squash(nm.family)) || (hidden.length === 1 ? hidden[0] : null) || famFor(nm.family);
      if (fam.family !== nm.family) fam.fileName = nm.family;
      fam.pending = false;
      addFontFace(fam, { url, format: mdFontKind(bytes), srcs: [{ url }], weight: String(nm.weight), style: nm.italic ? "italic" : "normal", range: "", fromFile: true });
    });
    render();
  }

  // The face used for previews: regular weight, upright, covering Latin letters.
  function previewFace(fam, wantW, wantItal) {
    const ok = fam.faces.filter((f) => rangeHas(f.range, 0x41));
    const pool2 = ok.length ? ok : fam.faces;
    const score = (f) => {
      const w = /\s/.test(f.weight) ? 400 : +f.weight || 400;
      const it = /italic|oblique/i.test(f.style) ? 1 : 0;
      return Math.abs(w - (wantW || 400)) + (it !== (wantItal ? 1 : 0) ? 1000 : 0);
    };
    return pool2.slice().sort((a, b) => score(a) - score(b))[0];
  }
  async function loadFace(face, alias) {
    if (face.alias) return face.alias;
    if (face.loading) return face.loading;
    face.loading = (async () => {
      const bytes = await getFontBytes(face.url);
      if (!bytes) return null;
      try {
        const ff = new FontFace(alias, bytes);
        await ff.load();
        document.fonts.add(ff);
        face.alias = alias;
        return alias;
      } catch (e) { return null; }
    })();
    return face.loading;
  }
  // Groups a family's files by style; Google-style fonts split each style into language subsets.
  function styleGroups(fam) {
    const g = new Map();
    for (const f of fam.faces) {
      const k = f.weight + "|" + (/italic|oblique/i.test(f.style) ? "i" : "n");
      if (!g.has(k)) g.set(k, { name: styleName(f), faces: [] });
      g.get(k).faces.push(f);
    }
    const list = [...g.values()];
    for (const x of list) x.primary = x.faces.find((f) => rangeHas(f.range, 0x41)) || x.faces[0];
    const wOf = (x) => { const w = x.primary.weight; return (/\s/.test(w) ? 400 : +w) + (/italic/i.test(x.primary.style) ? 1 : 0); };
    return list.sort((a, b) => wOf(a) - wOf(b));
  }
  const famSlug = (f) => (f.family.replace(/[^\w\- ]+/g, "").replace(/\s+/g, "") || "Font");
  const fontsFolder = (fam) => (folderPath() ? folderPath() + "/" : "") + "Fonts/" + famSlug(fam);
  const isGoogle = (fam) => fam.faces.some((f) => /fonts\.gstatic\.com/.test(f.url));
  const isIcon = (fam) => ICON_FAMS.test(fam.family);

  function fontCard(fam) {
    if (fam._card) return fam._card;
    const prev = h("div", { class: "fc-prev" });
    const tags = h("div", { class: "fc-tags" });
    const meta = h("div", { class: "fc-meta" });
    const dl = h("button", { class: "primary small", onclick: (e) => {
      e.stopPropagation();
      if (fam.faces.length) downloadFonts([fam]);
      else if (fam.pending && blockedSheets.length) openFontViewer(fam);
      else chrome.tabs.create({ url: "https://fonts.google.com/?query=" + encodeURIComponent(fam.family).replace(/%20/g, "+") });
    } }, "⬇ Download");
    const el = h("div", { class: "fcard", title: "Click to see every style", onclick: () => openFontViewer(fam) },
      h("div", { class: "fc-top" }, h("div", { class: "fc-name" }, fam.family), tags),
      prev,
      h("div", { class: "fc-bot" }, meta, h("span", { class: "sp" }),
        h("button", { class: "icon", title: "Copy the font's name", onclick: (e) => { e.stopPropagation(); copy(fam.family, "Font name copied."); } }, "⧉"),
        dl));
    fam._card = { el, prev, tags, meta, dl };
    return fam._card;
  }
  function updateFontCard(fam) {
    const c = fontCard(fam);
    const text = previewInput.value.trim() || PANGRAM;
    if (c.prev.textContent !== text) c.prev.textContent = text;
    const tg = [];
    if (!fam.faces.length) tg.push(tag(fam.pending ? "File hidden by the site" : "System font", "st", fam.pending ? "The page uses this font, but its file couldn't be found." : "Built into computers, so the site doesn't send a file. Shown with your computer's copy if you have it."));
    else {
      const kinds = [...new Set(fam.faces.map((f) => fontFileExt(f).toUpperCase()))];
      tg.push(tag(kinds.join(" / ")));
    }
    if (isIcon(fam)) tg.push(tag("Icon font", "lg"));
    tg.push(fam.used ? tag("Used on page", "up") : tag("Not used here", "", "Declared by the page, but no text on it uses this font right now"));
    c.tags.replaceChildren(...tg);
    const groups = fam.faces.length ? styleGroups(fam) : [];
    c.meta.textContent = groups.length ? groups.map((g) => g.name).join(" · ") : "No file to download";
    c.dl.disabled = busy;
    c.dl.className = fam.faces.length ? "primary small" : "small";
    c.dl.textContent = fam.faces.length ? (S.fontFormat === "original" ? "⬇ Download" : "⬇ Download .ttf") : fam.pending && blockedSheets.length ? "🔍 Find the file" : "↗ Find similar";
    c.dl.title = fam.faces.length ? "" : fam.pending && blockedSheets.length ? "" : "Search Google Fonts for this font or similar free ones";
    if (!fam.faces.length) { c.prev.style.fontFamily = `"${fam.family}", sans-serif`; return; }
    const face = previewFace(fam);
    if (face.alias) { c.prev.style.fontFamily = `"${face.alias}", sans-serif`; c.prev.classList.remove("loading"); }
    else if (face.failed) { c.prev.classList.remove("loading"); c.prev.classList.add("nopv"); c.prev.title = "The site didn't allow a preview of this font"; }
    else {
      c.prev.classList.add("loading");
      loadFace(face, "mdf" + fam.id).then((a) => { if (!a) face.failed = true; updateFontCard(fam); });
    }
  }
  function paintFonts() {
    const list = fontList();
    const frag = document.createDocumentFragment();
    frag.append(h("div", { class: "fnote" }, "Fonts have their own licenses, separate from the website. Check a font's license before using it in your own work."));
    for (const fam of list) { updateFontCard(fam); frag.append(fam._card.el); }
    if (!list.length) frag.append(h("div", { class: "empty" }, busy ? "Scanning…" : query ? "No fonts match that name." : "No fonts found on this page."));
    grid.className = "list fonts";
    grid.replaceChildren(frag);
    const all = fontList(true);
    const files = all.filter((f) => f.faces.length);
    for (const [k, o] of Object.entries(catEls)) o.el.classList.toggle("on", k === cat);
    catEls.fonts.n.textContent = all.length ? all.length.toLocaleString() : "";
    info.textContent = `${plural(all.length, "font")} · ${files.length} with files to download`;
    clearBtn.style.display = "none";
    dlBtn.textContent = `⬇ Download all fonts (${files.length})`;
    dlBtn.disabled = busy || !files.length;
  }

  async function downloadFonts(fams) {
    if (busy || !fams.length) return;
    const original = S.fontFormat === "original";
    const jobs = [];
    for (const fam of fams) {
      for (const g of styleGroups(fam)) {
        if (original) g.faces.forEach((face, i) => jobs.push({ fam, g, face, n: g.faces.length > 1 ? i + 1 : 0 }));
        else jobs.push({ fam, g, face: g.primary, n: 0 });
      }
    }
    if (!jobs.length) return;
    setBusy(true);
    prog.start(`Saving ${plural(jobs.length, "font file")}…`, { max: jobs.length });
    let ok = 0;
    const failed = [];
    await pool(jobs, 3, async (j) => {
      const base = `${famSlug(j.fam)}-${j.g.name.replace(/\s+/g, "")}${j.n ? "-" + j.n : ""}`;
      let r;
      if (original) r = await startDownload(j.face.url, `${base}.${fontFileExt(j.face)}`, fontsFolder(j.fam));
      else {
        const bytes = await getFontBytes(j.face.url);
        if (!bytes) r = { ok: false, error: "the site didn't let the font file be read" };
        else {
          try {
            const out = await toInstallable(bytes);
            const url = URL.createObjectURL(new Blob([out.data], { type: "font/" + out.ext }));
            r = await startDownload(url, `${base}.${out.ext}`, fontsFolder(j.fam));
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } catch (e) { r = { ok: false, error: "couldn't convert it (" + e.message + ")" }; }
        }
      }
      if (r.ok) ok++; else if (r.error !== "USER_CANCELED") failed.push({ it: { name: `${j.fam.family} ${j.g.name}` }, error: r.error });
    }, (d) => prog.update(d, jobs.length));
    prog.done();
    setBusy(false);
    render();
    const where = `Downloads › ${fontsFolder(fams[0]).split("/").slice(0, fams.length > 1 ? -1 : undefined).join(" › ")}`;
    if (!failed.length) setMsg(`Saved ${plural(ok, "font file")} to ${where}.` + (original ? "" : " Double-click a file to install it."));
    else {
      setMsg(`Saved ${ok} of ${plural(jobs.length, "font file")}. ${failed.length} failed.`, true);
      msg.append(" ", h("button", { class: "link", onclick: () => showFailed(failed) }, "See which"));
    }
  }

  function openFontViewer(fam) {
    const text = previewInput.value.trim() || PANGRAM;
    const groups = fam.faces.length ? styleGroups(fam) : [];
    const big = h("div", { class: "fv-big" }, text);
    const chars = h("div", { class: "fv-chars" }, "ABCDEFGHIJKLMNOPQRSTUVWXYZ", h("br"), "abcdefghijklmnopqrstuvwxyz", h("br"), "0123456789 !?&@#%(),.:;");
    const setFam = (el, face, alias) => { el.style.fontFamily = alias ? `"${alias}", sans-serif` : `"${fam.family}", sans-serif`; if (face) { el.style.fontWeight = "normal"; el.style.fontStyle = "normal"; } };
    setFam(big, null, null); setFam(chars, null, null);
    const pf = fam.faces.length ? previewFace(fam) : null;
    if (pf) loadFace(pf, "mdf" + fam.id).then((a) => { if (a) { setFam(big, pf, a); setFam(chars, pf, a); } });
    const rows = groups.map((g, i) => {
      const line = h("div", { class: "fv-line" }, text);
      loadFace(g.primary, `mdf${fam.id}-${i}`).then((a) => setFam(line, g.primary, a || g.primary.alias));
      const kinds = [...new Set(g.faces.map((f) => fontFileExt(f).toUpperCase()))].join(" / ");
      return h("div", { class: "fv-row" },
        h("div", { class: "fv-head" }, h("b", null, g.name), h("span", { class: "muted" }, `${kinds}${g.faces.length > 1 ? ` · ${g.faces.length} files (language sets)` : ""}`), h("span", { class: "sp" }),
          h("button", { class: "icon", title: S.fontFormat === "original" ? "Download this style's files" : "Download this style as an installable font", onclick: () => downloadFontStyle(fam, g) }, "⬇")),
        line);
    });
    const body = h("div", { class: "fviewer" }, big, chars,
      rows.length ? h("div", { class: "fv-rows" }, rows) : h("p", null, fam.pending
        ? (blockedSheets.length ? "The page uses this font, but its details are in a stylesheet on another server that Media Downloader can't read yet. Click “Find the font file” to allow that." : "The page uses this font, but the site hides where its file comes from, so it can't be downloaded.")
        : "This is a system font that comes with computers, so the website doesn't send a file to download."),
      fam.fileName ? h("p", { class: "muted" }, `The font file calls itself “${fam.fileName}”.`) : null,
      groups.some((g) => g.faces.length > 1) && S.fontFormat !== "original"
        ? h("p", { class: "muted" }, "This site splits each style into language sets. The installable download uses the set with Latin letters (English and most European languages)." + (isGoogle(fam) ? " For the complete font, get it from Google Fonts." : ""))
        : null,
      h("p", { class: "muted" }, "Fonts have their own licenses. Check this font's license before using it in your own work."));
    const m = modal(panel, fam.family, body, [
      fam.pending && blockedSheets.length ? h("button", { class: "primary", onclick: async () => { m.close(); if (await resolveHiddenFonts(true)) { setMsg("Looked in the site's stylesheets for font files."); const F = fontFams.get(fam.key); if (F && F.faces.length) openFontViewer(F); } } }, "🔍 Find the font file") : null,
      isGoogle(fam) || !fam.faces.length ? h("button", { onclick: () => chrome.tabs.create({ url: (isGoogle(fam) ? "https://fonts.google.com/specimen/" : "https://fonts.google.com/?query=") + encodeURIComponent(fam.family).replace(/%20/g, "+") }) }, isGoogle(fam) ? "↗ Google Fonts" : "↗ Find similar on Google Fonts") : null,
      h("button", { onclick: () => copy(fam.family, "Font name copied.") }, "⧉ Copy name"),
      h("button", { class: "primary", disabled: !fam.faces.length, onclick: () => { m.close(); downloadFonts([fam]); } }, S.fontFormat === "original" ? "⬇ Download all styles" : "⬇ Download all styles (.ttf)")]);
    m.querySelector(".dialog").classList.add("wide");
  }
  function downloadFontStyle(fam, g) {
    const one = { ...fam, faces: g.faces };
    one.family = fam.family;
    downloadFonts([one]);
  }

  // ── Selection ──
  function toggle(it, range) {
    if (!canSave(it)) return;
    if (range && lastClicked) {
      const a = shown.indexOf(lastClicked);
      const b = shown.indexOf(it);
      if (a >= 0 && b >= 0) {
        const on = !selected.has(it.id);
        for (const x of shown.slice(Math.min(a, b), Math.max(a, b) + 1)) if (canSave(x)) on ? selected.add(x.id) : selected.delete(x.id);
        lastClicked = it;
        return render();
      }
    }
    selected.has(it.id) ? selected.delete(it.id) : selected.add(it.id);
    lastClicked = it;
    render();
  }

  // ── Streams & X ──
  // X plays video as a stream, but every X video also exists as ready-made MP4 files (several sizes,
  // with sound). X's public embed lookup lists them; Media Downloader asks it for the post's files.
  // If that fails, the stream itself is downloaded piece by piece and joined into one MP4 (stream.js).
  const X_ORIGINS = ["https://cdn.syndication.twimg.com/*", "https://video.twimg.com/*"];
  const canSave = (it) => !it.stream || it.stream === "hls" || (it.stream === "blob" && !!it.tweet);
  function originsFor(list) {
    const o = new Set();
    for (const it of list) {
      if (it.tweet && (it.stream || !it.xChecked)) X_ORIGINS.forEach((x) => o.add(x)); // X: always fetch X's best file
      if (it.stream === "hls") { try { o.add(new URL(it.url).origin + "/*"); } catch (e) { /* bad url */ } }
    }
    return [...o];
  }
  // Optional, per-site access, asked for only when a stream is saved. We explain why first, then
  // Chrome shows its own confirmation (started by the Continue click).
  const WHY = {
    "cdn.syndication.twimg.com": "to ask X which MP4 files belong to the post. It's the same lookup X uses for posts embedded on other websites.",
    "video.twimg.com": "to download the video itself from X's video server.",
  };
  async function askOrigins(origins, reason) {
    try { if (await chrome.permissions.contains({ origins })) return true; } catch (e) { /* ask */ }
    const hosts = [...new Set(origins.map((o) => o.replace(/^https?:\/\/|\/\*$/g, "")))];
    const isX = hosts.some((x) => /twimg\.com$/.test(x));
    const onlyX = hosts.every((x) => /twimg\.com$/.test(x));
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const body = h("div", { class: "why" },
        h("p", null, reason ? "This website keeps the details of its fonts (including where each font file is) in a stylesheet on another server, which Media Downloader isn't allowed to read yet. To find the font files, it needs to reach:" : isX
          ? "X doesn't put its videos on the page as files. Its player streams them in small pieces, so there's nothing to save directly. To get the real MP4, with sound and at the best quality X has, Media Downloader needs to reach:"
          : "This video isn't one file. The site's player streams it in small pieces. To save it as a single file with picture and sound, Media Downloader needs to reach:"),
        h("ul", null, hosts.map((x) => h("li", null, h("b", null, x), " " + (WHY[x] || reason || "to download the video's pieces and join them into one file.")))),
        h("p", null, `That's all this access is used for. It covers only ${hosts.length > 1 ? "these servers" : "this server"}, not other websites, and nothing about you or the page is sent anywhere.`),
        h("p", null, "Chrome will ask you to confirm next, just this once. You can take it back any time in ⚙ Settings here, or at chrome://extensions › Media Downloader › Details."));
      const m = modal(panel, reason ? `Allow access to ${hosts.join(" and ")}?` : onlyX ? "Allow access to X's video servers?" : "Allow access to save this video?", body, [
        h("button", { onclick: () => m.close() }, "Not now"),
        h("button", { class: "primary", onclick: () => { close(); chrome.permissions.request({ origins }).then(done, () => done(false)); } }, "Continue")]);
      const close = m.close;
      m.close = () => { close(); done(false); }; // Not now, Esc or clicking outside
    });
  }
  const xCache = new Map();
  function xLookup(tweet) {
    if (xCache.has(tweet)) return xCache.get(tweet);
    const token = ((Number(tweet) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
    const p = fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${tweet}&lang=en&token=${token}`, { credentials: "omit" })
      .then((r) => (r.ok ? r.json() : { notFound: true }))
      .then((j) => {
        const out = [];
        const walk = (o, d) => {
          if (!o || typeof o !== "object" || d > 8) return;
          const vars = (o.video_info && o.video_info.variants) || (Array.isArray(o.variants) ? o.variants : null);
          if (vars) {
            const list = vars.map((v) => ({ url: v.url || v.src, type: v.content_type || v.type || "", br: v.bitrate || v.bit_rate || 0 })).filter((v) => v.url);
            const mp4 = list.filter((v) => /mp4/.test(v.type) || /\.mp4(\?|$)/.test(v.url)).sort((a, b) => b.br - a.br).map((v) => v.url);
            const hls = (list.find((v) => /mpegurl/i.test(v.type) || /\.m3u8(\?|$)/.test(v.url)) || {}).url || null;
            const id = mdXMediaId(list[0] && list[0].url) || mdXMediaId(o.media_url_https || o.poster);
            if (mp4.length || hls) out.push({ id, mp4, hls });
          }
          for (const k in o) if (o[k] && typeof o[k] === "object") walk(o[k], d + 1);
        };
        walk(j, 0);
        return out;
      })
      .catch(() => null); // null = couldn't reach X (no permission yet)
    xCache.set(tweet, p);
    p.then((v) => { if (v === null) xCache.delete(tweet); });
    return p;
  }
  // X's lookup only answers its own embed pages, so the browser blocks (and logs an error for) any
  // other caller. With access allowed, Chrome lets the extension through; without it, don't even try.
  let xAllowed = null;
  const xAccess = async () => {
    if (xAllowed === null) xAllowed = await chrome.permissions.contains({ origins: X_ORIGINS }).catch(() => false);
    return xAllowed;
  };
  chrome.permissions.onAdded.addListener(() => { xAllowed = null; });
  chrome.permissions.onRemoved.addListener(() => { xAllowed = null; });
  async function xResolve(it) {
    if (!(await xAccess())) return false;
    const list = await xLookup(it.tweet);
    if (!list) return false;
    it.xChecked = true;
    const mid = mdXMediaId(it.poster) || it.cands.map(mdXMediaId).find(Boolean);
    const entry = list.find((e) => mid && e.id === mid) || (list.length === 1 ? list[0] : null);
    if (entry) {
      it.cands = [...new Set([...entry.mp4, ...(entry.hls ? [entry.hls] : []), ...it.cands])];
      pickVideoUrl(it);
      it.name = nameOf(it);
    }
    return true;
  }
  const fetchIO = {
    getText: async (u) => { const r = await fetch(u, { credentials: "omit" }); if (!r.ok) throw new Error("the server answered " + r.status); return r.text(); },
    fetchBytes: async (u, range) => {
      const r = await fetch(u, { credentials: "omit", headers: range ? { Range: `bytes=${range.start}-${range.end}` } : {} });
      if (!r.ok) throw new Error("the server answered " + r.status);
      return new Uint8Array(await r.arrayBuffer());
    },
  };
  async function saveStream(it, onPieces) {
    let r;
    try { r = await mdHlsDownload(it.url, fetchIO, onPieces, () => prog.stopRequested); } catch (e) { return { ok: false, error: /Failed to fetch/i.test(e.message) ? "couldn't reach the video server" : e.message || String(e) }; }
    const blobUrl = URL.createObjectURL(new Blob(r.parts, { type: r.mime }));
    const res = await startDownload(blobUrl, it.name.replace(/\.[a-z0-9]{2,5}$/i, "") + "." + r.ext);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
    if (r.w && !it.w) { it.w = r.w; it.h = r.h; }
    return res;
  }

  // ── Downloads ──
  const folderPath = () => S.folder === "none" ? "" : S.folder === "app" ? "Media Downloader" : "Media Downloader/" + (slug((page.host || "page").replace(/^www\./, "")) || "page");
  const waiters = new Map();
  chrome.downloads.onChanged.addListener((d) => {
    const w = waiters.get(d.id);
    if (!w) return;
    const st = d.state && d.state.current;
    if (st === "complete") { waiters.delete(d.id); w({ ok: true }); } else if (st === "interrupted") { waiters.delete(d.id); w({ ok: false, error: (d.error && d.error.current) || "INTERRUPTED" }); }
  });
  async function downloadOne(it, onPieces) {
    if (it.tweet && !it.xChecked) await xResolve(it);
    if (it.stream === "hls") return saveStream(it, onPieces);
    if (it.stream) return { ok: false, error: it.tweet ? "X didn't list a file for this video (the post may be private, deleted or age-restricted)" : "streamed video" };
    return startDownload(it.url, hasExt(it.name) ? it.name : null);
  }
  const dlClean = (x) => String(x || "").replace(/[\\:*?"<>|\x00-\x1f]+/g, "_").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 150);
  function dlFilename(name, folder) {
    const base = dlClean(String(name || "").split(/[\\/]/).pop());
    if (!base || !hasExt(base)) return null;
    const dir = String(folder || "").split("/").map(dlClean).filter(Boolean).join("/");
    return dir ? dir + "/" + base : base;
  }
  async function startDownload(url, name, folder) {
    const opts = { url, saveAs: !!S.saveAs, conflictAction: "uniquify" };
    // Firefox has no downloads.onDeterminingFilename, so the file is named here. A name without an
    // extension is left to Firefox, which picks one from the server's reply.
    const fname = dlFilename(name, folder != null ? folder : folderPath());
    if (fname) opts.filename = fname;
    let id;
    try { id = await chrome.downloads.download(opts); } catch (e) { return { ok: false, error: e.message || String(e) }; }
    return new Promise((res) => {
      waiters.set(id, res);
      chrome.downloads.search({ id }).then(([d]) => {
        if (!d || !waiters.has(id)) return;
        if (d.state === "complete") { waiters.delete(id); res({ ok: true }); } else if (d.state === "interrupted") { waiters.delete(id); res({ ok: false, error: d.error || "INTERRUPTED" }); }
      });
    });
  }
  const ERR = { SERVER_FORBIDDEN: "the site refused (it only allows downloads from its own pages)", SERVER_UNAUTHORIZED: "the site wants you signed in",
    SERVER_BAD_CONTENT: "the file isn't on the server anymore", NETWORK_FAILED: "network error", NETWORK_TIMEOUT: "the site took too long",
    USER_CANCELED: "cancelled", FILE_FAILED: "couldn't write the file", FILE_ACCESS_DENIED: "no permission to save in that folder", FILE_NO_SPACE: "disk is full" };
  const why = (e) => ERR[e] || String(e || "unknown error").toLowerCase().replace(/_/g, " ");

  function downloadClicked() {
    if (cat === "fonts") return downloadFonts(fontList(true).filter((f) => f.faces.length));
    const list = (selected.size ? items.filter((it) => selected.has(it.id) && !it.dup) : shown).filter(canSave);
    if (!list.length) return;
    if (list.length < 30) return downloadItems(list);
    const where = folderPath() ? "Downloads › " + folderPath().split("/").join(" › ") : "your Downloads folder";
    const m = modal(panel, `Download ${plural(list.length, "file")}?`,
      h("p", null, `They'll be saved to ${where}. You can press Stop at any time; files already saved stay saved.`),
      [h("button", { onclick: () => m.close() }, "Cancel"), h("button", { class: "primary", onclick: () => { m.close(); downloadItems(list); } }, "⬇ Download")]);
  }

  async function downloadItems(list) {
    list = list.filter(canSave);
    if (!list.length || busy) return;
    const origins = originsFor(list);
    if (origins.length && !(await askOrigins(origins))) { // called straight from the click, so Chrome can ask
      list = list.filter((it) => !it.stream);
      setMsg("Streamed videos need that access to be saved. Everything else still works.", true);
      if (!list.length) return;
    }
    setBusy(true);
    const many = list.length > 1;
    const single = !many && list[0].stream;
    if (many) prog.start(`Downloading ${plural(list.length, "file")}…`, { max: list.length });
    else if (single) prog.start(`Saving ${list[0].name}…`, { max: null, unit: "" });
    else setMsg(`Downloading ${list[0].name}…`);
    let ok = 0;
    const failed = [];
    await pool(list, S.saveAs ? 1 : 3, async (it) => {
      const r = await downloadOne(it, single ? (d, t) => { prog.label(`Joining the video's pieces into one file…`); prog.update(d, t); } : null);
      if (r.ok) ok++; else if (r.error !== "USER_CANCELED") failed.push({ it, error: r.error });
    }, (d) => many && prog.update(d, list.length));
    const stopped = many && prog.stopRequested;
    if (many || single) prog.done();
    setBusy(false);
    render();
    const where = folderPath() ? ` to Downloads › ${folderPath().split("/").join(" › ")}` : "";
    if (!failed.length) setMsg(many ? `Saved ${plural(ok, "file")}${where}.` + (stopped ? ` Stopped before the other ${list.length - ok}.` : "") : ok ? `Saved ${list[0].name}${where}.` : "Download cancelled.");
    else {
      setMsg(`Saved ${ok} of ${plural(list.length, "file")}. ${failed.length} failed.`, true);
      msg.append(" ", h("button", { class: "link", onclick: () => showFailed(failed) }, "See which"));
    }
  }
  function showFailed(failed) {
    const m = modal(panel, `${plural(failed.length, "download")} failed`,
      h("div", null,
        h("p", null, "Usually the site blocks downloads that don't come from its own pages. You can open the file and save it from there, or try again."),
        h("ul", { class: "fails" }, failed.slice(0, 200).map((f) => h("li", null, h("b", null, f.it.name), ": " + why(f.error))))),
      [h("button", { onclick: () => m.close() }, "Close"),
        h("button", { class: "primary", onclick: () => { m.close(); downloadItems(failed.map((f) => f.it)); } }, "Try again")]);
  }

  // ── Copy & open ──
  function copy(text, done) { navigator.clipboard.writeText(text).then(() => setMsg(done || "Copied."), () => setMsg("Couldn't copy to the clipboard.", true)); }
  function copyOne(it) {
    if (/^(data|blob):/.test(it.url)) return setMsg("This one only exists inside the page, so it has no link to copy.");
    copy(it.url, "Link copied.");
  }
  function copyLinks() {
    const list = selected.size ? items.filter((it) => selected.has(it.id) && !it.dup) : shown;
    const urls = list.map((it) => it.url).filter((u) => !u.startsWith("blob:") && !u.startsWith("data:"));
    if (!urls.length) return setMsg("No links to copy (inline and streamed media have no link).");
    copy(urls.join("\n"), `Copied ${plural(urls.length, "link")}.`);
  }
  function openUrl(u) {
    if (u.startsWith("data:") || u.startsWith("blob:")) return setMsg("This one only exists inside the page, so it can't open in its own tab. Use ⬇ Download.");
    chrome.tabs.create({ url: u, active: true });
  }

  // ── Viewer ──
  let viewer = null;
  function openViewer(it) {
    if (viewer) viewer.close();
    const media = it.kind === "video"
      ? (it.stream ? h("div", { class: "ph big" }, it.poster ? h("img", { src: it.poster, alt: "" }) : "▶", h("p", null, canSave(it)
        ? (it.tweet ? "Download gets this video from X as an MP4 file, with sound, at the best quality X has." : "This video is streamed in pieces. Download fetches them and joins them into one file, with sound.")
        : it.stream === "blob" ? "This video is streamed in pieces by the site's player, which doesn't say where they come from, so it can't be saved."
          : "This stream format (" + it.stream.toUpperCase() + ") can't be saved here. Copy its link to use with a stream downloader."))
        : h("video", { src: it.url, controls: true, poster: it.poster || null, preload: "metadata" }))
      : h("img", { src: it.url, alt: it.alt || "", onerror: (e) => { e.target.onerror = null; e.target.src = it.preview; } });
    const row = (k, v) => (v ? h("div", { class: "kv" }, h("span", null, k), h("div", null, v)) : null);
    const others = it.kind === "image" ? it.cands.filter((u) => u !== it.url && !u.startsWith("data:")) : [];
    const pos = shown.indexOf(it);
    const body = h("div", { class: "viewer" },
      h("div", { class: "stage checker" }, media),
      h("div", { class: "meta" },
        row("Size", it.w ? `${it.w} × ${it.h} px` + (it.upgraded ? `  (page shows ${it.pageW} × ${it.pageH})` : "") : it.vector ? "Vector (SVG)" : "Unknown"),
        row("Length", fmtDur(it.dur)),
        row("Type", typeLabel(it) + " · " + CAT_LABEL[it.cat]),
        row("Alt text", it.alt),
        row("File", it.url.startsWith("data:") ? "Inline in the page" : h("a", { href: it.url, target: "_blank", rel: "noreferrer" }, it.url.length > 160 ? it.url.slice(0, 160) + "…" : it.url)),
        others.length ? row("Other copies", h("div", { class: "others" }, others.slice(0, 6).map((u) => h("a", { href: u, target: "_blank", rel: "noreferrer" }, hostOf(u) + " · " + (extOf(u) || "file").toUpperCase() + " · …" + u.slice(-48))))) : null,
        h("div", { class: "muted nav" }, pos >= 0 ? `${pos + 1} of ${shown.length} · ← → to move, Esc to close` : "")));
    const posterItem = it.kind === "video" && it.poster
      ? items.find((x) => !x.dup && x.kind === "image" && imageKeys(x).some((k) => k === mdImageKey(keyOf(it.poster)))) ||
        { id: -it.id, kind: "image", cat: "thumb", cands: [it.poster], url: it.poster, name: "" }
      : null;
    if (posterItem && !posterItem.name) posterItem.name = nameOf(posterItem);
    viewer = modal(panel, it.name, body, [
      posterItem ? h("button", { title: "Save this video's thumbnail image", onclick: () => downloadItems([posterItem]) }, "🖼 Thumbnail") : null,
      h("button", { onclick: () => copyOne(it), disabled: /^(data|blob):/.test(it.url) }, "⧉ Copy link"),
      h("button", { onclick: () => openUrl(it.url) }, "↗ Open"),
      h("button", { class: "primary", disabled: !canSave(it), onclick: () => { downloadItems([it]); } }, "⬇ Download")]);
    viewer.querySelector(".dialog").classList.add("wide");
    viewer._it = it;
    const close = viewer.close;
    viewer.close = () => { close(); viewer = null; };
  }

  // ── Settings ──
  // Collapsed "Troubleshooting" section: what happened to the overlay on recent clicks of the icon.
  function troubleshootEl() {
    const list = h("div", { class: "diag" }, h("span", { class: "muted" }, "Loading…"));
    let lines = [];
    chrome.storage.local.get("md:diag").then((r) => {
      const d = (r["md:diag"] || []).slice().reverse();
      lines = d.map((x) => `${new Date(x.at).toLocaleString()} · ${x.site || "?"} · ${x.what}`);
      list.replaceChildren(...(lines.length ? lines.map((l) => h("div", null, l)) : [h("span", { class: "muted" }, "Nothing recorded yet.")]));
    });
    return h("details", { class: "changelog" },
      h("summary", null, h("span", null, "Troubleshooting"), h("span", { class: "muted" }, "what the panel did recently")),
      h("p", { class: "muted" }, "If the panel closes on its own, open this and use Copy log, then send the text to whoever is fixing it. It only lists what the panel did and the site's name; nothing leaves your computer unless you copy it."),
      list,
      h("div", { class: "row-flex", style: "margin-top:8px" },
        h("button", { class: "small", onclick: () => copy(lines.join("\n") || "(empty)", "Log copied.") }, "⧉ Copy log"),
        h("button", { class: "small", onclick: () => chrome.storage.local.remove("md:diag").then(() => list.replaceChildren(h("span", { class: "muted" }, "Cleared."))) }, "Clear")));
  }

  // Collapsed "Change log" section at the bottom of Settings.
  function changelogEl() {
    const list = typeof MD_CHANGELOG !== "undefined" ? MD_CHANGELOG : [];
    return h("details", { class: "changelog" },
      h("summary", null, h("span", null, "Change log"), h("span", { class: "muted" }, `You're on v${VERSION}`)),
      h("div", { class: "cl-list" }, list.map((e) => h("div", { class: "cl" + (e.version === VERSION ? " cur" : "") },
        h("div", { class: "cl-head" }, h("span", { class: "ver" }, "v" + e.version), h("span", { class: "cl-date" }, e.date),
          e.version === VERSION ? h("span", { class: "cl-now" }, "installed") : null),
        h("div", { class: "cl-k" }, "Issue"), h("p", null, e.issue),
        h("div", { class: "cl-k" }, "Fixed"), h("ul", null, e.fixed.map((f) => h("li", null, f)))))));
  }
  function openSettings() {
    const folder = select([["none", "Downloads folder"], ["app", "Downloads › Media Downloader"], ["site", "Downloads › Media Downloader › site name"]],
      S.folder, (v) => { S.folder = v; saveSettings(); });
    const ask = h("input", { type: "checkbox", checked: S.saveAs, onchange: () => { S.saveAs = ask.checked; saveSettings(); } });
    const up = h("input", { type: "checkbox", checked: S.upgrade, onchange: () => { S.upgrade = up.checked; saveSettings(); } });
    const hideP = h("input", { type: "checkbox", checked: S.hidePosters, onchange: () => { S.hidePosters = hideP.checked; saveSettings(); render(); } });
    const allowed = h("div", { class: "allowed" });
    const listAllowed = () => chrome.permissions.getAll().then((p) => {
      const mine = (p.origins || []).filter((o) => o !== "<all_urls>" && !/^\*:\/\/\*\//.test(o));
      allowed.replaceChildren(...(mine.length ? mine.map((o) => h("div", { class: "row-flex" },
        h("span", { class: "host" }, o.replace(/^https?:\/\/|\/\*$/g, "")),
        h("button", { class: "link", onclick: () => chrome.permissions.remove({ origins: [o] }).then(listAllowed) }, "Remove")))
        : [h("span", { class: "muted" }, "None. You'll be asked, with the reason, the first time a video or font needs one.")]));
    });
    listAllowed();
    const m = modal(panel, "Settings",
      h("div", null,
        h("label", { class: "field" }, h("span", null, "Save files to"), folder),
        h("label", { class: "inline" }, ask, "Ask where to save each file"),
        h("label", { class: "inline" }, up, "Look for the original, full-size version of each image"),
        h("p", null, "Most sites show resized copies. With this on, Media Downloader also tries the full-size address used by sites like X, YouTube, Wikipedia, WordPress, Shopify, Amazon, Pinterest, Reddit, Medium, Substack, Flickr and Cloudinary, and keeps whichever version is biggest. Changes apply on the next scan."),
        h("label", { class: "inline" }, hideP, "Hide the thumbnail images of videos you can download"),
        h("div", { class: "field" }, h("span", null, "Servers you've allowed (for videos and fonts)"), allowed),
        h("p", null, "Privacy: Media Downloader only reads a page when you click its icon on that page. It sends nothing anywhere: no analytics, no remote code."),
        troubleshootEl(),
        changelogEl()),
      [h("button", { class: "primary", onclick: () => m.close() }, "Done")]);
  }

  // ── Keyboard ──
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (deepRunning) { prog.el.querySelector(".stop").click(); return; }
      if (!handleEscape(panel) && OVERLAY) closeOverlay();
      return;
    }
    const typing = e.target.closest && e.target.closest("input[type=search], input[type=text], textarea");
    if (viewer && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      const i = shown.indexOf(viewer._it);
      const j = i + (e.key === "ArrowRight" ? 1 : -1);
      if (i >= 0 && j >= 0 && j < shown.length) openViewer(shown[j]);
      e.preventDefault();
      return;
    }
    if (!typing && cat !== "fonts" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a" && !panel.querySelector(".modal")) {
      e.preventDefault();
      for (const it of shown) if (canSave(it)) selected.add(it.id);
      render();
    }
    if (!typing && e.key === "/") { e.preventDefault(); search.focus(); }
  });

  // ── Start ──
  chrome.storage.local.get("md:settings").then((r) => {
    S = { ...DEFAULTS, ...(r["md:settings"] || {}) };
    typeSel.set(S.type); sizeSel.set(S.minSize); sortSel.set(S.sort); shapeSel.set(S.shape);
  }).catch(() => {}).finally(() => { render(); scan(); });
})();
