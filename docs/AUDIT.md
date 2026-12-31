# ScrollSail 1.0 engineering audit

[Reproduction commands](BUILD.md) · [Timing data](benchmark.json) · [Size data](footprint.json)

## Matching speed

The first working version checked all pixels in every candidate overlap. The reference is preserved in [test/reference.js](../test/reference.js) and is byte-identical to `src/match.js` in `e73dca4`. For width `W` and height `H`, it examines a sum of overlapping areas proportional to `WH²`.

[The production matcher](../src/match.js) samples 64 lanes per scanline. It estimates fixed edges, ranks translations with 16 uniform and textured probes, then verifies at most 12 candidates over their overlap. The ranking loop reuses fixed typed arrays and advances through edge rows monotonically. Profile construction and verification are linear in `H` for those fixed bounds. Profiles are weakly cached by source identity and axis. Image decoding, exact duplicate checks and final encoding still depend on actual pixel count.

[The benchmark](../scripts/bench.mjs) uses the same 480 × 800 RGB content at offsets 367, 542 and 233. Every timed call must recover the known displacement. After a warm-up round, five rounds yield these medians on a Windows x64 Ryzen 9 8945HX with Node 24.22.1.

| Search | Milliseconds per pair | Speed relative to dense |
| --- | ---: | ---: |
| Dense reference | 471.537 | 1× |
| New identities on every call, profiles computed afresh | 2.367 | 199.25× |
| Same images, reusable profiles | 1.620 | 291.01× |

The result describes this alignment workload only. It does not predict browser capture time, video decoding, downloads, PNG compression or performance on every device. The sampled algorithm makes different decisions from a dense search on ambiguous inputs.

## Production footprint

Run `npm ci --ignore-scripts --no-audit --no-fund`, `node scripts/build.mjs` and `node scripts/footprint.mjs` separately in clean checkouts of `e73dca4` and the release. The [measurement](../scripts/footprint.mjs) counts distinct contributing runtime modules and the web and extension sources. Binary icons contribute bytes only. Tests, documentation, build utilities and development tools are excluded from both versions.

| Measured quantity | Working baseline | Release | Reduction |
| --- | ---: | ---: | ---: |
| Production inputs, including runtime dependencies | 208 | 31 | 85.1% |
| Nonblank source lines, including runtime dependencies | 44,864 | 2,889 | 93.6% |
| Production input bytes | 1,898,547 | 145,370 | 92.3% |
| Single-file HTML bytes | 584,042 | 96,720 | 83.4% |

Removing the runtime PDF and PNG libraries accounts for most of the savings. PNG and PDF now share RGB scanlines, a predictor and the web platform's deflate stream. A single crop and cover compositor serves previews and exports. The offline page and the extension share their editor. The handwritten production code grew from 140 nonblank lines to 2,889 as the prototype gained recording, horizontal capture, editing and the extension. A 50% reduction of handwritten lines alone was not achieved.

The baseline's vertical import, editable cuts and PNG/PDF export are exercised by the retained initial properties and by the independent browser and decoder tests. No claim of equivalence for every possible browser input is implied.

## State and invariants

These are local arguments over validated data and the documented browser model. They are not a machine-checked proof of an entire browser.

### Layout, schema and arithmetic

A project has ordered frames `F[0..n)`, one axis, `n−1` pairs of cuts, an optional crop and up to 160 covers. Each frame has a positive integral shape and exactly four channel bytes per pixel. The cross-axis extent is constant. [Layout validation](../src/layout.js) rejects illegal shapes and budgets before a plan is used.

For frame `i` of length `Lᵢ`, its start `sᵢ` is zero or the previous join's second cut. Its end `eᵢ` is its length or the next join's first cut. Validation requires `0 ≤ sᵢ < eᵢ ≤ Lᵢ`. Put `p₀ = 0` and `pᵢ₊₁ = pᵢ + eᵢ − sᵢ`. Because each increment is positive, the half-open intervals `[pᵢ,pᵢ₊₁)` are disjoint, adjacent and cover exactly `[0,pₙ)`. An output coordinate `u` in that interval has the unique source coordinate `sᵢ + u − pᵢ`. Exchanging the two axes preserves the proof. Moving paired cuts by the same integer keeps their difference and total length unchanged.

All source pixels together are bounded by 64,000,000. The output retains at most that many, so a four-byte index stays below 256,000,000, safely within exact JavaScript integer range. The long dimension is additionally capped at 400,000. A counterexample to unconstrained editing is an earlier prefix cut beyond the next suffix cut. Bounds, overlap sliding and final validation prevent an empty middle frame. See [layout properties](../test/layout.test.mjs) and [edit properties](../test/edit.test.mjs).

### Privacy and export

Crop and cover rectangles use full output coordinates. A requested tile intersects the crop, then the ordered source spans. The compositor overwrites the intersection of each cover with that tile before the encoder receives it. Changing any covered source value while holding the geometry fixed therefore cannot change the emitted RGB raster. JPEG may change the displayed shade through lossy compression. PDF emits only processed raster pages. Original screenshots are never embedded as hidden layers.

A page starts where its predecessor ended. Each step advances at least one pixel, never passes the end, and is bounded to 400 pages. If this limit is reached encoding fails, with no partial download. A whole-image canvas is unnecessary for long PNG and PDF output. The [independent check](../test/formats.py) decoded seven PNGs and 495 PDF pages, reconstructed the strips and compared every RGB byte. Cases include lengths 34,798 and 33,798 after cropping.

Covers protect exported pixels only. They do not hide editor thumbnails, erase user files, protect surrounding context, disable operating-system clipboard history or make storage-forensic guarantees. A pending crop disables export until applied or discarded. Layout-changing edits are locked while a cover or applied crop exists.

### Time, history and handoff

Every committed state is validated. Undo and redo exchange references without mutating the source arrays. A fresh commit drops the redo branch and retains the newest suffix fitting 40 prior states and two source pixel budgets counting shared arrays once. This bound covers retained source pixels, not total browser memory. Clear drops the current state and both stacks.

The video sampler advances by positive steps, bisects excessive jumps only above a minimum interval, and caps reads at 800. It checks abort before and after reads. The live recorder requests no audio and stops tracks on exit. A final frame can have a presentation timestamp exactly equal to the WebM duration. Subtracting 12 ms lost 11 rows in a recorded example. Endpoint sampling now includes the exact end. An aspect-preserving resolution switch uses the same normalized area. Scale changes differing by over 1% between axes are rejected.

The extension checks the foreground tab, URL, document identity, viewport and position around visible-tab capture. A different active tab, navigation, resizing or cancellation invalidates the job. The picker and scroll controls run in the isolated world. Cleanup restores the original position when the target still exists. A timeout also releases the picker. These are best-effort guards across asynchronous browser calls. Page scripts, virtualized content and animations can still change visible pixels.

A measured position is rounded once from the absolute CSS coordinate. With scale `d` and offsets `uᵢ`, displacements telescope to `round(d·uₙ) − round(d·u₀)`. A 790 CSS pixel viewport at 125% can yield a 988 pixel screenshot. Using `988/790` as the scale incorrectly added a column over 1,400 CSS pixels. The native scale is now used when both bitmap extents agree within one pixel. Fractional panel borders use computed widths. [Capture properties](../test/capture.test.mjs) include 5,000 random viewport and scale combinations with 47 successive displacements each.

An in-memory handoff requires the internal studio, the extension identity and a matching random fragment. The receiver removes the fragment, claims the pending transfer once and requests one frame at a time. Unclaimed transfers expire after 20 seconds or on worker shutdown. Disconnect discards remaining frames. There is no persistent image store. The [release check](../test/release.py) checks both CSP hashes, local resources, the two permission grants and the matching editor bytes.

## What can go wrong

A periodic list can match several offsets. Two blank screens can be identical despite real movement. No image-only algorithm can prove a unique displacement in either case. Manual import deduplicates identical consecutive frames. A browser capture with distinct measured positions preserves them. Low-confidence joins are marked for review. Missing coverage requires a new capture. The solver cannot recover content it never saw.

The extended run passed **24 test groups**. The [generated matching suite](../test/match.test.mjs) recovered the known displacements on 3,525 synthetic pairs across five content patterns and three noise levels. It marked 170 for review. Another 100 cases perturb only fixed toolbar text. These figures are regression coverage, not a real-world success rate.

## Browser verification

| Environment on Windows x64 | Observed result |
| --- | --- |
| Chrome for Testing 159, Edge 159, Firefox 159, Playwright WebKit 27.2 | Offline image editing and downloads, 10 layout widths from 320 to 1,920 pixels, two languages. No remote requests observed from the editor. |
| Chrome, Edge and Firefox | Forward and reverse clip tests recovered 448 × 2040. Mean absolute RGB channel error below 1.1 on the generated lossy clips. |
| Chrome for Testing | A named synthetic tab was recorded with real browser screen capture and MediaRecorder. The output measured 448 × 2040. |
| Chrome and Edge extensions | Whole height, nested vertical panel, whole width, horizontal panel and RTL panel reconstructed exact pixels at normal scale. Cancellation, resize, switching, navigation, handoff expiry and partial-page warnings exercised. |
| Chrome at 125%, 150% and 200% | All five scenarios at each scale returned the expected dimensions and restored the measured position. Mean absolute RGB channel error after resizing back to the reference was below 1.6. |

The Windows WebKit build rejected the test video codecs. A real system clipboard write, physical mobile devices, third-party desktop windows and desktop browsers on macOS or Linux were not part of this verification. See [build instructions](BUILD.md) to rerun the checks.
