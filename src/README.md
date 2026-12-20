# Media Downloader

See every image, thumbnail, logo and video on a web page, and download them in original quality.
Built on App Dev Kit v2.1.0 (the successor to Glass UI kit), with the same look as Watch Later & Playlist Manager.

## Install / update

1. Unzip `media-downloader-vX.Y.Z.zip`. You get a folder called `media-downloader`.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the folder.
3. To update later, replace the folder and click the reload icon on the extension's card.

### Firefox

This build is for Firefox 140 or newer.

- **Try it:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `manifest.json` inside the unzipped folder (it stays until Firefox restarts).
- **Publish:** upload `media-downloader-firefox-vX.Y.Z.zip` as it is to addons.mozilla.org. `manifest.json` is at the top of the zip, which AMO requires.
- In Firefox, site access is never granted at install: the toolbar click gives access to that page, and video/font servers are asked for when needed, the same as in Chrome.

## Use

Open any page and click the Media Downloader icon in the toolbar. The app opens in a glass panel on top of the page. Click the icon again, press Esc, click outside the panel or press ✕ to close it. (On pages Chrome protects, like chrome:// pages, it opens in its own tab instead.)

- **Sidebar:** All media, Images, Thumbnails (video thumbnails, posters, share images), Logos & icons, Videos, plus Selected and Small images.
- **No duplicates:** copies of the same picture at different sizes (Reddit's ?width=108/640/1080 previews, WordPress -300x200 copies and similar) are shown once, at the biggest size. Every resolution of a video is shown once, at the best one.
- **Less clutter:** when a video can be downloaded, its thumbnail image isn't listed separately. It's still one click away with **🖼 Thumbnail** in the video's preview, and you can turn this off in ⚙ Settings.
- **Shape filter:** Portrait (phone), Landscape or Square. Handy for wallpapers.
- **Small images** (button icons, tracking pixels) are moved out of the way automatically. Logos always stay. Change the cut-off with the size filter.
- **Original quality:** each image is checked at every size the page offers (srcset, lazy-load attributes, links to the full file), and at the full-size address used by sites like X, YouTube, Wikipedia, WordPress, Shopify, Amazon, Pinterest, Reddit, Medium, Substack, Flickr and Cloudinary. The biggest version that really exists is the one you download, marked **Original ↑** when it's larger than what the page shows.
- **Deep scan** scrolls the page from top to bottom so lazy-loaded images and feeds load, then scans again. Press Esc on the page to stop it.
- Tick items (Shift-click selects a range, Ctrl/⌘+A selects everything shown), then **Download selected**. With nothing ticked, the button downloads everything shown. Big batches show a progress bar with **Stop**.
- Click a preview for a large view with size, type, alt text and the file link; ← and → move between items.
- ⚙ **Settings:** where files go (Downloads, Downloads › Media Downloader, or a folder per site), ask where to save each file, and the original-quality search.

### Fonts

Under **More › Fonts** you'll find every font the page uses, each previewed with “The quick brown fox jumps over the lazy dog” (type your own text in the box at the top). Click a font to see every style.

- **⬇ Download** saves installable **.ttf / .otf** files into `Downloads/Media Downloader/<site>/Fonts/<Font>/`. Websites send fonts as WOFF/WOFF2, which computers can't install, so Media Downloader converts them itself, on your computer (nothing is uploaded). Switch to “Save the original web files” if you want the WOFF/WOFF2 files.
- Sites like Google Fonts split each style into language sets; the installable download uses the Latin set. Google-hosted fonts also get a link to the full family.
- System fonts (Arial, Helvetica…) come with computers, so there's no file. They get a “Find similar” link instead.
- If a site keeps its font details in a stylesheet on another server, “Find the file” explains which server it needs to read and asks once.
- Fonts have their own licenses: check before using one in your own work.

### Videos

- **X (Twitter):** X plays videos as streams, but also keeps ready-made MP4 files of each one. Media Downloader asks X for the post's MP4 list and saves the best one, with sound, named `X-<account>-<post id>.mp4`. If X doesn't list one, it downloads the stream's pieces and joins them into one MP4 instead.
- **Other streamed (HLS) videos** are saved the same way: pieces downloaded and joined, picture and sound in one file. Protected (DRM) streams can't be saved.
- The first time you save a streamed or X video, Media Downloader first explains which server it needs and why, then Chrome asks you to confirm, once. For X that's `cdn.syndication.twimg.com` (to ask X which MP4 files belong to the post) and `video.twimg.com` (to download the video). ⚙ Settings lists every server you've allowed, with a Remove button.

Videos with a real file (MP4, WebM…) download directly, at the highest resolution the page offers. On Reddit this uses the full-quality MP4 with sound. If a site only offers the picture as a separate file from the sound, the video gets a **No sound** tag. Players that hide where their pieces come from (YouTube, Netflix and other protected services) show a **Stream** tag and can't be saved here.

## Permissions (minimum needed)

| Permission | Why |
|---|---|
| `activeTab` | Read the page you clicked the icon on, only that page, only then. |
| `scripting` | Run the scan on that page. |
| `downloads` | Save files with their original names into the folder you choose. |
| `storage` | Remember your theme and settings. |
| `notifications` | (Firefox) Tell you when a new version is ready to install. |
| *optional:* specific servers | Asked for (with the reason) only when a streamed/X video or a hidden font stylesheet needs it, and only for that server. |

No site access at install, no analytics, no remote code. Nothing leaves your browser. The overlay is the extension's own page shown in a frame, so the website can't read or change it.

## Version history

- **v1.4.4** (Dec 2026): updated to App Dev Kit v2.1.0. Darker dark-mode glass that blends in better, thin matching scrollbars in Firefox, and your theme is saved with Firefox's own storage.
- **v1.4.3** (Dec 2026): Firefox auto-update from GitHub (github.com/OrphanSlushies/media-downloader). New versions download on their own; you get a notification, a green ↑ on the icon and an **Install update** bar in the app.
- **v1.4.2** (Nov 2026): only real Esc presses close the panel, no closing in the first moments, double-clicks ignored, new Troubleshooting log in Settings.
- **v1.4.1** (Nov 2026): the panel no longer closes by itself or needs a second click (stale panels replaced, restored if a site removes it, protected from site styles, safer click-outside).
- **v1.4.0** (Nov 2026): Fonts section with previews and downloads as installable .ttf/.otf (built-in WOFF/WOFF2 converter).
- **v1.3.2** (Nov 2026): change log added to ⚙ Settings (version, issue, fix, date and time). The full history lives in `changelog.js`.
- **v1.3.1** (Nov 2026): no more "blocked by CORS policy" errors on the extensions page. The X lookup only runs once access to X's servers is allowed.
- **v1.3.0** (Nov 2026): thumbnails of downloadable videos are no longer listed separately (🖼 Thumbnail button in the video's preview instead). Before asking for access to a video server, a dialog explains what it's for. Settings lists allowed servers, with Remove.
- **v1.2.0** (Nov 2026): X videos download as MP4 with sound (best quality X has). Streamed (HLS) videos on any site can be saved: pieces are joined into one file.
- **v1.1.0** (Nov 2026): opens on top of the page instead of in a new tab. Videos download at the highest resolution (Reddit: full-quality MP4 with sound). Same image at different sizes is shown once. New shape filter (Portrait for phone wallpapers).
- **v1.0.0** (Nov 2026): first release, on Glass UI kit v1.0.0.
