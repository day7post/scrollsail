# Build and verify ScrollSail

End users can open the [single-file release](https://github.com/day7post/scrollsail/releases/tag/v1.0.0) directly. The following instructions are for developers working from the repository root.

## Create the two applications

Use Node.js 22 or newer and npm. Build dependencies are pinned in [package-lock.json](../package-lock.json). The package is private to npm. The browser applications have no runtime package dependencies.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
node scripts/footprint.mjs
```

Open `dist/ScrollSail.html` directly or load `dist/extension` as an unpacked Chromium extension. The static document embeds its CSS and script with content hashes. The extension uses the same editor as separate local files under its stricter extension policy. The manifest and package versions must match.

To produce the release ZIP and checksums, use Python 3.10+ with its standard library. On systems where the interpreter is named `python3`, substitute that name throughout.

```sh
python scripts/package.py
python test/release.py
```

Release files are `dist/ScrollSail.html`, `dist/ScrollSail-1.0.0-chromium.zip` and `dist/SHA256SUMS.txt`. The ZIP stores sorted, allowlisted files with fixed timestamps, permissions and no host paths. The package check validates hashes, icon dimensions, CSP, the editor byte comparison and the manifest grants. To inspect a set of downloaded assets, pass the containing directory as the only argument to `test/release.py`. The checksums detect transmission changes. Trust in the publisher still depends on the distribution channel.

## Core properties and timing

```sh
npm run verify
SCROLLSAIL_STRESS=1 npm test
```

In PowerShell, run the second line as `$env:SCROLLSAIL_STRESS = '1'` followed by `npm.cmd test`. The extended mode runs all generated capture pairs. The [CI job](../.github/workflows/verify.yml) checks those properties, the build and packaging on a Linux runner. Benchmarks run locally to avoid interpreting shared-runner noise as a regression. See [the audit](AUDIT.md) for methodology and limits.

## Independent decoder and browser tests

The full release checks also use Python with Pillow, PyMuPDF, Playwright and an FFmpeg executable with libvpx-vp9 and libx264 on PATH. Use a virtual environment. The release was tested with Python 3.14, Pillow 12.3.0, PyMuPDF 2.1 and Playwright 1.65.2. Use matching browser builds for the end-to-end extension tests. Playwright's standard Chromium channel must include the full Chrome for Testing binary. Edge tests require an installed Edge channel.

```sh
python -m pip install Pillow==12.3.0 PyMuPDF==2.1 playwright==1.65.2
python -m playwright install chromium firefox webkit
python test/formats.py
python test/browser.py chromium msedge firefox webkit
python test/extension.py
python test/extension.py --channel msedge
python test/extension.py --smoke --dpr 1.25
python test/extension.py --smoke --dpr 1.5
python test/extension.py --smoke --dpr 2
python test/live.py
```

- [test/formats.py](../test/formats.py) reads independent PNG and PDF decoders' output. It checks all pixels against an analytic pattern and rejects hidden source attachments, links and annotations.
- [test/browser.py](../test/browser.py) opens the actual HTML offline, exercises input, sorting, masks, undo, review and export, and inspects downloads. Paste and drop are synthetic events with generated files. No system clipboard content is required. Use `--images-only` to omit FFmpeg. WebKit runs the image path only.
- [test/extension.py](../test/extension.py) loads the actual package in a temporary browser profile. It uses Chrome's `Extensions.triggerAction` test protocol to grant active-tab access and click the popup. A generated [loopback document](../test/source.py) exercises scrolling, sticky edges, panel selection, right-to-left scroll positions and interruption. No permanent test host grant is added. The test protocol requires a recent browser even though the extension itself targets Chromium 116+.
- [test/live.py](../test/live.py) opens two tabs in an isolated browser and requests the specific generated tab by title. It exercises actual `getDisplayMedia` and `MediaRecorder`. It never selects an arbitrary desktop. Skip this optional test where automated tab selection is unavailable.
- For release retests, `test/browser.py` and `test/live.py` accept `--html PATH`. Use `test/extension.py --ext DIR` on a verified and unpacked release archive.

All test images, clips and sample prose are generated locally. The tests use temporary directories and need no personal documents, cloud credentials or access to an existing browser profile.

## Source map

| File | Responsibility |
| --- | --- |
| [src/match.js](../src/match.js) | Image profiles, stationary edges, candidate ranking, overlap verification |
| [src/layout.js](../src/layout.js) | Geometry validation, half-open spans, tile composition, opaque covers |
| [src/model.js](../src/model.js) | Cut adjustments, source order, history, filenames |
| [src/sampling.js](../src/sampling.js) | Adaptive video seeking and resolution changes |
| [src/export.js](../src/export.js) | PNG, JPEG and paginated PDF encoders |
| [web/app.js](../web/app.js) | Project lifecycle, interactions and import flow |
| [extension/worker.js](../extension/worker.js) | Foreground checks, local bitmap extraction and one-time handoff |
| [extension/page.js](../extension/page.js) | Isolated scroll target, picker, position checks and restoration |
