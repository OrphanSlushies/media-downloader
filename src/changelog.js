// Media Downloader — change log, shown in ⚙ Settings › Change log.
// Add a new entry at the TOP for every version (same number as manifest.json). Times are US Eastern.
/* exported MD_CHANGELOG */
const MD_CHANGELOG = [
  {
    version: "1.4.4",
    date: "2026-12-20 5:15 PM ET",
    issue: "Media Downloader was still on Glass UI kit v1.0.0. It now uses App Dev Kit v2.1.0, the kit every app in the suite shares.",
    fixed: [
      "Darker dark-mode glass on the panel, dialogs, dropdown menus and selected chips, so it blends in on dark sites.",
      "Thin scrollbars that match the look in Firefox too.",
      "Your Light / System / Dark choice is saved with Firefox's own storage.",
    ],
  },
  {
    version: "1.4.3",
    date: "2026-12-20 12:40 AM ET",
    issue: "Updates had to be installed by hand from a zip. Media Downloader now lives on GitHub (github.com/OrphanSlushies/media-downloader), and Firefox can update it on its own.",
    fixed: [
      "Firefox checks GitHub for new versions and downloads them by itself (once a day, or right away with about:addons › gear › Check for Updates).",
      "When a new version is ready you get a notification, a green ↑ on the toolbar icon, and an Install update bar at the top of the app. Later hides the bar until you reopen the app.",
    ],
  },
  {
    version: "1.4.2",
    date: "2026-11-22 10:55 AM ET",
    issue: "On some sites (reported on lttstore.com) the panel still opened and then closed by itself, two or three times in a row, before it stayed open. Testing lttstore.com showed the site doesn't remove or cover the panel once loaded, so the likely causes were key presses that sites fake while starting up (the panel closed on any Esc), close events in the first moments after opening, and a quick second click on the icon.",
    fixed: [
      "Only a real Esc key press closes the panel; fake ones sent by a site are ignored.",
      "For the first second and a half after opening, only clicking the icon can close the panel.",
      "A second click on the icon right after opening is treated as a double-click and ignored.",
      "New Settings › Troubleshooting log: it records what happened to the panel on each click (opened, closed and why, put back after a site removed it, covered by the site). Use Copy log if it happens again.",
    ],
  },
  {
    version: "1.4.1",
    date: "2026-11-22 10:47 AM ET",
    issue: "Sometimes clicking the Media Downloader icon closed the panel instead of opening it, so it had to be clicked again. Causes: a panel left in the tab by an older version (after an update or reload) was removed instead of replaced; some sites (React / Next.js) wiped the panel off the page while re-drawing; some sites' styles could hide it, so the next click “closed” an invisible panel; and dragging from inside the panel to outside it counted as a click outside.",
    fixed: [
      "A leftover or hidden panel is now replaced with a fresh one on the same click.",
      "If a site removes the panel while it's open, it's put straight back.",
      "The panel uses its own element and protected styles, so site styles can't hide it, and it sits above everything else on the page.",
      "Clicking outside only closes the panel when the click starts and ends outside it.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-11-22 10:30 AM ET",
    issue: "There was no way to see which fonts a website uses, preview them, or save them. Sites also send fonts as WOFF/WOFF2 web files, which Windows and macOS can't install.",
    fixed: [
      "New Fonts section under More: every font the page uses, each with a preview of “The quick brown fox jumps over the lazy dog” (or your own text).",
      "Download any font, or all of them, as installable .ttf/.otf files. The web formats are converted inside the extension, so nothing is uploaded anywhere. You can also save the original web files.",
      "Click a font to see each style (Regular, Bold, Italic…) with its own preview and download button.",
      "System fonts such as Arial are listed too, with a link to find similar fonts on Google Fonts. Google-hosted fonts link straight to the full family.",
    ],
  },
  {
    version: "1.3.2",
    date: "2026-11-22 10:04 AM ET",
    issue: "There was no way to see inside the extension what changed between versions, or why.",
    fixed: [
      "Added this change log to ⚙ Settings. Each version lists the problem and what was fixed, with a date and time.",
    ],
  },
  {
    version: "1.3.1",
    date: "2026-11-22 10:01 AM ET",
    issue: "The Errors page in chrome://extensions filled up with “blocked by CORS policy” messages from cdn.syndication.twimg.com. While scanning, the extension asked X for each video's files before access to X's servers had been allowed, and X's server only answers its own embed pages, so Chrome blocked and logged every request.",
    fixed: [
      "The X lookup now only runs once access to X's servers is allowed, so nothing is blocked or logged.",
      "Downloading an X video always fetches X's best-quality file, even if the page had already loaded a smaller copy.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-11-22 9:57 AM ET",
    issue: "Every downloadable video also showed its thumbnail as a separate JPG, cluttering the results. And when access to a video server was needed, Chrome's prompt appeared with no explanation.",
    fixed: [
      "Thumbnails of videos you can download are no longer listed separately. Use 🖼 Thumbnail in the video's preview, or turn this off in Settings.",
      "Before Chrome asks for access, a dialog explains which server is needed and exactly what it's used for.",
      "Settings lists every video server you've allowed, each with a Remove button.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-11-22 9:49 AM ET",
    issue: "X (Twitter) videos showed a “Stream” tag with “This video is streamed in pieces by the site's player, so it can't be saved as one file,” and couldn't be downloaded.",
    fixed: [
      "X videos now download as MP4 with sound at the best quality X has, named X-<account>-<post id>.mp4.",
      "If X doesn't list an MP4, the stream's pieces are downloaded and joined into one MP4 (picture and sound together).",
      "Streamed (HLS) videos on other sites can be saved the same way. Protected (DRM) streams still can't.",
      "Access to a video server is optional and only asked for the first time it's needed.",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-22 9:34 AM ET",
    issue: "On Reddit, videos downloaded at a very low resolution and images showed up several times (the same picture at different sizes). The app also opened in a separate tab instead of over the page.",
    fixed: [
      "Videos download at the highest resolution the page offers. On Reddit this is the full-quality MP4 with sound; a “No sound” tag marks the rare video only available without it.",
      "The same picture at different sizes is shown once, at its original full size.",
      "The app now opens on top of the website, like Watch Later Manager. Close it with the icon, Esc, ✕ or a click outside.",
      "New shape filter: Portrait (phone wallpapers), Landscape, Square.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-11-22 9:23 AM ET",
    issue: "First release.",
    fixed: [
      "Shows every image, thumbnail, logo and video on a page; small icons are set aside unless they're logos.",
      "Finds and downloads the original, full-size version of each image.",
      "Glass UI kit look with a version badge, light/dark theme, grid and list views, and a progress bar with Stop for big batches.",
    ],
  },
];
