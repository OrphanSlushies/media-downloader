/*!
 * App Dev Kit UI (GlassUI) \u2014 the "liquid glass" theme and components from
 * Watch Later & Playlist Manager v1.3.1, plus the Clean look from Clean UI Kit v1.0.0.
 * One set of components, two looks: Glass (default) or Clean (class "clean" on the panel).
 *
 * Works in: Chrome, Edge and Firefox extension pages, Windows (Electron) and Android (WebView) app windows,
 * extension pages (popup / options / side panel / tab), content scripts
 * (isolated or MAIN world), and inside a Shadow DOM overlay on any website.
 * Never uses innerHTML (sites like YouTube enforce Trusted Types).
 *
 * Usage:  GlassUI.injectStyles(document)  or  GlassUI.injectStyles(shadowRoot)
 *         then build UI with GlassUI.h(...) and the components below.
 */
(function (global) {
  "use strict";

  const KIT_VERSION = "2.1.0";
  const CSS = "/*! App Dev Kit v2.1.0 UI: Glass look (Watch Later & Playlist Manager v1.3.1) + Clean look (Clean UI Kit v1.0.0) */\n:host { all: initial; }\n* { box-sizing: border-box; }\n\n/* \u2500\u2500 Launcher: floating glass pill \u2500\u2500 */\n.launch { position: fixed; right: 24px; bottom: 24px; z-index: 2147483000; font: 600 14px \"YouTube Sans\", Roboto, Arial, sans-serif;\n  display: flex; align-items: center; gap: 10px; padding: 11px 20px 11px 14px; border-radius: 999px; cursor: pointer;\n  color: #fff; background: linear-gradient(135deg, rgba(255,70,70,.78), rgba(190,0,20,.72));\n  border: 1px solid rgba(255,255,255,.45); backdrop-filter: blur(18px) saturate(180%); -webkit-backdrop-filter: blur(18px) saturate(180%);\n  box-shadow: inset 0 1px 0 rgba(255,255,255,.55), inset 0 -1px 0 rgba(0,0,0,.15), 0 10px 30px rgba(204,0,0,.35);\n  transition: transform .2s ease, box-shadow .2s ease; }\n.launch:hover { transform: translateY(-2px); box-shadow: inset 0 1px 0 rgba(255,255,255,.6), 0 14px 36px rgba(204,0,0,.45); }\n.launch .ico { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-size: 13px;\n  background: rgba(255,255,255,.25); box-shadow: inset 0 1px 0 rgba(255,255,255,.5); }\n\n/* \u2500\u2500 Overlay + glass panel \u2500\u2500 */\n.overlay { position: fixed; inset: 0; z-index: 2147483001; display: flex; align-items: stretch; justify-content: center; padding: 28px;\n  font: 14px Roboto, \"Segoe UI\", Arial, sans-serif; background: rgba(10,10,20,.28);\n  backdrop-filter: blur(10px) saturate(130%); -webkit-backdrop-filter: blur(10px) saturate(130%); animation: fade .2s ease; }\n@keyframes fade { from { opacity: 0 } to { opacity: 1 } }\n@keyframes pop { from { opacity: 0; transform: scale(.97) translateY(8px) } to { opacity: 1; transform: none } }\n\n.panel { --fg:#111; --mut:rgba(20,20,30,.62); --line:rgba(255,255,255,.55); --hair:rgba(0,0,0,.08);\n  --glass:rgba(255,255,255,.42); --glass2:rgba(255,255,255,.62); --hover:rgba(255,255,255,.55); --acc:#0a72e8; --acc2:#5aa9ff;\n  --sel:rgba(10,114,232,.16); --sheen:rgba(255,255,255,.75);\n  position: relative; color: var(--fg); width: min(1300px, 100%); border-radius: 28px; display: flex; flex-direction: column; overflow: hidden;\n  background: linear-gradient(145deg, rgba(255,255,255,.62), rgba(255,255,255,.34) 45%, rgba(235,240,255,.42));\n  backdrop-filter: blur(40px) saturate(190%); -webkit-backdrop-filter: blur(40px) saturate(190%);\n  border: 1px solid var(--line);\n  box-shadow: inset 0 1px 0 var(--sheen), inset 0 0 0 1px rgba(255,255,255,.15), 0 30px 80px rgba(0,0,0,.35);\n  animation: pop .25s cubic-bezier(.2,.9,.3,1.2); }\n.panel::before { content: \"\"; position: absolute; inset: 0 0 auto 0; height: 140px; pointer-events: none; border-radius: 28px 28px 0 0;\n  background: linear-gradient(180deg, rgba(255,255,255,.45), rgba(255,255,255,0)); }\n.panel.dark { --fg:#f3f3f5; --mut:rgba(235,235,245,.6); --line:rgba(255,255,255,.16); --hair:rgba(255,255,255,.07);\n  --glass:rgba(255,255,255,.05); --glass2:rgba(255,255,255,.09); --hover:rgba(255,255,255,.08); --acc:#3ea6ff; --acc2:#8fd0ff;\n  --sel:rgba(62,166,255,.16); --sheen:rgba(255,255,255,.12);\n  background: linear-gradient(145deg, rgba(24,24,28,.84), rgba(12,12,14,.8) 50%, rgba(18,19,26,.82)); }\n.panel.dark::before { background: linear-gradient(180deg, rgba(255,255,255,.04), rgba(255,255,255,0)); }\n.panel > * { position: relative; }\n\nheader { display: flex; align-items: center; gap: 10px; padding: 18px 22px 14px; }\nheader h1 { font: 700 22px \"YouTube Sans\", Roboto, Arial, sans-serif; margin: 0; letter-spacing: -.2px; }\nheader .count { color: var(--mut); padding: 3px 10px; border-radius: 999px; background: var(--glass); border: 1px solid var(--line); font-size: 12px; }\nheader .sp { flex: 1; }\n\n/* \u2500\u2500 Glass controls \u2500\u2500 */\nbutton, select, input { font: inherit; color: inherit; }\nbutton, select, input[type=search] { border-radius: 999px; border: 1px solid var(--line); background: var(--glass);\n  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); box-shadow: inset 0 1px 0 var(--sheen), 0 1px 2px rgba(0,0,0,.06);\n  transition: background .15s, transform .15s, box-shadow .15s; }\nbutton { padding: 7px 15px; cursor: pointer; font-weight: 500; }\nbutton:hover:not(:disabled) { background: var(--hover); transform: translateY(-1px); }\nbutton:active:not(:disabled) { transform: translateY(0); }\nbutton:disabled { opacity: .4; cursor: default; }\nbutton.icon { width: 34px; height: 34px; padding: 0; display: grid; place-items: center; }\nbutton.danger { color: #fff; border-color: rgba(255,255,255,.35); background: linear-gradient(135deg, #ff4b4b, #c4001a);\n  box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 6px 18px rgba(220,0,30,.35); }\nbutton.danger:hover:not(:disabled) { background: linear-gradient(135deg, #ff5f5f, #d6001d); }\nbutton.link { background: none; border: 0; box-shadow: none; padding: 2px 6px; color: var(--acc); backdrop-filter: none; }\nselect { padding: 7px 12px; cursor: pointer; appearance: none; -webkit-appearance: none; padding-right: 28px;\n  background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);\n  background-position: calc(100% - 15px) 52%, calc(100% - 10px) 52%; background-size: 5px 5px; background-repeat: no-repeat; }\nselect option { color: #111; background: #fff; }\ninput[type=search] { padding: 9px 16px; outline: none; }\ninput[type=search]:focus, select:focus { border-color: var(--acc); box-shadow: inset 0 1px 0 var(--sheen), 0 0 0 3px var(--sel); }\ninput[type=search]::placeholder { color: var(--mut); }\ninput[type=checkbox] { width: 17px; height: 17px; cursor: pointer; accent-color: var(--acc); }\n\n/* \u2500\u2500 Big progress card \u2500\u2500 */\n.progress { margin: 0 22px 12px; padding: 14px 18px 16px; border-radius: 20px; display: none;\n  background: var(--glass2); border: 1px solid var(--line); box-shadow: inset 0 1px 0 var(--sheen), 0 8px 24px rgba(0,0,0,.12); }\n.progress.on { display: block; animation: pop .2s ease; }\n.progress .top { display: flex; align-items: baseline; gap: 12px; margin-bottom: 10px; }\n.progress .lbl { font-weight: 600; font-size: 15px; }\n.progress .nums { margin-left: auto; color: var(--mut); font-variant-numeric: tabular-nums; }\n.progress .pct { font: 700 26px \"YouTube Sans\", Roboto, Arial, sans-serif; font-variant-numeric: tabular-nums; min-width: 72px; text-align: right; }\n.track { position: relative; height: 16px; border-radius: 999px; overflow: hidden; background: rgba(0,0,0,.1);\n  box-shadow: inset 0 1px 3px rgba(0,0,0,.18), 0 1px 0 rgba(255,255,255,.4); }\n.panel.dark .track { background: rgba(255,255,255,.08); }\n.fill { position: absolute; inset: 0 auto 0 0; width: 0; border-radius: inherit; transition: width .35s ease;\n  background: linear-gradient(90deg, var(--acc), var(--acc2)); box-shadow: 0 0 16px var(--acc2), inset 0 1px 0 rgba(255,255,255,.55); }\n.fill.red { background: linear-gradient(90deg, #e0001b, #ff6b6b); box-shadow: 0 0 16px rgba(255,80,80,.7), inset 0 1px 0 rgba(255,255,255,.5); }\n.fill::after { content: \"\"; position: absolute; inset: 0; border-radius: inherit;\n  background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,.55) 50%, transparent 70%); background-size: 200% 100%; animation: shine 1.4s linear infinite; }\n.fill.indet { width: 35% !important; animation: slide 1.2s ease-in-out infinite; }\n@keyframes shine { from { background-position: 150% 0 } to { background-position: -50% 0 } }\n@keyframes slide { 0% { left: -35% } 100% { left: 100% } }\n\n/* \u2500\u2500 Layout \u2500\u2500 */\n.body { flex: 1; display: flex; min-height: 0; gap: 12px; padding: 0 14px 0 14px; }\naside, main { background: var(--glass); border: 1px solid var(--line); border-radius: 20px; box-shadow: inset 0 1px 0 var(--sheen); }\naside { width: 272px; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }\naside .head { padding: 14px; display: flex; flex-direction: column; gap: 10px; border-bottom: 1px solid var(--hair); }\naside .head .row { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }\n.chans { overflow: auto; flex: 1; padding: 6px; }\n.chan { display: flex; align-items: center; gap: 9px; padding: 7px 10px; cursor: pointer; border-radius: 12px; transition: background .12s; }\n.chan:hover { background: var(--hover); }\n.chan .n { margin-left: auto; color: var(--mut); font-size: 11px; padding: 1px 8px; border-radius: 999px; background: var(--glass); }\n.chan span.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\nmain { flex: 1; display: flex; flex-direction: column; min-width: 0; overflow: hidden; }\n.filters { display: flex; flex-wrap: wrap; gap: 8px; padding: 14px; align-items: center; border-bottom: 1px solid var(--hair); }\n.filters input[type=search] { flex: 1 1 300px; }\n.chips { display: flex; gap: 2px; flex-wrap: wrap; padding: 3px; border-radius: 999px; background: rgba(0,0,0,.06); border: 1px solid var(--line); }\n.panel.dark .chips { background: rgba(0,0,0,.25); }\n.chip { border: 0; background: transparent; box-shadow: none; padding: 5px 12px; backdrop-filter: none; font-size: 13px; }\n.chip:hover:not(:disabled) { transform: none; }\n.chip.on { background: var(--glass2); box-shadow: inset 0 1px 0 var(--sheen), 0 2px 8px rgba(0,0,0,.15); font-weight: 600; }\n.bar { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--hair); flex-wrap: wrap; }\n.bar .info { color: var(--mut); padding: 0 4px; }\n.bar .sp { flex: 1; }\n.list { flex: 1; overflow: auto; padding: 6px; }\n.list::-webkit-scrollbar, .chans::-webkit-scrollbar { width: 10px; }\n.list::-webkit-scrollbar-thumb, .chans::-webkit-scrollbar-thumb { background: rgba(127,127,127,.35); border-radius: 999px; border: 3px solid transparent; background-clip: content-box; }\n.row { display: grid; grid-template-columns: 28px 128px 1fr auto; gap: 14px; align-items: center; padding: 8px 10px; margin-bottom: 2px;\n  border-radius: 14px; border: 1px solid transparent; transition: background .12s, border-color .12s; content-visibility: auto; contain-intrinsic-size: 88px; }\n.row:hover { background: var(--hover); border-color: var(--line); }\n.row.sel { background: var(--sel); border-color: rgba(62,140,255,.35); }\n.row img, .row .noimg { width: 128px; height: 72px; object-fit: cover; border-radius: 10px; display: block;\n  background: linear-gradient(135deg, rgba(127,127,127,.25), rgba(127,127,127,.1)); box-shadow: 0 2px 8px rgba(0,0,0,.15); }\n.row .t { font-weight: 500; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.35; }\n.row .t a { color: inherit; text-decoration: none; }\n.row .t a:hover { text-decoration: underline; }\n.row .m { color: var(--mut); font-size: 12px; margin-top: 4px; }\n.row .d { font-size: 12px; font-variant-numeric: tabular-nums; padding: 2px 8px; border-radius: 8px; background: var(--glass); border: 1px solid var(--line); }\n.row .d:empty { display: none; }\n.badge { display: inline-block; font-size: 11px; font-weight: 600; padding: 1px 8px; border-radius: 999px; margin-right: 6px;\n  color: #fff; background: linear-gradient(135deg, #ff4b4b, #c4001a); }\n.empty { padding: 48px; text-align: center; color: var(--mut); }\n.more { display: block; margin: 12px auto; }\nfooter { padding: 10px 22px 14px; display: flex; gap: 12px; align-items: center; min-height: 40px; }\nfooter .msg { flex: 1; color: var(--mut); }\nfooter .msg.err { color: #ff3b30; font-weight: 500; }\n\n/* \u2500\u2500 Dialog \u2500\u2500 */\n.modal { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 5;\n  background: rgba(0,0,0,.25); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); border-radius: 28px; animation: fade .15s ease; }\n.dialog { color: var(--fg); border-radius: 24px; padding: 24px; width: min(520px, 92%); max-height: 80%; overflow: auto;\n  background: var(--glass2); border: 1px solid var(--line); backdrop-filter: blur(30px) saturate(180%); -webkit-backdrop-filter: blur(30px) saturate(180%);\n  box-shadow: inset 0 1px 0 var(--sheen), 0 20px 60px rgba(0,0,0,.35); animation: pop .2s ease; }\n.panel:not(.dark) .dialog { background: rgba(255,255,255,.82); }\n.panel.dark .dialog { background: rgba(26,26,30,.92); }\n.dialog h2 { margin: 0 0 12px; font-size: 19px; }\n.dialog ul { margin: 8px 0; padding-left: 18px; color: var(--mut); }\n.dialog .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }\nlabel.inline { display: flex; gap: 8px; align-items: center; margin-top: 12px; }\n  \n/* \u2500\u2500 v1.2: playlists column, settings, stop button \u2500\u2500 */\naside { width: 240px; }\naside.pls { width: 230px; }\n.pls .list2 { overflow: auto; flex: 1; padding: 6px; }\n.pls .sec { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; color: var(--mut); padding: 12px 10px 4px; }\n.pl { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 12px; cursor: pointer; border: 1px solid transparent; transition: background .12s; }\n.pl:hover { background: var(--hover); }\n.pl.on { background: var(--glass2); border-color: var(--line); box-shadow: inset 0 1px 0 var(--sheen), 0 2px 10px rgba(0,0,0,.12); font-weight: 600; }\n.pl.dis { opacity: .5; cursor: default; }\n.pl .ic { width: 24px; height: 24px; flex: none; display: grid; place-items: center; border-radius: 8px; font-size: 12px;\n  background: var(--glass); border: 1px solid var(--line); }\n.pl .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }\n.pl .n { color: var(--mut); font-size: 11px; font-weight: 400; }\n.pls .note { color: var(--mut); font-size: 12px; padding: 10px; }\nheader h1 { max-width: 46%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.priv { font-size: 12px; color: var(--mut); padding: 3px 10px; border-radius: 999px; background: var(--glass); border: 1px solid var(--line); }\n.priv:empty { display: none; }\n.progress .stop { margin-left: 14px; align-self: center; }\ninput[type=text], textarea { width: 100%; border-radius: 12px; border: 1px solid var(--line); background: var(--glass); padding: 9px 12px; outline: none;\n  box-shadow: inset 0 1px 0 var(--sheen); font: inherit; color: inherit; }\ninput[type=text]:focus, textarea:focus { border-color: var(--acc); box-shadow: inset 0 1px 0 var(--sheen), 0 0 0 3px var(--sel); }\ntextarea { min-height: 96px; resize: vertical; }\n.field { display: flex; flex-direction: column; gap: 6px; margin-top: 14px; }\n.field > span { font-size: 12px; color: var(--mut); font-weight: 600; }\n.dialog select { width: 100%; }\n.dialog p { color: var(--mut); margin: 8px 0; line-height: 1.45; }\n.danger-zone { margin-top: 22px; padding-top: 16px; border-top: 1px solid var(--hair); display: flex; justify-content: space-between; align-items: center; gap: 12px; }\n.danger-zone div { color: var(--mut); font-size: 13px; }\n.radio { display: flex; gap: 8px; align-items: center; margin-top: 8px; cursor: pointer; }\n\n/* \u2500\u2500 Glass checkboxes & radios \u2500\u2500 */\n.panel { --box: rgba(0,0,0,.24); }\n.panel.dark { --box: rgba(255,255,255,.32); }\ninput[type=checkbox], input[type=radio] { appearance: none; -webkit-appearance: none; margin: 0; flex: none; width: 18px; height: 18px;\n  display: inline-grid; place-content: center; cursor: pointer; border: 1.5px solid var(--box); border-radius: 6px;\n  background: var(--glass); box-shadow: inset 0 1px 0 var(--sheen), 0 1px 2px rgba(0,0,0,.08);\n  transition: background .15s, border-color .15s, box-shadow .15s; }\ninput[type=radio] { border-radius: 50%; }\ninput[type=checkbox]:hover, input[type=radio]:hover { border-color: var(--acc); }\ninput[type=checkbox]:focus-visible, input[type=radio]:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--sel); }\ninput[type=checkbox]::before { content: \"\"; width: 10px; height: 10px; background: #fff; transform: scale(0); transition: transform .12s ease;\n  clip-path: polygon(14% 44%, 0 65%, 42% 100%, 100% 22%, 84% 6%, 40% 66%); }\ninput[type=radio]::before { content: \"\"; width: 8px; height: 8px; border-radius: 50%; background: #fff; transform: scale(0); transition: transform .12s ease; }\ninput[type=checkbox]:checked, input[type=radio]:checked { border-color: transparent;\n  background: linear-gradient(135deg, var(--acc), var(--acc2)); box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 2px 10px var(--sel), 0 0 10px rgba(62,150,255,.35); }\ninput[type=checkbox]:checked::before, input[type=radio]:checked::before { transform: scale(1); }\ninput:disabled { opacity: .4; cursor: default; }\n\n/* \u2500\u2500 Glass dropdowns \u2500\u2500 */\n.gsel { display: inline-flex; align-items: center; justify-content: space-between; gap: 10px; white-space: nowrap; }\n.gsel .gs-c { opacity: .6; font-size: 11px; }\n.dialog .gsel { width: 100%; padding: 9px 14px; border-radius: 12px; }\n.menu { --fg:#111; --sel:rgba(10,114,232,.14); --acc:#0a72e8;\n  position: fixed; z-index: 50; max-height: 340px; overflow: auto; padding: 6px; border-radius: 16px;\n  font: 14px Roboto, \"Segoe UI\", Arial, sans-serif; color: var(--fg);\n  background: rgba(255,255,255,.74); border: 1px solid rgba(255,255,255,.75);\n  backdrop-filter: blur(30px) saturate(190%); -webkit-backdrop-filter: blur(30px) saturate(190%);\n  box-shadow: inset 0 1px 0 rgba(255,255,255,.85), 0 18px 44px rgba(0,0,0,.28); }\n.menu.dark { --fg:#f3f3f5; --sel:rgba(62,166,255,.22); --acc:#3ea6ff;\n  background: rgba(24,24,28,.92); border-color: rgba(255,255,255,.12); box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 18px 44px rgba(0,0,0,.55); }\n.menu .opt { display: flex; gap: 8px; align-items: center; padding: 8px 14px 8px 8px; border-radius: 10px; cursor: pointer; white-space: nowrap; }\n.menu .opt:hover { background: var(--sel); }\n.menu .opt.on { font-weight: 600; }\n.menu .tick { width: 16px; text-align: center; color: var(--acc); }\n.menu::-webkit-scrollbar { width: 10px; }\n.menu::-webkit-scrollbar-thumb { background: rgba(127,127,127,.35); border-radius: 999px; border: 3px solid transparent; background-clip: content-box; }\n.bar button { padding: 6px 13px; font-size: 13px; }\nheader a button { color: var(--fg); }\n.panel > .menu { position: absolute; }\n\n/* \u2500\u2500 v1.3: version badge, theme switch, history \u2500\u2500 */\n.ver { font-size: 11px; font-weight: 700; letter-spacing: .02em; padding: 3px 9px; border-radius: 999px; color: #fff;\n  background: linear-gradient(135deg, var(--acc), var(--acc2)); box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 2px 8px var(--sel); }\n.seg .chip { padding: 4px 10px; font-size: 12px; }\nbutton.primary { color: #fff; border-color: rgba(255,255,255,.35); background: linear-gradient(135deg, var(--acc), #2a66d9);\n  box-shadow: inset 0 1px 0 rgba(255,255,255,.45), 0 6px 18px rgba(30,110,240,.35); }\nbutton.primary:hover:not(:disabled) { background: linear-gradient(135deg, var(--acc2), var(--acc)); }\n.pl.rm .ic { color: var(--acc); font-weight: 700; }\n.panel.dark .chip.on { background: rgba(255,255,255,.14); box-shadow: inset 0 1px 0 rgba(255,255,255,.25), 0 2px 10px rgba(0,0,0,.35); }\n.seg .chip.on { color: var(--acc); }\n.pls .list2::-webkit-scrollbar { width: 10px; }\n.pls .list2::-webkit-scrollbar-track { background: transparent; }\n.pls .list2::-webkit-scrollbar-thumb { background: rgba(127,127,127,.35); border-radius: 999px; border: 3px solid transparent; background-clip: content-box; }\n\n/* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n   Kit additions (not in Watch Later Manager): page mode, for extension pages\n   (popup, options page, side panel, full tab), where there is no web page\n   behind the glass. A soft colour field gives the blur something to work with.\n   \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n.panel { font: 14px Roboto, \"Segoe UI\", Arial, sans-serif; }\nhtml.gl-page, html.gl-page body { margin: 0; min-height: 100%; height: 100%; }\nhtml.gl-page body { overflow: hidden; }\n.gl-bg { position: fixed; inset: 0; z-index: 0; pointer-events: none;\n  background:\n    radial-gradient(circle at 12% 18%, rgba(255, 95, 120, .55), transparent 38%),\n    radial-gradient(circle at 88% 12%, rgba(80, 160, 255, .55), transparent 42%),\n    radial-gradient(circle at 72% 88%, rgba(110, 225, 190, .5), transparent 42%),\n    radial-gradient(circle at 18% 92%, rgba(255, 190, 90, .45), transparent 38%),\n    #e8ebf4; }\nhtml.gl-page:has(.panel.dark) .gl-bg {\n  background:\n    radial-gradient(circle at 12% 18%, rgba(200, 40, 80, .45), transparent 38%),\n    radial-gradient(circle at 88% 12%, rgba(40, 100, 220, .45), transparent 42%),\n    radial-gradient(circle at 72% 88%, rgba(30, 150, 120, .4), transparent 42%),\n    radial-gradient(circle at 18% 92%, rgba(200, 120, 30, .35), transparent 38%),\n    #0c0e15; }\n/* Full-window panel (side panel, tab, options page) */\n.panel.full { position: relative; z-index: 1; width: auto; height: calc(100vh - 28px); margin: 14px; }\n/* Compact panel for a toolbar popup (Chrome caps popups at 800\u00d7600) */\n.panel.popup { position: relative; z-index: 1; width: 380px; max-height: 580px; margin: 10px; }\n.panel.popup .body { padding-bottom: 12px; }\n/* Simple single-column content area */\n.stack { display: flex; flex-direction: column; gap: 10px; padding: 0 14px 14px; min-height: 0; flex: 1; overflow: auto; }\n.card { background: var(--glass); border: 1px solid var(--line); border-radius: 20px; box-shadow: inset 0 1px 0 var(--sheen); padding: 14px; }\n.card h3 { margin: 0 0 8px; font-size: 15px; }\n.muted { color: var(--mut); }\n.row-flex { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }\n.stack::-webkit-scrollbar { width: 10px; }\n.stack::-webkit-scrollbar-thumb { background: rgba(127,127,127,.35); border-radius: 999px; border: 3px solid transparent; background-clip: content-box; }\n\n/* Firefox has no ::-webkit-scrollbar: give it the same thin scrollbars (App Dev Kit v2.1.0).\n   Scoped so Chrome and Edge keep their ::-webkit-scrollbar styling. */\n@supports not selector(::-webkit-scrollbar) {\n  .panel, .panel *, .menu, html.gl-page, html.gl-page body { scrollbar-width: thin; scrollbar-color: rgba(127,127,127,.45) transparent; }\n}\n\n/* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n   Clean look (from Clean UI Kit v1.0.0 / ROM Tools 2.x), as a second look for\n   the same components. Turn it on with the class \"clean\" on the .panel\n   (GlassUI.lookSwitch does this for you). Flat cards, macOS-style buttons,\n   no blur: cheaper to draw and easier to read. Colours from ui/clean/tokens.\n   \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */\n.panel.clean { --fg:#1D1D1F; --mut:#6E6E73; --line:#00000016; --hair:#0000000F; --glass:#FFFFFF; --glass2:#FFFFFF;\n  --hover:#0000000A; --acc:#007AFF; --acc2:#007AFF; --sel:#007AFF1A; --sheen:transparent; --box:#00000040;\n  --btn:#FFFFFF; --btn-edge:#00000028; --btn-hover:#F8F8F9; --btn-press:#E8E8EB; --seg-track:#00000012; --seg-on:#FFFFFF;\n  --track:#00000016; --field:#FFFFFF; --field-edge:#00000028; --card:#FFFFFF; --good:#28B44B; --warn:#E68C00; --bad:#E6322D;\n  font: 13.5px/1.4 \"Segoe UI Variable\", \"Segoe UI\", system-ui, -apple-system, Roboto, Inter, sans-serif;\n  border-radius: 12px; background: #F6F6F7; border: 1px solid #00000020; backdrop-filter: none; -webkit-backdrop-filter: none;\n  box-shadow: 0 10px 30px rgba(0,0,0,.12); animation: none; }\n.panel.clean.dark { --fg:#ECECEE; --mut:#98989E; --line:#FFFFFF18; --hair:#FFFFFF14; --glass:#2C2C30; --glass2:#2C2C30;\n  --hover:#FFFFFF0D; --acc:#0A84FF; --acc2:#0A84FF; --sel:#0A84FF26; --box:#FFFFFF40;\n  --btn:#56565C; --btn-edge:#FFFFFF28; --btn-hover:#626268; --btn-press:#707076; --seg-track:#FFFFFF16; --seg-on:#626268;\n  --track:#FFFFFF22; --field:#1E1E21; --field-edge:#FFFFFF26; --card:#2C2C30; --good:#30D158; --warn:#FF9F0A; --bad:#FF453A;\n  background: #1C1C1F; }\n.panel.clean::before { display: none; }\n.panel.clean.full { border-radius: 12px; }\n.panel.clean header h1 { font: 600 20px/1.2 \"Segoe UI Variable Display\", \"Segoe UI\", system-ui, sans-serif; letter-spacing: 0; }\n\n/* cards and columns */\n.panel.clean aside, .panel.clean main, .panel.clean .card { background: var(--card); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 1px 2px rgba(0,0,0,.05); }\n.panel.clean.dark aside, .panel.clean.dark main, .panel.clean.dark .card { box-shadow: none; }\n.panel.clean .row { border-radius: 6px; }\n.panel.clean .row.sel { background: var(--sel); border-color: transparent; }\n.panel.clean .row img, .panel.clean .row .noimg { border-radius: 6px; box-shadow: none; }\n.panel.clean .row .d, .panel.clean header .count, .panel.clean .priv { background: var(--seg-track); border-color: transparent; }\n.panel.clean .pl { border-radius: 6px; }\n.panel.clean .pl.on { background: var(--sel); border-color: transparent; box-shadow: none; color: var(--acc); }\n.panel.clean .pl .ic { border-radius: 6px; background: var(--seg-track); border-color: transparent; }\n\n/* buttons */\n.panel.clean button, .panel.clean select { border-radius: 6px; border: 1px solid var(--btn-edge); background: var(--btn);\n  backdrop-filter: none; -webkit-backdrop-filter: none; box-shadow: 0 1px 1px rgba(0,0,0,.06); }\n.panel.clean button { padding: 5px 13px; min-height: 28px; }\n.panel.clean button:hover:not(:disabled) { background: var(--btn-hover); transform: none; }\n.panel.clean button:active:not(:disabled) { background: var(--btn-press); }\n.panel.clean button.primary { color: #fff; border-color: transparent; background: var(--acc); box-shadow: 0 1px 2px rgba(0,0,0,.15); }\n.panel.clean button.primary:hover:not(:disabled) { background: var(--acc); filter: brightness(1.08); }\n.panel.clean button.danger { color: #fff; border-color: transparent; background: var(--bad); box-shadow: 0 1px 2px rgba(0,0,0,.15); }\n.panel.clean button.danger:hover:not(:disabled) { background: var(--bad); filter: brightness(1.08); }\n.panel.clean button.link { background: none; border: 0; box-shadow: none; color: var(--acc); }\n.panel.clean button.icon { width: 32px; height: 28px; }\n\n/* segmented control and chips */\n.panel.clean .chips { border-radius: 7px; padding: 2px; background: var(--seg-track); border: 0; }\n.panel.clean .chip { border-radius: 5px; border: 0; background: transparent; box-shadow: none; min-height: 24px; padding: 3px 11px; }\n.panel.clean .chip:hover:not(:disabled) { background: transparent; }\n.panel.clean .chip.on, .panel.clean.dark .chip.on { background: var(--seg-on); color: var(--fg); box-shadow: 0 1px 2px rgba(0,0,0,.18); font-weight: 600; }\n\n/* fields */\n.panel.clean input[type=search], .panel.clean input[type=text], .panel.clean textarea { border-radius: 6px; border: 1px solid var(--field-edge);\n  background: var(--field); box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding: 6px 10px; }\n.panel.clean input[type=search]:focus, .panel.clean input[type=text]:focus, .panel.clean textarea:focus, .panel.clean select:focus {\n  border-color: var(--acc); box-shadow: 0 0 0 3px var(--sel); }\n\n/* checkboxes and radios */\n.panel.clean input[type=checkbox], .panel.clean input[type=radio] { width: 16px; height: 16px; border-radius: 4px; border: 1px solid var(--box); background: var(--field); box-shadow: none; }\n.panel.clean input[type=radio] { border-radius: 50%; }\n.panel.clean input[type=checkbox]:checked, .panel.clean input[type=radio]:checked { background: var(--acc); border-color: transparent; box-shadow: none; }\n.panel.clean input[type=checkbox]::before { width: 9px; height: 9px; }\n\n/* progress card */\n.panel.clean .progress { border-radius: 10px; background: var(--card); box-shadow: 0 1px 2px rgba(0,0,0,.06); }\n.panel.clean .progress .pct { font: 600 22px \"Segoe UI Variable Display\", \"Segoe UI\", system-ui, sans-serif; }\n.panel.clean .track, .panel.clean.dark .track { height: 10px; background: var(--track); box-shadow: none; }\n.panel.clean .fill { background: var(--acc); box-shadow: none; }\n.panel.clean .fill.red { background: var(--bad); box-shadow: none; }\n.panel.clean .fill::after { display: none; }\n\n/* labels */\n.panel.clean .ver { background: var(--acc); box-shadow: none; border-radius: 5px; }\n.panel.clean .badge { background: var(--bad); border-radius: 5px; }\n\n/* dialogs and dropdown menus */\n.panel.clean .modal { border-radius: 12px; backdrop-filter: none; -webkit-backdrop-filter: none; background: rgba(0,0,0,.28); }\n.panel.clean .dialog, .panel.clean:not(.dark) .dialog, .panel.clean.dark .dialog { border-radius: 12px; background: var(--glass2);\n  backdrop-filter: none; -webkit-backdrop-filter: none; box-shadow: 0 20px 50px rgba(0,0,0,.3); }\n.panel.clean .dialog .gsel { border-radius: 6px; }\n.menu.clean { border-radius: 8px; padding: 4px; background: #FFFFFF; border: 1px solid #00000020; backdrop-filter: none; -webkit-backdrop-filter: none;\n  box-shadow: 0 10px 28px rgba(0,0,0,.18); --acc:#007AFF; --sel:#007AFF; font: 13.5px \"Segoe UI Variable\", \"Segoe UI\", system-ui, sans-serif; }\n.menu.clean.dark { background: #2C2C30; border-color: #FFFFFF20; --acc:#0A84FF; --sel:#0A84FF; }\n.menu.clean .opt { border-radius: 5px; padding: 5px 12px 5px 6px; }\n.menu.clean .opt:hover { color: #fff; }\n.menu.clean .opt:hover .tick { color: #fff; }\n\n/* page background: flat instead of colour blobs */\nhtml.gl-page:has(.panel.clean) .gl-bg { background: #EAEAED; }\nhtml.gl-page:has(.panel.clean.dark) .gl-bg { background: #141416; }\n";

  // \u2500\u2500 DOM builder: h("button", { class: "danger", onclick: fn }, "Remove") \u2500\u2500
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k in el) el[k] = v;
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : String(c));
    }
    return el;
  }

  // Adds the theme stylesheet to a Document or a ShadowRoot (once).
  function injectStyles(target) {
    target = target || document;
    const holder = target.head || target;
    if (holder.querySelector && holder.querySelector("style[data-glass-ui]")) return;
    const st = document.createElement("style");
    st.setAttribute("data-glass-ui", KIT_VERSION);
    st.textContent = CSS;
    holder.append(st);
  }

  // \u2500\u2500 Glass dropdown (replaces native <select>, whose popup can't be styled) \u2500\u2500
  // select([["value","Label"], ...], currentValue, onChange) -> button with .val() and .set(v)
  let openMenu = null;
  const watchedRoots = new WeakSet();
  let globalListeners = false;

  function closeMenus() {
    if (openMenu) {
      openMenu.remove();
      openMenu = null;
    }
  }

  function watchRoot(rootNode) {
    if (!globalListeners) {
      document.addEventListener("click", closeMenus);
      window.addEventListener("resize", closeMenus);
      globalListeners = true;
    }
    if (rootNode && !watchedRoots.has(rootNode)) {
      rootNode.addEventListener("scroll", (e) => { if (!openMenu || !openMenu.contains(e.target)) closeMenus(); }, true);
      watchedRoots.add(rootNode);
    }
  }

  function select(opts, cur, onChange) {
    let value = cur != null && opts.some((o) => o[0] === cur) ? cur : opts[0][0];
    const lbl = h("span", { class: "gs-l" });
    const btn = h("button", { type: "button", class: "gsel" }, lbl, h("span", { class: "gs-c" }, "\u25be"));
    const set = (v, fire) => {
      value = v;
      const o = opts.find((x) => x[0] === v);
      lbl.textContent = o ? o[1] : "";
      if (fire && onChange) onChange(v);
    };
    set(value);
    btn.val = () => value;
    btn.set = (v) => set(v, false);
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (openMenu && openMenu._owner === btn) return closeMenus();
      closeMenus();
      watchRoot(btn.getRootNode());
      const pnl = btn.closest(".panel");
      const r = btn.getBoundingClientRect();
      const menu = h("div", { class: "menu" + (pnl && pnl.classList.contains("dark") ? " dark" : "") + (pnl && pnl.classList.contains("clean") ? " clean" : ""), role: "listbox" },
        opts.map(([v, l]) =>
          h("div", { class: "opt" + (v === value ? " on" : ""), role: "option",
            onclick: (ev) => { ev.stopPropagation(); closeMenus(); if (v !== value) set(v, true); btn.focus(); } },
            h("span", { class: "tick" }, v === value ? "\u2713" : ""), l)));
      menu._owner = btn;
      menu.style.minWidth = r.width + "px";
      // Anchored inside the panel so it layers correctly with the glass.
      (pnl || document.body).append(menu);
      const pr = pnl ? pnl.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      const mh = menu.offsetHeight;
      const below = pr.bottom - r.bottom;
      const above = r.top - pr.top;
      const up = below < mh + 10 && above > below;
      menu.style.maxHeight = Math.max(120, Math.min(340, (up ? above : below) - 16)) + "px";
      const h2 = menu.offsetHeight;
      const sx = pnl ? pnl.scrollLeft : scrollX;
      const sy = pnl ? pnl.scrollTop : scrollY;
      if (!pnl) menu.style.position = "absolute";
      menu.style.left = sx + Math.max(8, Math.min(r.left - pr.left, pr.right - pr.left - menu.offsetWidth - 8)) + "px";
      menu.style.top = sy + (up ? r.top - pr.top - h2 - 6 : r.bottom - pr.top + 6) + "px";
      const on = menu.querySelector(".opt.on");
      if (on && on.offsetTop + on.offsetHeight > menu.clientHeight) menu.scrollTop = on.offsetTop - menu.clientHeight / 2; // never scrollIntoView (it scrolls the panel too)
      openMenu = menu;
    });
    btn.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const i = opts.findIndex((o) => o[0] === value);
      const j = Math.max(0, Math.min(opts.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
      if (j !== i) { closeMenus(); set(opts[j][0], true); }
    });
    return btn;
  }

  // \u2500\u2500 Dialog: modal(panel, "Title", bodyNode, [buttons]) -> element with .close() \u2500\u2500
  function modal(panel, title, body, actions) {
    const m = h("div", { class: "modal" }, h("div", { class: "dialog" }, h("h2", null, title), body, h("div", { class: "actions" }, actions)));
    m.close = () => { closeMenus(); m.remove(); };
    m.addEventListener("click", (e) => { if (e.target === m) m.close(); });
    panel.append(m);
    return m;
  }

  // Call from your Escape-key handler: closes an open menu, else the top dialog. Returns true if it closed something.
  function handleEscape(panel) {
    if (openMenu) { closeMenus(); return true; }
    const ms = panel ? panel.querySelectorAll(".modal") : [];
    if (ms.length) { ms[ms.length - 1].close ? ms[ms.length - 1].close() : ms[ms.length - 1].remove(); return true; }
    return false;
  }

  // \u2500\u2500 Big progress card with Stop \u2500\u2500
  // const p = progress({ onStop }); container.append(p.el);
  // p.start("Downloading 40 files\u2026", { max: 40, danger: false }); p.update(n, 40); if (p.stopRequested) break; p.done();
  function progress(opts) {
    opts = opts || {};
    const lbl = h("span", { class: "lbl" });
    const nums = h("span", { class: "nums" });
    const pct = h("span", { class: "pct" });
    const fill = h("div", { class: "fill" });
    const stop = h("button", { class: "stop", title: "Stop after the step that's in progress. Anything already done stays done." }, "Stop");
    const el = h("div", { class: "progress", role: "progressbar" }, h("div", { class: "top" }, lbl, nums, pct, stop), h("div", { class: "track" }, fill));
    const api = {
      el,
      stopRequested: false,
      start(label, o) {
        o = o || {};
        api.stopRequested = false;
        stop.style.display = o.stoppable === false ? "none" : "";
        stop.disabled = false;
        stop.textContent = "Stop";
        lbl.textContent = label;
        fill.classList.toggle("red", !!o.danger);
        el.classList.add("on");
        api.update(0, o.max == null ? null : o.max, o.unit);
      },
      // max == null -> indeterminate sliding bar ("12 found")
      update(val, max, unit) {
        if (max == null) {
          fill.classList.add("indet");
          pct.textContent = "";
          nums.textContent = val ? `${val.toLocaleString()} ${unit || "found"}` : "";
        } else {
          fill.classList.remove("indet");
          const p = max ? Math.round((val / max) * 100) : 0;
          fill.style.width = p + "%";
          pct.textContent = p + "%";
          nums.textContent = `${val.toLocaleString()} of ${max.toLocaleString()}`;
        }
      },
      label(t) { lbl.textContent = t; },
      done() { el.classList.remove("on"); },
    };
    stop.addEventListener("click", () => {
      api.stopRequested = true;
      stop.disabled = true;
      stop.textContent = "Stopping\u2026";
      lbl.textContent = opts.stoppingText || "Stopping after the current step\u2026";
      if (opts.onStop) opts.onStop();
    });
    return api;
  }

  // \u2500\u2500 Theme switch: Light / System / Dark, remembered \u2500\u2500
  // themeSwitch(panel, { key: "myapp:theme", storage, onChange }) -> element to place in the header
  const mql = global.matchMedia ? global.matchMedia("(prefers-color-scheme: dark)") : { matches: false, addEventListener() {} };

  function defaultStore() {
    // Firefox: browser.storage (promise-based); Chrome and Edge: chrome.storage. Falls back to localStorage.
    const ns = (global.browser && global.browser.storage) ? global.browser : global.chrome;
    const cs = ns && ns.storage && ns.storage.local;
    if (cs) return { get: (k) => cs.get(k).then((r) => r[k]), set: (k, v) => cs.set({ [k]: v }) };
    return {
      get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
      set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    };
  }

  function themeSwitch(panel, o) {
    o = o || {};
    const key = o.key || "glass:theme";
    const store = o.storage || defaultStore();
    let theme = o.initial || "system";
    const el = h("div", { class: "chips seg", title: "Theme" },
      [["light", "\u2600\ufe0f Light"], ["system", "\ud83d\udda5\ufe0f System"], ["dark", "\ud83c\udf19 Dark"]].map(([k, l]) =>
        h("button", { class: "chip", "data-k": k, onclick: () => { theme = k; apply(); Promise.resolve(store.set(key, k)).catch(() => {}); } }, l)));
    function apply() {
      closeMenus();
      panel.classList.toggle("dark", isDark());
      for (const b of el.children) b.classList.toggle("on", b.getAttribute("data-k") === theme);
      if (o.onChange) o.onChange(theme, isDark());
    }
    const isDark = () => theme === "dark" || (theme === "system" && mql.matches);
    mql.addEventListener("change", () => { if (theme === "system") apply(); });
    apply();
    Promise.resolve(store.get(key)).then((v) => { if (v === "light" || v === "dark" || v === "system") { theme = v; apply(); } }).catch(() => {});
    el.getTheme = () => theme;
    el.isDark = isDark;
    return el;
  }

  // \u2500\u2500 Look switch: Glass / Clean, remembered \u2500\u2500
  // lookSwitch(panel, { key: "myapp:look", storage, onChange }) -> element to place in the header or settings
  function lookSwitch(panel, o) {
    o = o || {};
    const key = o.key || "glass:look";
    const store = o.storage || defaultStore();
    let look = o.initial === "clean" ? "clean" : "glass";
    const el = h("div", { class: "chips seg", title: "Look" },
      [["glass", "Glass"], ["clean", "Clean"]].map(([k, l]) =>
        h("button", { class: "chip", "data-k": k, onclick: () => { look = k; apply(); Promise.resolve(store.set(key, k)).catch(() => {}); } }, l)));
    function apply() {
      closeMenus();
      panel.classList.toggle("clean", look === "clean");
      for (const b of el.children) b.classList.toggle("on", b.getAttribute("data-k") === look);
      if (o.onChange) o.onChange(look);
    }
    apply();
    Promise.resolve(store.get(key)).then((v) => { if (v === "glass" || v === "clean") { look = v; apply(); } }).catch(() => {});
    el.getLook = () => look;
    return el;
  }

  // \u2500\u2500 Small pieces \u2500\u2500
  const versionBadge = (v) => h("span", { class: "ver", title: "Version" }, "v" + v);

  function download(filename, content, type) {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: type || "text/plain" }));
    const a = h("a", { href: url, download: filename, style: "display:none" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function toCSV(rows) {
    const esc = (s) => { s = s == null ? "" : String(s); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return rows.map((r) => r.map(esc).join(",")).join("\r\n");
  }

  const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

  // Stops a site's keyboard shortcuts from firing while typing inside an overlay panel.
  function isolateKeys(el) {
    for (const ev of ["keydown", "keyup", "keypress"]) el.addEventListener(ev, (e) => e.stopPropagation());
  }

  const GlassUI = { KIT_VERSION, CSS, h, injectStyles, select, closeMenus, modal, handleEscape, progress, themeSwitch, lookSwitch, versionBadge, download, toCSV, plural, stamp, isolateKeys };
  global.GlassUI = GlassUI;
  if (typeof module !== "undefined" && module.exports) module.exports = GlassUI;
})(typeof window !== "undefined" ? window : globalThis);
