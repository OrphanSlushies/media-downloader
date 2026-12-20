// Media Downloader — functions that run inside the web page.
// app.js injects them with chrome.scripting.executeScript({ func }), so each one must be
// fully self-contained (no outside variables) and return plain data.

/* exported mdScanPage, mdAutoScroll, mdPageFetch */

// Finds every image, background image, logo, video and video poster on the page (and in open shadow roots),
// plus the fonts the page uses.
async function mdScanPage() {
  const IMG_EXT = /\.(jpe?g|jfif|png|gif|webp|avif|bmp|tiff?|svg|ico|heic)(?:$|[?#])/i;
  const VID_EXT = /\.(mp4|webm|mov|m4v|ogv|mkv|m3u8|mpd)(?:$|[?#])/i;
  const LOGO = /logo(?!ut)|wordmark|brandmark|brand-?logo|navbar-brand|site-?brand|header__brand|site-?icon|masthead__logo/i;
  const VIDEO_PAGE = /youtube\.com\/(watch|shorts\/)|youtu\.be\/|vimeo\.com\/\d|dailymotion\.com\/video|tiktok\.com\/@[^/]+\/video|twitch\.tv\/videos|\/videos?\/[^/?#]+/i;
  const LAZY = ["data-src", "data-original", "data-lazy-src", "data-lazy", "data-url", "data-full", "data-full-src", "data-fullsrc",
    "data-large", "data-large-src", "data-large_image", "data-hi-res", "data-hires", "data-zoom", "data-zoom-image", "data-zoom-src",
    "data-big", "data-orig", "data-orig-file", "data-original-src", "data-image", "data-img", "data-file"];
  const LAZYSET = ["data-srcset", "data-lazy-srcset", "data-original-set"];
  const items = [];
  const usedFonts = new Map(); // font-family stack -> number of text elements using it

  const abs = (u) => {
    if (!u || typeof u !== "string") return null;
    u = u.trim();
    if (!u || /^(javascript|about|mailto):/i.test(u)) return null;
    try { return new URL(u, document.baseURI).href; } catch (e) { return null; }
  };
  const attr = (el, a) => (el.getAttribute ? el.getAttribute(a) : null);
  const words = (el) => [el.id, typeof el.className === "string" ? el.className : attr(el, "class"), attr(el, "alt"),
    attr(el, "aria-label"), attr(el, "title"), attr(el, "data-testid")].filter(Boolean).join(" ");

  function logoish(el, url) {
    if (url && !url.startsWith("data:") && /logo(?!ut)/i.test(url.split("?")[0])) return true;
    for (let n = el, d = 0; n && n.nodeType === 1 && d < 4; n = n.parentElement, d++) if (LOGO.test(words(n))) return true;
    const a = el.closest && el.closest("a[href]");
    if (a && el.closest("header, nav, [role=banner]")) {
      try { const u = new URL(a.href, location.href); if (u.host === location.host && (u.pathname === "/" || u.pathname === "")) return true; } catch (e) { /* bad link */ }
    }
    return false;
  }
  function thumbish(el, url) {
    if (url && /ytimg\.com\/vi|vimeocdn\.com\/video|\/vi(_webp)?\/[^/]+\/\w*default/i.test(url)) return true;
    const a = el.closest && el.closest("a[href]");
    return !!(a && VIDEO_PAGE.test(a.href));
  }

  // srcset parsing that copes with commas inside URLs (Cloudinary etc.)
  function parseSrcset(s) {
    const out = [];
    let i = 0;
    const n = s.length;
    while (i < n) {
      while (i < n && /[\s,]/.test(s[i])) i++;
      if (i >= n) break;
      let j = i;
      while (j < n && !/\s/.test(s[j])) j++;
      let url = s.slice(i, j);
      let desc = "";
      i = j;
      if (/,$/.test(url)) url = url.replace(/,+$/, "");
      else { let k = i; while (k < n && s[k] !== ",") k++; desc = s.slice(i, k); i = k + 1; }
      const m = desc.match(/(\d+(?:\.\d+)?)([wx])/);
      out.push({ url, w: m && m[2] === "w" ? +m[1] : 0, x: m && m[2] === "x" ? +m[1] : m ? 0 : 1 });
    }
    return out;
  }
  const bestOf = (list) => list.reduce((b, c) => (!b || (c.w || c.x * 1e-3) > (b.w || b.x * 1e-3) ? c : b), null);

  // Walk the whole DOM once, including open shadow roots.
  const all = [];
  const roots = [document];
  (function walk(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode()) && all.length < 60000) {
      all.push(n);
      if (n.shadowRoot) { roots.push(n.shadowRoot); walk(n.shadowRoot); }
    }
  })(document);
  const qsa = (sel) => roots.flatMap((r) => Array.from(r.querySelectorAll(sel)));

  const push = (o) => {
    o.cands = [...new Set(o.cands.map(abs).filter(Boolean))];
    if (o.cands.length) { o.order = items.length; items.push(o); }
  };
  // Media URLs hidden in attributes, e.g. Reddit's <shreddit-player packaged-media-json="{…720p.mp4…}">
  const ATTR_MEDIA = /https?:\/\/[^"'\s<>\\]+?\.(?:mp4|webm|mov|m3u8|mpd)(?:\?[^"'\s<>\\]*)?/gi;
  function attrMedia(el) {
    const out = [];
    if (!el || !el.attributes) return out;
    for (const a of el.attributes) {
      const v = a.value;
      if (v.length < 14 || !/\.(mp4|webm|mov|m3u8|mpd)/i.test(v) || a.name === "href") continue;
      const t = v.replace(/\\\//g, "/").replace(/\\u0026/gi, "&").replace(/&amp;/g, "&");
      for (const m of t.matchAll(ATTR_MEDIA)) out.push(m[0]);
    }
    return out;
  }
  const upHost = (n) => n.parentElement || (n.getRootNode && n.getRootNode() !== document && n.getRootNode().host) || null;
  const isPlaceholder = (u) => !u || (/^data:image\/(gif|png|svg)/i.test(u) && u.length < 400);

  for (const el of all) {
    const tag = el.tagName;
    if (tag === "IMG") {
      const r = el.getBoundingClientRect();
      let set = [];
      if (el.srcset) set = set.concat(parseSrcset(el.srcset));
      for (const a of LAZYSET) if (attr(el, a)) set = set.concat(parseSrcset(attr(el, a)));
      const pic = el.parentElement && el.parentElement.tagName === "PICTURE" ? el.parentElement : null;
      if (pic) for (const s of pic.querySelectorAll("source")) { const v = attr(s, "srcset") || attr(s, "data-srcset"); if (v) set = set.concat(parseSrcset(v)); }
      const cands = [];
      const link = el.closest("a[href]");
      if (link && IMG_EXT.test(link.href)) cands.push(link.href); // links straight to the full-size file
      const best = bestOf(set);
      if (best) cands.push(best.url);
      for (const a of LAZY) { const v = attr(el, a); if (v && !isPlaceholder(v) && (IMG_EXT.test(v) || /^(https?:)?\/\//.test(v) || v.startsWith("/"))) cands.push(v); }
      const cur = el.currentSrc || el.src;
      if (!isPlaceholder(cur)) cands.push(cur);
      if (el.src && el.src !== cur && !isPlaceholder(el.src)) cands.push(el.src);
      const preview = !isPlaceholder(cur) ? cur : null;
      push({ kind: "img", cands, preview, alt: el.alt || el.title || "", nw: el.naturalWidth, nh: el.naturalHeight,
        rw: Math.round(r.width), rh: Math.round(r.height), logo: logoish(el, cur || cands[0]), thumb: thumbish(el, cur || cands[0]) });
    } else if (tag === "VIDEO") {
      const cands = [el.currentSrc, el.src, ...Array.from(el.querySelectorAll("source")).map((s) => s.src)].filter(Boolean);
      let poster = el.poster ? abs(el.poster) : null;
      // Players that stream (blob: URLs) often keep the real file links on a wrapper element
      if (cands.every((u) => u.startsWith("blob:"))) {
        for (let n = upHost(el), d = 0; n && d < 10; n = upHost(n), d++) {
          const found = attrMedia(n);
          if (found.length) { cands.push(...found); poster = poster || abs(attr(n, "poster") || attr(n, "preview") || ""); break; }
        }
      }
      // On X, remember which post the video is in: X can list the post's real MP4 files.
      let tweet = null;
      let tweetUser = null;
      if (/(^|\.)(x|twitter)\.com$/.test(location.hostname) || /twimg\.com\/(ext_tw_video|amplify_video)/.test(el.poster || "")) {
        const art = el.closest("article");
        const t = art && art.querySelector('a[href*="/status/"] time');
        const link = (t && t.closest("a")) || (art && art.querySelector('a[href*="/status/"]'));
        const m = ((link && link.getAttribute("href")) || location.pathname).match(/\/([^/]+)\/status\/(\d+)/);
        if (m) { tweetUser = m[1]; tweet = m[2]; }
      }
      if (cands.length) push({ kind: "video", cands, poster, vw: el.videoWidth, vh: el.videoHeight, dur: isFinite(el.duration) ? el.duration : 0,
        alt: el.title || attr(el, "aria-label") || "", tweet, tweetUser });
      if (poster) push({ kind: "poster", cands: [poster], thumb: true, alt: "Video poster" });
    } else if (tag === "svg" && !(el.parentElement && el.parentElement.closest("svg")) && logoish(el, null)) {
      const r = el.getBoundingClientRect();
      if (r.width < 16 || r.height < 8) continue;
      try {
        const c = el.cloneNode(true);
        c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        if (!c.getAttribute("width")) c.setAttribute("width", Math.round(r.width));
        if (!c.getAttribute("height")) c.setAttribute("height", Math.round(r.height));
        c.style.color = getComputedStyle(el).color; // keeps currentColor fills
        const xml = new XMLSerializer().serializeToString(c);
        if (xml.length < 400000) push({ kind: "svg", cands: ["data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml)], logo: true, alt: words(el) || "Inline SVG logo", rw: Math.round(r.width), rh: Math.round(r.height) });
      } catch (e) { /* not serializable */ }
    }
    if (tag !== "VIDEO" && tag !== "A" && el.attributes && el.attributes.length) {
      const found = attrMedia(el);
      if (found.length) push({ kind: "video", cands: found, poster: abs(attr(el, "poster") || attr(el, "preview") || "") || null,
        alt: attr(el, "post-title") || attr(el, "aria-label") || attr(el, "title") || "" });
    }
    // CSS background images (hero images, cards, thumbnails) and the font each piece of text uses
    if (tag !== "IMG" && tag !== "VIDEO" && tag !== "SCRIPT" && tag !== "STYLE" && tag !== "HEAD" && tag !== "META" && tag !== "LINK") {
      const cs = getComputedStyle(el);
      if (tag !== "TITLE" && tag !== "NOSCRIPT" && tag !== "TEMPLATE" && cs.display !== "none") for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.data.trim()) { const ff = cs.fontFamily; usedFonts.set(ff, (usedFonts.get(ff) || 0) + 1); break; }
      }
      const bg = cs.backgroundImage;
      if (bg && bg !== "none" && bg.includes("url(")) {
        const re = /url\(\s*(['"]?)(.*?)\1\s*\)/g;
        let m;
        while ((m = re.exec(bg))) {
          if (isPlaceholder(m[2])) continue;
          const r = el.getBoundingClientRect();
          const u = abs(m[2]);
          push({ kind: "bg", cands: [m[2]], preview: u, alt: attr(el, "aria-label") || attr(el, "title") || "", rw: Math.round(r.width), rh: Math.round(r.height), logo: logoish(el, u), thumb: thumbish(el, u) });
        }
      }
    }
  }

  // Page metadata: share images, video files, logos
  for (const m of document.querySelectorAll("meta[content]")) {
    const k = (attr(m, "property") || attr(m, "name") || attr(m, "itemprop") || "").toLowerCase();
    const v = attr(m, "content");
    if (/^(og:image(:url|:secure_url)?|twitter:image(:src)?|thumbnailurl)$/.test(k)) push({ kind: "meta-img", cands: [v], thumb: true, alt: "Page preview image" });
    else if (/^(og:logo|logo)$/.test(k)) push({ kind: "meta-img", cands: [v], logo: true, alt: "Site logo" });
    else if (/^(og:video(:url|:secure_url)?|twitter:player:stream|contenturl)$/.test(k) && VID_EXT.test(v)) push({ kind: "video", cands: [v], alt: "Page video" });
  }
  const ldVal = (v) => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(ldVal) : v && typeof v === "object" ? [v.url || v.contentUrl].filter((x) => typeof x === "string") : []);
  function walkLd(o, depth) {
    if (!o || typeof o !== "object" || depth > 7) return;
    if (Array.isArray(o)) return o.forEach((x) => walkLd(x, depth + 1));
    for (const u of ldVal(o.logo)) push({ kind: "meta-img", cands: [u], logo: true, alt: "Logo (structured data)" });
    for (const u of ldVal(o.thumbnailUrl)) push({ kind: "meta-img", cands: [u], thumb: true, alt: o.name || "Thumbnail" });
    for (const u of ldVal(o.contentUrl)) {
      if (VID_EXT.test(u)) push({ kind: "video", cands: [u], alt: o.name || "Video (structured data)" });
      else if (IMG_EXT.test(u)) push({ kind: "meta-img", cands: [u], alt: o.name || o.caption || "" });
    }
    for (const k in o) if (o[k] && typeof o[k] === "object" && k !== "logo") walkLd(o[k], depth + 1);
  }
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { try { walkLd(JSON.parse(s.textContent), 0); } catch (e) { /* bad JSON */ } }

  // Site icons count as logos
  let icons = 0;
  for (const l of document.querySelectorAll("link[rel][href]")) {
    const rel = (attr(l, "rel") || "").toLowerCase();
    if (/(^|\s)(icon|apple-touch-icon(-precomposed)?|mask-icon|fluid-icon|logo)(\s|$)/.test(rel)) {
      icons++;
      push({ kind: "icon", cands: [l.href], logo: true, alt: "Site icon" + (attr(l, "sizes") ? " " + attr(l, "sizes") : "") });
    }
  }
  if (!icons && window === top && /^https?:$/.test(location.protocol)) push({ kind: "icon", cands: [location.origin + "/favicon.ico"], logo: true, alt: "Site icon" });

  // Links straight to media files
  for (const a of qsa("a[href]")) {
    const href = a.href;
    if (VID_EXT.test(href)) push({ kind: "video", cands: [href], alt: (a.textContent || "").trim().slice(0, 120) });
    else if (IMG_EXT.test(href) && !a.querySelector("img")) push({ kind: "link-img", cands: [href], alt: (a.textContent || "").trim().slice(0, 120) });
  }

  // Video files the page's player has loaded over the network
  try {
    for (const e of performance.getEntriesByType("resource")) {
      const u = e.name;
      if (/googlevideo\.com|\.(ts|m4s|aac)(\?|$)/i.test(u) || !VID_EXT.test(u)) continue;
      push({ kind: "video", cands: [u], alt: "", net: true });
    }
  } catch (e) { /* no performance API */ }

  // ── Fonts: every @font-face the page declares (in readable stylesheets, and in cross-site ones we can fetch) ──
  const faces = [];
  const seen = new Set();
  const pending = [];
  const addFace = (st, base) => {
    const family = (st.getPropertyValue("font-family") || "").trim().replace(/^["']|["']$/g, "");
    const src = st.getPropertyValue("src") || "";
    if (family && src) faces.push({ family, src, base, weight: st.getPropertyValue("font-weight") || "400", style: st.getPropertyValue("font-style") || "normal", range: st.getPropertyValue("unicode-range") || "" });
  };
  const walkRules = (rules, base) => {
    for (const r of rules) {
      if (r.type === 5) addFace(r.style, base); // @font-face
      else if (r.type === 3) { if (r.styleSheet) walkSheet(r.styleSheet, base); } // @import
      else if (r.cssRules) walkRules(r.cssRules, base); // @media, @supports, @layer…
    }
  };
  function walkSheet(sh, fallbackBase) {
    const base = sh.href || fallbackBase || document.baseURI;
    if (sh.href) { if (seen.has(sh.href)) return; seen.add(sh.href); }
    let rules = null;
    try { rules = sh.cssRules; } catch (e) { if (sh.href) pending.push(sh.href); return; } // another site's stylesheet
    if (rules) walkRules(rules, base);
  }
  for (const r of roots) {
    try { for (const sh of r.styleSheets || []) walkSheet(sh); } catch (e) { /* no sheets */ }
    try { for (const sh of r.adoptedStyleSheets || []) walkSheet(sh); } catch (e) { /* no sheets */ }
  }
  const blocked = [];
  // Only fetch other sites' stylesheets from font services that allow it (no "blocked by CORS" errors).
  const OPEN_CSS = /^https:\/\/(fonts\.googleapis\.com|fonts\.bunny\.net|use\.typekit\.net|p\.typekit\.net|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|use\.fontawesome\.com|ka-f\.fontawesome\.com|fonts\.cdnfonts\.com|api\.fontshare\.com)\//;
  for (let i = 0; i < pending.length && i < 30; i++) {
    const href = pending[i];
    if (!OPEN_CSS.test(href)) { blocked.push(href); continue; }
    try {
      const res = await fetch(href);
      if (!res.ok) throw new Error(res.status);
      const txt = await res.text();
      const sh = new CSSStyleSheet();
      sh.replaceSync(txt.replace(/@import[^;]*;/g, ""));
      walkRules(sh.cssRules, href);
      for (const m of txt.matchAll(/@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g)) { const u = new URL(m[1], href).href; if (!seen.has(u)) { seen.add(u); pending.push(u); } }
    } catch (e) { blocked.push(href); }
  }
  let fontFiles = [];
  try { fontFiles = performance.getEntriesByType("resource").map((e) => e.name).filter((u) => /\.(woff2?|ttf|otf)(\?|#|$)/i.test(u)); } catch (e) { /* no performance API */ }
  // Fonts the browser knows about, including ones from stylesheets we couldn't read (no file address there).
  const loaded = [];
  try { for (const f of document.fonts) loaded.push({ family: f.family.replace(/^["']|["']$/g, ""), weight: f.weight, style: f.style, status: f.status }); } catch (e) { /* no FontFaceSet */ }
  const fonts = { faces, used: [...usedFonts], files: [...new Set(fontFiles)], blocked, loaded };

  return { title: document.title, url: location.href, host: location.host, top: window === top, items, fonts };
}

// Scrolls the page from top to bottom so lazy-loaded images and infinite feeds load, then scrolls back.
async function mdAutoScroll(quiet) {
  window.__mdStop = false;
  const pill = document.createElement("div");
  pill.textContent = "Media Downloader is scrolling to load all media… press Esc to stop";
  pill.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;padding:11px 20px;border-radius:999px;" +
    "font:600 14px Roboto,'Segoe UI',Arial,sans-serif;color:#fff;background:linear-gradient(135deg,rgba(10,114,232,.85),rgba(90,169,255,.8));" +
    "border:1px solid rgba(255,255,255,.45);backdrop-filter:blur(18px) saturate(180%);box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 10px 30px rgba(10,114,232,.35);pointer-events:none";
  if (!quiet) (document.body || document.documentElement).append(pill);
  const stop = (e) => { if (!e || e.key === "Escape" || e.type === "wheel" || e.type === "mousedown") window.__mdStop = true; };
  addEventListener("keydown", stop, true);
  addEventListener("wheel", stop, { capture: true, passive: true });
  addEventListener("mousedown", stop, true);

  // The main scroller is usually the document, but many web apps scroll an inner element.
  let sc = document.scrollingElement || document.documentElement;
  if (sc.scrollHeight <= innerHeight + 50) {
    let best = null;
    for (const el of document.querySelectorAll("*")) {
      if (el.scrollHeight > el.clientHeight + 200 && el.clientHeight > innerHeight * 0.4) {
        const o = getComputedStyle(el).overflowY;
        if ((o === "auto" || o === "scroll") && (!best || el.scrollHeight > best.scrollHeight)) best = el;
      }
    }
    if (best) sc = best;
  }
  const start = sc.scrollTop;
  const t0 = Date.now();
  let still = 0;
  let steps = 0;
  while (!window.__mdStop && Date.now() - t0 < 30000) {
    const before = sc.scrollHeight;
    sc.scrollTop += Math.max(200, sc.clientHeight * 0.85);
    steps++;
    await new Promise((r) => setTimeout(r, 380));
    const atEnd = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
    still = atEnd && sc.scrollHeight === before ? still + 1 : 0;
    if (still >= 3) break; // bottom reached and nothing new loaded for ~1 s
  }
  await new Promise((r) => setTimeout(r, 500));
  sc.scrollTop = start;
  removeEventListener("keydown", stop, true);
  removeEventListener("wheel", stop, { capture: true });
  removeEventListener("mousedown", stop, true);
  pill.remove();
  return { steps, stopped: !!window.__mdStop };
}

// Fetches a file the way the page itself would (same origin and cookies rules), for font previews and conversion.
async function mdPageFetch(u) {
  try {
    const r = await fetch(u);
    if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length > 12e6) return null;
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  } catch (e) { return null; }
}
