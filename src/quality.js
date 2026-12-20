// Media Downloader — "original quality" rules.
// Given an image URL, returns other URLs that may point to a bigger version of the same file
// (most sites serve resized copies). app.js loads every candidate and keeps the largest one
// that really exists, so a rule that guesses wrong costs nothing.

/* exported mdXMediaId, mdUpgrades, mdImageKey, mdVideoKey, mdVideoUpgrades, mdIsAudioOnly, mdIsPictureOnly */
function mdUpgrades(u) {
  const out = [];
  let x;
  try { x = new URL(u); } catch (e) { return out; }
  if (!/^https?:$/.test(x.protocol)) return out;
  const H = x.hostname;
  const P = x.pathname;
  const add = (v) => { if (v && v !== u) out.push(v); };
  const withPath = (p) => { const y = new URL(x); y.pathname = p; return y.href; };

  // Image proxies that carry the original URL inside (Next.js, Vercel, Netlify, Substack, Cloudflare)
  if (/^\/(_next\/image|_vercel\/image|\.netlify\/images)\/?$/.test(P) && x.searchParams.get("url")) {
    try { add(new URL(x.searchParams.get("url"), x.origin).href); } catch (e) { /* bad url */ }
  }
  const sub = P.match(/\/image\/fetch\/[^/]+\/(https?(?:%3A|:).*)$/i); // substackcdn.com and Cloudinary fetch
  if (sub) { try { add(decodeURIComponent(sub[1])); } catch (e) { /* bad escape */ } }
  const cf = P.match(/^\/cdn-cgi\/image\/[^/]+\/(.*)$/);
  if (cf) add(/^https?:/.test(cf[1]) ? cf[1] : x.origin + "/" + cf[1]);

  // X / Twitter
  if (H === "pbs.twimg.com" && /^\/(media|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb|card_img)\//.test(P)) {
    const y = new URL(x);
    y.searchParams.set("name", "orig");
    add(y.href);
    if (!y.searchParams.get("format")) { const m = P.match(/^(.*)\.(jpg|png|webp)$/); if (m) add(`${x.origin}${m[1]}?format=${m[2]}&name=orig`); }
  }
  if (H === "pbs.twimg.com" && /^\/profile_images\//.test(P)) add(withPath(P.replace(/_(normal|bigger|mini|200x200|400x400)(?=\.\w+$)/, "")));

  // YouTube thumbnails
  const yt = P.match(/^\/(vi|vi_webp)\/([^/]+)\/[^/]+$/);
  if (/(^|\.)ytimg\.com$/.test(H) && yt) {
    const ext = yt[1] === "vi_webp" ? "webp" : "jpg";
    for (const n of ["maxresdefault", "sddefault", "hqdefault"]) add(`https://i.ytimg.com/${yt[1]}/${yt[2]}/${n}.${ext}`);
  }

  // Wikipedia / Wikimedia
  if (H === "upload.wikimedia.org" && P.includes("/thumb/")) {
    const parts = P.split("/");
    const i = parts.indexOf("thumb");
    add(x.origin + parts.slice(0, i).concat(parts.slice(i + 1, -1)).join("/"));
  }

  // Pinterest
  if (H === "i.pinimg.com") {
    const m = P.match(/^\/(?:\d+x\d*|\d*x\d+)\/(.*)$/);
    if (m) { add(`${x.origin}/originals/${m[1]}`); add(`${x.origin}/736x/${m[1]}`); }
  }

  // Reddit: preview.redd.it/<title>-v0-<id>.jpg?width=640 -> i.redd.it/<id>.jpg (the uploaded original)
  if (H === "preview.redd.it") {
    const m = P.match(/-v0-([a-z0-9]+)\.(\w+)$/i);
    if (m) add(`https://i.redd.it/${m[1]}.${m[2] === "webp" ? "jpg" : m[2]}`);
    if (m) add(`https://i.redd.it/${m[1]}.${m[2]}`);
    add("https://i.redd.it" + P);
  }

  // Medium
  if (/(^|\.)miro\.medium\.com$/.test(H) && /\/resize:[^/]+/.test(P)) add(withPath(P.replace(/\/resize:[^/]+/g, "")));

  // Google (Blogger, Photos, Play, YouTube avatars)
  if (/(googleusercontent|ggpht|bp\.blogspot)\.com$/.test(H)) {
    const m = u.match(/^(.*)=([a-z]{1,2}\d+[^/?#=]*)$/i);
    if (m) add(m[1] + "=s0");
    const n = P.match(/^(.*\/)([swh]\d+(?:-[a-z0-9-]+)?)\/([^/]+)$/i);
    if (n) add(withPath(n[1] + "s0/" + n[3]));
  }

  // Cloudinary transformations: /image/upload/w_300,c_fill/v123/x.jpg
  if (/\/(image|video)\/upload\//.test(P)) {
    const p2 = P.replace(/\/upload\/(?:(?!v\d+\/)[a-z]{1,3}_[^/]*\/)+/i, "/upload/");
    if (p2 !== P) add(withPath(p2));
  }

  // Amazon: name._AC_SX300_.jpg
  if (/(media-amazon|ssl-images-amazon|images-amazon)\.com$/.test(H)) add(withPath(P.replace(/\._[^/]*_(?=\.\w+$)/, "")));

  // Etsy
  if (H === "i.etsystatic.com" && /\/il_\d+x[\dN]+\./.test(P)) add(withPath(P.replace(/\/il_\d+x[\dN]+\./, "/il_fullxfull.")));

  // Bluesky
  if (H === "cdn.bsky.app" && P.includes("/feed_thumbnail/")) add(withPath(P.replace("/feed_thumbnail/", "/feed_fullsize/")));

  // Flickr: _m / _n / _z -> _b (1024 px, same secret)
  if (/staticflickr\.com$/.test(H)) {
    if (/_[sqtmnwzc]\.(jpg|png)$/.test(P)) add(withPath(P.replace(/_[sqtmnwzc]\.(jpg|png)$/, "_b.$1")));
    else if (/\/\d+_[0-9a-f]+\.(jpg|png)$/.test(P)) add(withPath(P.replace(/\.(jpg|png)$/, "_b.$1")));
  }

  // Imgur: abcdefgm.jpg -> abcdefg.jpg
  if (H === "i.imgur.com") { const m = P.match(/^\/([a-zA-Z0-9]{7})[sbtmlh]\.(jpe?g|png|gif|webp)$/); if (m) add(`${x.origin}/${m[1]}.${m[2]}`); }

  // Shopify
  if (/cdn\.shopify\.com$/.test(H) || P.includes("/cdn/shop/")) {
    const y = new URL(x);
    for (const k of ["width", "height", "crop"]) y.searchParams.delete(k);
    y.pathname = P.replace(/_(\d+x\d*|\d*x\d+|pico|icon|thumb|small|compact|medium|large|grande|master)(@\dx)?(?=\.\w+$)/i, "");
    add(y.href);
  }

  // WordPress and many CMSs: photo-300x200.jpg -> photo.jpg (also the -scaled original)
  if (/-\d{2,4}x\d{2,4}(?=\.(jpe?g|png|gif|webp|avif)$)/i.test(P)) {
    add(withPath(P.replace(/-\d{2,4}x\d{2,4}(?=\.\w+$)/i, "")));
    add(withPath(P.replace(/(-scaled)?-\d{2,4}x\d{2,4}(?=\.\w+$)/i, "")));
  }
  if (/-scaled(?=\.\w+$)/.test(P)) add(withPath(P.replace(/-scaled(?=\.\w+$)/, "")));

  // Generic resize parameters (WordPress Photon, imgix, Akamai, Squarespace, Discord…)
  const RESIZE = ["w", "h", "width", "height", "resize", "fit", "crop", "q", "quality", "dpr", "size", "sz", "imwidth", "imheight",
    "maxwidth", "maxheight", "max_width", "max_height", "scale", "tr", "strip", "ssl"];
  const y = new URL(x);
  let changed = false;
  for (const k of RESIZE) if (y.searchParams.has(k)) { y.searchParams.delete(k); changed = true; }
  const f = y.searchParams.get("format");
  if (f && /^\d+w$/.test(f)) { y.searchParams.delete("format"); changed = true; }
  if (changed && H !== "pbs.twimg.com") add(y.href);

  return [...new Set(out)];
}

// Identity of an image regardless of size: two URLs with the same key are the same picture
// at different sizes (Reddit ?width=108 / 640 / 1080, WordPress -300x200, Shopify _400x…).
const MD_RESIZE_PARAMS = ["w", "h", "width", "height", "resize", "fit", "crop", "q", "quality", "dpr", "size", "sz", "imwidth", "imheight",
  "maxwidth", "maxheight", "max_width", "max_height", "scale", "tr", "strip", "ssl", "format", "fm", "auto", "name", "s", "v", "blur", "frame"];
function mdImageKey(u) {
  let x;
  try { x = new URL(u); } catch (e) { return u; }
  if (!/^https?:$/.test(x.protocol)) return u.length > 300 ? u.slice(0, 150) + u.length + u.slice(-150) : u;
  const H = x.hostname.replace(/^www\./, "");
  let P = x.pathname;
  if (/(^|\.)redd\.it$/.test(H)) {
    const last = P.split("/").pop().replace(/\.\w+$/, "");
    const m = last.match(/-v0-([a-z0-9]+)$/i);
    return "reddit:" + (m ? m[1] : last).toLowerCase();
  }
  const yt = P.match(/^\/vi(?:_webp)?\/([^/]+)\//);
  if (/(^|\.)ytimg\.com$/.test(H) && yt) return "yt:" + yt[1];
  if (H === "upload.wikimedia.org" && P.includes("/thumb/")) { const parts = P.split("/"); const i = parts.indexOf("thumb"); P = parts.slice(0, i).concat(parts.slice(i + 1, -1)).join("/"); }
  if (/(googleusercontent|ggpht)\.com$/.test(H)) P = P.replace(/=[a-z]{1,2}\d+[^/]*$/i, "").replace(/\/[swh]\d+(-[a-z0-9-]+)?\/(?=[^/]+$)/i, "/");
  P = P.replace(/-\d{2,4}x\d{2,4}(?=\.\w+$)/i, "")
    .replace(/-scaled(?=\.\w+$)/, "")
    .replace(/_(\d+x\d*|\d*x\d+|pico|icon|thumb|small|compact|medium|large|grande|master)(@\dx)?(?=\.\w+$)/i, "")
    .replace(/^\/(\d+x\d*|\d*x\d+|originals)\//, "/")
    .replace(/\/resize:[^/]+/g, "")
    .replace(/\/upload\/(?:(?!v\d+\/)[a-z]{1,3}_[^/]*\/)+/i, "/upload/")
    .replace(/\._[^/]*_(?=\.\w+$)/, "")
    .replace(/\.(jpe?g|png|webp|avif)$/i, ".img");
  const hasExt = /\.(img|gif|bmp|svg|ico)$/i.test(P);
  if (hasExt || H === "pbs.twimg.com") return H + P;
  const q = new URLSearchParams(x.search);
  for (const k of MD_RESIZE_PARAMS) q.delete(k);
  q.sort();
  const qs = q.toString();
  return H + P + (qs ? "?" + qs : "");
}

// Same idea for videos: every resolution of one video gets the same key.
function mdVideoKey(u) {
  let x;
  try { x = new URL(u); } catch (e) { return u; }
  if (!/^https?:$/.test(x.protocol)) return u;
  const H = x.hostname.replace(/^www\./, "");
  const P = x.pathname;
  if (H === "v.redd.it" || H === "packaged-media.redd.it") return "reddit-video:" + P.split("/")[1];
  const tw = P.match(/\/(ext_tw_video|amplify_video|tweet_video)\/(\d+)/);
  if (tw) return "x-video:" + tw[2];
  return H + P.replace(/\d{3,4}x\d{3,4}|\d{3,4}p\b|(?<=[_\-/])(2160|1440|1080|720|540|480|360|240|144)(?=[_\-./])/gi, "#");
}

// Reddit keeps every resolution of a video at v.redd.it/<id>/DASH_<height>.mp4 (picture only, no sound).
function mdVideoUpgrades(u) {
  let x;
  try { x = new URL(u); } catch (e) { return []; }
  if (x.hostname !== "v.redd.it") return [];
  const id = x.pathname.split("/")[1];
  if (!id) return [];
  return ["1080", "720", "480", "360"].map((r) => `https://v.redd.it/${id}/DASH_${r}.mp4?source=fallback`);
}
// X media id from a video, playlist or poster URL (…/ext_tw_video_thumb/<id>/…, …/amplify_video/<id>/…)
function mdXMediaId(u) {
  const m = String(u || "").match(/twimg\.com\/(?:ext_tw_video|amplify_video|tweet_video)(?:_thumb)?\/(\d+)/);
  return m ? m[1] : null;
}
const mdIsAudioOnly = (u) => /\/DASH_(audio|AUDIO)[^/]*$/i.test(u.split("?")[0]) || /\.(m4a|mp3|aac|ogg|opus)(\?|$)/i.test(u);
const mdIsPictureOnly = (u) => /^https:\/\/v\.redd\.it\/[^/]+\/DASH_\d+/i.test(u);

if (typeof module !== "undefined" && module.exports) module.exports = { mdXMediaId, mdUpgrades, mdImageKey, mdVideoKey, mdVideoUpgrades, mdIsAudioOnly, mdIsPictureOnly };
