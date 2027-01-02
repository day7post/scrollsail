# ScrollSail

[Live Demo](https://day7post.github.io/scrollsail/) · [中文](README.md) · [Offline HTML](https://github.com/day7post/scrollsail/releases/download/v1.0.0/ScrollSail.html) · [Chrome / Edge extension](https://github.com/day7post/scrollsail/releases/download/v1.0.0/ScrollSail-1.0.0-chromium.zip) · [Release and checksums](https://github.com/day7post/scrollsail/releases/tag/v1.0.0)

Turn a chat, a long article or a wide spreadsheet into a single image or a paginated A4 PDF. ScrollSail matches overlapping screens, lets you fine-tune each seam and removes covered pixels before encoding the result. All editing happens on your device.

**Try it in a minute.** Download `ScrollSail.html` and open it in desktop Chrome or Edge. The sample is a real four-screen project. Adjust a seam, undo the change and export the 720 × 2140 image. The editor runs offline without an account or installation.

![ScrollSail shows four sources, a coastal journal on the central canvas and precise trim controls next to the enlarged seam.](docs/studio-en.png)

## Pick a source

| Source | How to capture it |
| --- | --- |
| Existing screenshots | Drop, paste or select images. Keep the zoom constant and aim for 30–50% overlap. Drag to reorder, reverse the list or sort by numeric filename. |
| A screen recording | Open one MP4 or WebM, choose an interval up to 120 seconds, select the moving area and set the direction you scrolled. |
| A desktop app | Choose **Capture a window**. Select the window or tab in the browser picker. Hold still for a second at each end and scroll slowly in one direction. Recording stops after 90 seconds and excludes audio. |
| A web page or nested panel | Use the optional extension to capture the full height, full width or a visible scrolling panel. It restores the starting position and opens the result in the editor. |

## Check and share

1. If fixed sidebars dominate, use **Set common area** to keep the same moving region from every screen. This requires equal dimensions and recalculates seams.
2. Click a numbered seam to inspect it. Slide the cut past a floating button. Use the two trim fields to fix missing or repeated lines. **Stack edges** keeps both screens intact when there is no overlap.
3. Check flagged joins before exporting. Look closely at repeated rows and blank regions. If a piece is missing from every source, capture it again.
4. Crop and cover last. Applying a crop or cover locks the layout so private details stay covered. Restore full bounds and remove covers to change the joins again.
5. Save as PNG for text, JPEG for photos or PDF for printing. Guides are excluded. Export before you close the tab.

Use `Ctrl / ⌘ + V` to paste, `Ctrl / ⌘ + Z` to undo, `Ctrl / ⌘ + Shift + Z` to redo and `Ctrl / ⌘ + S` to export. Focus a source and press `Alt + ↑ / ↓` to move it. The lower-right button opens the inspector on [narrow screens](docs/compact.png).

## Install the optional extension

1. Extract the extension ZIP to a permanent folder with `manifest.json` at its root.
2. Open `chrome://extensions` or `edge://extensions`. Enable developer mode, choose **Load unpacked** and select that folder.
3. Open a regular web page and click the ScrollSail toolbar icon. Choose the axis and target. Keep the tab in front. Press `Esc` to cancel. If the badge shows `!`, reopen the popup for details.

The extension requests only `activeTab` and `scripting`. It scrolls one axis at a time, keeping the other axis at its current position. A selected panel must fit inside the viewport. Internal browser pages, protected surfaces and scrolling inside embedded frames are outside automatic capture support.

## Privacy and limits

- No analytics, cloud endpoint or project autosave. Hide notifications before recording. The extension briefly sees the visible tab bitmap and crops a selected panel locally. Scrolling can cause the original site to load its own resources.
- Covers substitute opaque pixels before export. PDF pages contain flattened images with no original screenshots underneath. The editor retains originals in thumbnails and undo history while you work. Inspect the exported file before sharing.
- Up to 100 sources and 64 million source pixels per project. Each source can contain up to 24 million pixels and measure up to 16,384 pixels per side. Output is limited to 400,000 pixels on the long side. JPEG and clipboard use a smaller canvas limit. PDF is capped at 400 pages.
- Animation, virtualized lists, sticky layers, zoom changes and insufficient overlap can break alignment. The editor warns about partial captures when page length changes or automatic capture reaches a limit.
- Image flows tested on Windows x64 with Chrome, Edge, Firefox and Playwright WebKit. Video decoding depends on installed codecs. The Windows WebKit test build could not decode the test clips. Prefer desktop Chrome or Edge. Physical mobile devices, macOS and Linux desktop browsers have not been tested.

## Background

[Flameshot #1130](https://github.com/flameshot-org/flameshot/issues/1130) and [ksnip #398](https://github.com/ksnip/ksnip/issues/398) document requests dating to 2020. [ScreenshotTile #19](https://github.com/cvzi/ScreenshotTile/issues/19) covers mobile capture and [ShareX #7424](https://github.com/ShareX/ShareX/issues/7424) illustrates why automatic scrolling sometimes needs manual correction. ScrollSail is an independent project.

[Build and verification](docs/BUILD.md) · [Benchmarks and invariants](docs/AUDIT.md) · [MIT license](LICENSE)
