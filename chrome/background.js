// Media Downloader — background service worker.
// 1) The toolbar icon opens (or closes) the app on top of the current page, like Watch Later Manager.
//    The click also gives one-time access to that page (activeTab), which the app uses to scan it.
//    Pages Chrome doesn't let extensions touch (chrome://, the Web Store) get the app in a new tab instead.
// 2) Downloads started by the app are given their file name and folder here.

chrome.action.onClicked.addListener(async (tab) => {
  const src = chrome.runtime.getURL(`app.html?tab=${tab.id}&overlay=1`);
  let site = "";
  try { site = new URL(tab.url || "").hostname; } catch (e) { /* no url */ }
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: mdToggleOverlay, args: [src, chrome.runtime.getManifest().version] });
    await mdLog(site, result);
  } catch (e) {
    await mdLog(site, { result: "opened in a tab", diag: [{ at: Date.now(), what: "couldn't open over the page: " + (e.message || e) }] });
    chrome.tabs.create({ url: chrome.runtime.getURL(`app.html?tab=${tab.id}`), index: tab.index + 1, openerTabId: tab.id });
  }
});

// Troubleshooting log (Settings › Troubleshooting): what happened to the overlay on each click.
async function mdLog(site, res) {
  try {
    const { "md:diag": old = [] } = await chrome.storage.local.get("md:diag");
    const add = (res && res.diag ? res.diag : []).map((d) => ({ ...d, site }));
    add.push({ at: Date.now(), site, what: "icon clicked → " + (res && res.result ? res.result : "?") });
    await chrome.storage.local.set({ "md:diag": old.concat(add).slice(-40) });
  } catch (e) { /* logging is best effort */ }
}

// Runs inside the web page. Adds a full-window glass overlay holding the app in a frame, or removes it.
// Hardened (v1.4.1) so the overlay doesn't vanish or need a second click:
//  - a panel left over from an older version (after an update or reload) is replaced, not just removed;
//  - a panel the site has hidden or pushed off-screen is replaced too;
//  - if the site's own code removes it (React/Next.js pages re-rendering), it's put straight back;
//  - its own tag name and !important styles, so the site's CSS can't hide it;
//  - clicking outside only closes when the click both starts and ends outside the panel.
function mdToggleOverlay(src, version) {
  const TAG = "media-downloader-overlay";
  const diag = (window.__mdDiag = window.__mdDiag || []);
  const note = (what) => diag.push({ at: Date.now(), what });
  const report = (result) => ({ result, diag: diag.splice(0) });
  for (const old of document.querySelectorAll(`${TAG}, #media-downloader-overlay`)) {
    const mine = typeof old.mdClose === "function" && old.dataset.mdv === version; // made by this version, in this session
    let visible = false;
    try {
      const cs = getComputedStyle(old);
      const r = old.getBoundingClientRect();
      visible = old.isConnected && cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.05 && r.width > 50 && r.height > 50 && !old.mdClosing;
    } catch (e) { /* treat as hidden */ }
    if (mine && visible && Date.now() - (old.mdOpenedAt || 0) < 900) return report("ignored (second click right after opening)");
    if (mine && visible) { old.mdClose(false, "icon clicked again"); return report("closed"); }
    note(mine ? "replaced a hidden panel" : "replaced a panel left by an older version");
    if (typeof old.mdClose === "function") old.mdClose(true, "replaced"); else old.remove(); // stale or hidden: replace it
  }

  const host = document.createElement(TAG);
  host.dataset.mdv = version;
  const css = { all: "initial", position: "fixed", inset: "0", "z-index": "2147483647", display: "block", visibility: "visible", opacity: "1",
    transform: "none", filter: "none", "pointer-events": "auto", width: "auto", height: "auto", margin: "0", padding: "0" };
  for (const [k, v] of Object.entries(css)) host.style.setProperty(k, v, "important");
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `
    .ov { position: fixed; inset: 0; display: flex; justify-content: center; padding: 28px; box-sizing: border-box;
      background: rgba(10,10,20,.28); backdrop-filter: blur(14px) saturate(140%); -webkit-backdrop-filter: blur(14px) saturate(140%);
      animation: fade .2s ease; overscroll-behavior: contain; }
    .ov.out { animation: fadeout .16s ease forwards; }
    iframe { width: min(1400px, 100%); height: 100%; border: 0; border-radius: 28px; background: transparent; color-scheme: normal;
      box-shadow: 0 30px 80px rgba(0,0,0,.35); animation: pop .25s cubic-bezier(.2,.9,.3,1.2); }
    @keyframes fade { from { opacity: 0 } to { opacity: 1 } }
    @keyframes fadeout { to { opacity: 0 } }
    @keyframes pop { from { opacity: 0; transform: scale(.97) translateY(8px) } to { opacity: 1; transform: none } }
    @media (max-width: 700px) { .ov { padding: 8px; } }`;
  const ov = document.createElement("div");
  ov.className = "ov";
  const frame = document.createElement("iframe");
  frame.src = src;
  frame.allow = "clipboard-write";
  frame.title = "Media Downloader";
  ov.append(frame);
  root.append(style, ov);

  const where = () => document.documentElement; // outside <body>, which frameworks re-render
  // Put the overlay back if the page's own scripts remove it.
  let restores = 0;
  const guard = new MutationObserver(() => {
    if (host.isConnected || host.mdClosing) return;
    if (++restores > 20) { guard.disconnect(); note("the site kept removing the panel; stopped putting it back"); return; }
    note("the site removed the panel; put it back");
    where().append(host);
  });
  guard.observe(document, { childList: true, subtree: true });

  const onMsg = (e) => { if (e.source === frame.contentWindow && e.data && e.data.md === "close") close(false, "closed from the panel (✕ or Esc)"); };
  // Only a real Esc press closes it (some sites send fake key presses), and not in the first moments.
  const early = () => Date.now() - host.mdOpenedAt < 1500;
  const onKey = (e) => {
    if (e.key !== "Escape") return;
    if (!e.isTrusted) { note("ignored a fake Esc key press sent by the site"); return; }
    if (early()) { note("ignored Esc right after opening"); return; }
    e.stopPropagation(); close(false, "Esc pressed on the page");
  };
  const stopWheel = (e) => { if (e.target === host) e.preventDefault(); }; // don't scroll the page behind the overlay
  function close(now, why) {
    if (host.mdClosing) return;
    if (why) note("closed: " + why);
    host.mdClosing = true;
    guard.disconnect();
    removeEventListener("message", onMsg);
    removeEventListener("keydown", onKey, true);
    if (now) { host.remove(); return; }
    ov.classList.add("out");
    setTimeout(() => host.remove(), 160);
  }
  host.mdClose = close;
  let downOnBackdrop = false;
  ov.addEventListener("mousedown", (e) => { downOnBackdrop = e.target === ov; });
  ov.addEventListener("click", (e) => {
    if (e.target === ov && downOnBackdrop && e.isTrusted && !early()) close(false, "clicked outside the panel");
    downOnBackdrop = false;
  });
  host.addEventListener("wheel", stopWheel, { passive: false });
  addEventListener("message", onMsg);
  addEventListener("keydown", onKey, true); // Esc before the frame has focus
  frame.addEventListener("load", () => frame.focus());
  host.mdOpenedAt = Date.now();
  where().append(host);
  // Note it if something on the site ends up covering the panel.
  let checks = 0;
  const watch = setInterval(() => {
    if (host.mdClosing || !host.isConnected || ++checks > 20) { clearInterval(watch); return; }
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    if (el && el !== host) {
      note(`covered by the site's ${el.localName}${el.id ? "#" + el.id : ""}${typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/)[0] : ""}`);
      clearInterval(watch);
    }
  }, 500);
  return report("opened");
}

// The app writes { name, folder } to session storage under this key just before it starts a download.
function dlKey(url) {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h << 5) + h + url.charCodeAt(i)) | 0;
  return "dl:" + (h >>> 0).toString(36) + ":" + url.length;
}

const clean = (s) => String(s || "").replace(/[\\:*?"<>|\x00-\x1f]+/g, "_").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 150) || "download";

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const keys = [dlKey(item.url || ""), dlKey(item.finalUrl || "")];
  chrome.storage.session.get(keys).then((r) => {
    const p = r[keys[0]] || r[keys[1]];
    if (!p) return suggest(); // not one of ours: keep Chrome's choice
    chrome.storage.session.remove(keys);
    const base = clean((p.name || item.filename).split(/[\\/]/).pop());
    const folder = (p.folder || "").split("/").map(clean).filter(Boolean).join("/");
    suggest({ filename: folder ? folder + "/" + base : base, conflictAction: "uniquify" });
  }).catch(() => suggest());
  return true; // we answer asynchronously
});
