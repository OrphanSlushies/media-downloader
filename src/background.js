// Media Downloader — background service worker.
// 1) The toolbar icon opens (or closes) the app on top of the current page, like Watch Later Manager.
//    The click also gives one-time access to that page (activeTab), which the app uses to scan it.
//    Pages Chrome doesn't let extensions touch (chrome://, the Web Store) get the app in a new tab instead.
// 2) (Chrome build only) download file names are set here; in Firefox app.js names them itself.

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

// Downloads: Firefox has no downloads.onDeterminingFilename, so app.js passes each file's name and folder
// straight to downloads.download (see dlFilename in app.js).

// ── Updates (Firefox) ──
// Firefox reads updates.json from the manifest's update_url (github.com/OrphanSlushies/media-downloader)
// on its own schedule (about:config extensions.update.interval, in seconds). Because we listen for
// onUpdateAvailable, Firefox downloads a new version but waits for us to install it, so we can ask first:
// a notification, a badge on the toolbar icon and an "Install update" bar in the app.
const UPD_KEY = "md:pendingUpdate";
const showBadge = (on) => {
  try {
    chrome.action.setBadgeText({ text: on ? "↑" : "" });
    if (on) chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
  } catch (e) { /* badge is best effort */ }
};
chrome.runtime.onUpdateAvailable.addListener(async (d) => {
  const version = (d && d.version) || "new";
  const { [UPD_KEY]: told } = await chrome.storage.local.get(UPD_KEY);
  await chrome.storage.local.set({ [UPD_KEY]: version });
  showBadge(true);
  if (told === version) return; // already told you about this one
  chrome.notifications.create("md-update", {
    type: "basic", iconUrl: "icons/128.png",
    title: "Media Downloader update ready",
    message: `Version ${version} is ready. Click here to install it now.`,
    priority: 2,
  });
});
const installUpdate = () => chrome.runtime.reload(); // applies the waiting update
chrome.notifications.onClicked.addListener((id) => {
  if (id === "md-update") { chrome.notifications.clear(id); installUpdate(); }
});
chrome.runtime.onMessage.addListener((m) => {
  if (m && m.type === "md:installUpdate") installUpdate();
});
chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.remove(UPD_KEY);
  showBadge(false);
});
chrome.runtime.onStartup.addListener(async () => {
  const { [UPD_KEY]: v } = await chrome.storage.local.get(UPD_KEY);
  showBadge(!!v && v !== chrome.runtime.getManifest().version);
});
