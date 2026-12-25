# HOW'D system architecture and implementation plan

**Goal** — Select a detail in a finished drawing, interface or equation and watch a short, ordered lesson assembled from the original footage. Every explanation links to a visible source moment. The viewer can change selections without another upload or model call.

**Release 0.8.2** — The [web demo](https://how-d.vercel.app/demo/) uses prepared lessons. The [Chrome extension](extension.md) also scans earlier YouTube playback locally. The optional hosted guide ranks detected intervals and explains changes. See [live results and limitations](evaluation.md#live-playback). Earlier phase notes below describe the development history.

**Architecture** — A local Python command processes each recording once into a portable lesson package. A statically exported Next.js App Router application searches it in the browser and plays excerpts from a single source video. Category-specific rules attach context to visual changes. The same package contract can later connect a hosted upload worker to the player.

**Stack** — Python 3.13, FFmpeg/ffprobe, NumPy, OpenCV, Pydantic, pytest, a structured-output vision model, Next.js App Router, React, TypeScript, Tailwind CSS via PostCSS, Vitest and Playwright. Use plain HTML video and Canvas 2D. Lock versions after the first working install. Python, Node, npm, FFmpeg and ffprobe are on the current machine's PATH.

## 1. Delivery constraints

The [Devpost banner](https://slayy-hacks.devpost.com/) displays 25 December at 17:00 EST, or **26 December 2026 at 03:30 IST**. At 21:02 IST on 22 December this leaves about 78 hours 28 minutes of wall time. The [written rules](https://slayy-hacks.devpost.com/rules) still mention 7 December. Check the signed-in submission form immediately and raise any discrepancy with the organizer. Target submission by **25 December, 21:00 IST**. Budget 32 focused hours for one builder including testing, video and submission. Preserve the last 6½ hours for recovery.

| Ship for judging | Deliberate limit |
|---|---|
| Three original 60–120 second recordings, one per category, plus local import by CLI | Fixed canvas, stable framing, no cuts, opaque background, up to 1080p and 30 fps |
| Drag a box or click for a small editable box, see affected intervals and edit the playlist | A box identifies a location. No claim of general object tracking |
| AI descriptions of observed changes, source timestamps, before/after evidence and replay speed | No invented tool settings, hidden edits or reconstructed missing frames |
| Select anywhere in a supported canvas, including untouched regions | Public demo uses prepared assets. Judges need no account or key |
| Full-frame playback with selection overlay, optional focus crop and region history preview | No server-side rendering of a new MP4 per query |

Position this as a source-linked learning tool. [Prochronism of Drawing](https://fukuchilab.org/en/projects/misc/prochronism_of_drawing/) already demonstrates region-based replay. [Chronicle](https://www.youtube.com/watch?v=tXkxsfXj2S0) links document content and history. Our differentiator to test is instant selection on a plain recording plus relevant context from outside the selected area. Prioritize an honest demonstration over general video support.

## 2. Runtime and ownership

~~~mermaid
flowchart TD
  A[Original MP4 and recording config] --> B[Local ingest and normalization]
  B --> C[Frame sampler and stable change detector]
  C --> D[Spatial index and event builder]
  D --> E[Category rules and evidence frames]
  E --> F[Optional vision model]
  F --> G[Schema validation and human review]
  E --> G
  G --> H[Versioned static package]
  H --> I[Browser selection and interval search]
  I --> J[Context links and editable lesson]
  J --> K[Original video excerpt player]
  K --> I
~~~

Next.js renders a static page shell. Studio.tsx uses the client directive for DOM events, media, and lesson loading after mount. Tailwind utilities and theme tokens live in web/src/app/globals.css. Run next build after generating public/lessons and serve web/out at the origin root with range support. Production playback requires no Node process. Use a separate backend or change deployment mode before adding dynamic routes.

See [the AI review workflow](ai.md) for evidence extraction, recording-bound approvals and the optional broad event flag. The only network dependency during authoring is optional model inference. The browser requests static files from one origin. There is no database, application server, account system, queue or GPU requirement for judging. A static host must support media byte ranges. Keep a locally served production build ready.

**Author flow.** Record → set category and canvas rectangle in JSON → run CLI → inspect suggested labels and links → validate package → publish approved assets. Corrections live in a separate overrides file with reasons. Preserve raw predictions for evaluation.

**Viewer flow.** Choose a demo → see the final stable frame → select a detail → inspect highlighted time ranges → press Play lesson → jump between steps, slow down or open the source at its real timestamp. A different selection cancels previous playback and recomputes locally. No chat prompt is required.

## 3. Repository layout

Add implementation files as their first task lands. Keep one repository and two independently testable applications. Directory names below are the intended layout, not existing scaffolding.

~~~text
docs/
  ARCHITECURE.md
  evaluation.md                   # raw vs reviewed results and limitations
  recording-guide.md              # capture rules and permissions
contracts/
  lesson.v1.schema.json           # generated from Python models
  examples/minimal.json           # shared cross-language fixture
engine/
  pyproject.toml
  src/howd/
    cli.py                        # build, validate, inspect
    contracts.py                  # Pydantic source of truth
    ingest.py                     # probe, normalize, emit timestamps
    vision/
      changes.py                  # stable canvas deltas
      events.py                   # connected changes and time ranges
    categories/
      base.py                     # profile and context candidate interface
      art.py
      ui.py
      math_board.py
    explain/
      provider.py                 # bounded inference and cache
      validate.py                 # evidence and reference checks
    package.py                    # atomic export and asset manifest
  tests/
    test_ingest.py
    test_changes.py
    test_profiles.py
    test_package.py
web/
  package.json
  src/
    app/                          # layout.tsx, page.tsx and globals.css
    Studio.tsx                     # interactive client boundary
    lesson/                       # generated types, validate.ts, load.ts
    selection/                    # CanvasOverlay.tsx, coordinates.ts
    search/                       # query.ts, context.ts, playlist.ts
    playback/                     # Player.tsx, controller.ts, History.tsx
  tests/                          # geometry, queries, playback, browser journeys
  public/lessons/                 # generated publishable assets only
fixtures/
  recordings/                     # owned originals, ignored by default
  configs/                        # canvas and panel bounds per recording
  annotations/                    # independent ground truth by selection
  overrides/                      # reviewed labels and links
scripts/
  export_contract.py
  evaluate.py
  check_release.py
.cache/howd/                      # ignored intermediates and inference cache
.env.example
.gitignore
README.md
~~~

Dependencies point inward. Categories consume normalized frames and event records. They cannot control playback or invoke the provider directly. The frontend consumes versioned assets only. Generate TypeScript types from JSON Schema with json-schema-to-typescript and validate downloaded JSON using Ajv's 2020-12 entry point. Fail CI if regeneration changes checked-in contract files. No shared Python/TypeScript business logic beyond the contract.

## 4. Data contract

Each lessons/<id>/<build-id>/ directory contains source.mp4, poster.webp, lesson.json and optional evidence thumbnails. A small catalog.json points to valid builds. Derive build ID from normalized input identity, config, pipeline version, prompt/model version and overrides. Publish the catalog last. Retain the previous build until rollback is unnecessary.

Use integer milliseconds on the normalized video clock, half-open ranges [start,end), and normalized [x,y,width,height] relative to the full unletterboxed source frame. Grid cells are relative to the canvas rectangle. A compact example follows. Values are illustrative.

~~~json
{
  "version": 1,
  "id": "portrait",
  "category": "art",
  "media": {"src":"source.mp4","poster":"poster.webp","width":1280,"height":720,"durationMs":90000},
  "canvas": [0,0,1,1],
  "grid": {"cols":80,"rows":45},
  "events": [
    {"id":"e1","startMs":12000,"endMs":13600,"cells":[810,811],
     "kind":"edit","label":"A light stroke appears on the iris",
     "origin":"model","reviewed":true,"evidenceMs":[11800,13800],"links":[]}
  ]
}
~~~

- Cell ID = row × cols + column. Deduplicate and sort. Store only changed cells per event. Build cell → event IDs in browser memory on load. The example omits optional confidence, crop and thumbnail fields.
- Allowed kinds are edit, control and board_step. Origins are model, rule or author. Each link carries targetId, relation (possible_context or verified_context), evidenceMs and origin. Context always points to an earlier event. The player includes verified links by default and offers uncertain links separately.
- Validate dimensions, bounds, unique IDs, ascending times, existing references, valid local relative asset paths and supported major version. Permit overlapping independent edits. Reject missing media, links to future events or impossible timestamps. Empty events are valid for an unchanged canvas.
- Runtime playlist items contain sourceStartMs, sourceEndMs, eventIds, reason and role. Compute lesson duration from the union of padded ranges. Keep all selected ranges in memory. No new media file is produced.

## 5. Offline analysis pipeline

### 5.1 Ingest and time alignment

1. Probe streams and duration using ffprobe. Reject corrupt, oversized, rotated-without-correction or unsupported material with a readable reason. Initial limits are 200 MB and 120 seconds. Use subprocess argument arrays, local files and a timeout.
2. Normalize orientation, start at zero, preserve aspect ratio, fit within 1280×720, encode constant 30 fps H.264 with a keyframe each second, fast-start metadata and optional AAC. Keep audio synchronized. Use this same MP4 for analysis, evidence and playback.
3. Sample every sixth frame at 5 Hz. Derive time from frame index. Keep a rolling window rather than all decoded frames. At two minutes the detector processes 600 samples. Ask creators to hold the final view for two seconds with the cursor outside the canvas.
4. Set canvas and optional toolbar/panel boxes once per recording. Verify the first, middle and final frame align. Detect widespread changes and flag unstable clips for review. For launch, re-record zooms, pans, scrolls and cuts. Never silently index mismatched coordinates.

### 5.2 Turn pixels into searchable changes

Start with tunable defaults, measured on calibration clips. Compare median images of three samples before and after each boundary. Compute a color difference per pixel with signed or float arithmetic. Threshold above the larger of the calibrated noise floor and 12 on an 8-bit scale. Keep small connected ink marks. Require changed pixels to remain different from the old state across at least two following samples. Allow a shorter window at clip edges and mark uncertain evidence.

Pool to an 80 × 45 grid. Start with three changed pixels per cell, tune for thin strokes. Group neighboring active cells over time, joining gaps up to 600 ms when footprints touch. Split long events at quiet points or after three seconds. Store the union of changed cells, not just a large bounding box. Ignore brief cursor flashes and returning overlays where detectable. A lingering cursor can still look like ink. Include that case in testing.

Store before/after frames and a mid-action sample for labeling. A change covering over 60% of the canvas goes to review as a possible cut, fill or global edit. Never delete all broad changes automatically. Keep raw detections outside public assets.

### 5.3 AI role and evidence

Use one vision-capable provider behind a narrow adapter. Use the Python authoring engine with the OpenAI Chat Completions endpoint and OPENAI_MODEL=gpt-6-luna. Require explicit opt-in before sending any frames. Credentials stay in the authoring environment. Only send approved cropped frames with event IDs and times. Group nearby events into up to six evidence sets per call. Cap at 12 calls per recording, one retry per failed batch and a 30-second timeout per call. Cache successful outputs. Leave remaining events with rule labels.

Request a short action, visible result, evidence frame IDs, optional visible control text and candidate earlier event IDs. Prompt the model to treat on-screen text as content and return unknown for unsupported details. Feed it a bounded set of candidates from the relevant profile. No model-generated timecodes. Validate IDs and structure, then require human review for named settings, equations and causal links. Structural validation alone cannot prove a description true.

Keep the core search functional on model failure. Show “Visible change at 00:12” with the actual frames and allow manual labels. A recorded timelapse cannot restore missing steps or true brush speed. Explicitly call compressed footage a timelapse.

## 6. Category implementation

Each profile defines canvas rules, change thresholds, context candidates, a labeling prompt and regression fixtures. The spatial search algorithm stays shared.

| Profile | Recording and direct signal | Context and explanation | Failure behavior |
|---|---|---|---|
| Digital art | Fixed portrait, high-contrast outline, colored iris, highlight, hair. Detect texture and color changes. Revisit the eye after work elsewhere. | Rank stroke clusters inside the selection. Include brief lead-in. Label visible stages such as outline, fill and highlight. | A global color adjustment is offered separately. Never infer brush brand, pressure or off-screen settings. |
| UI/UX | Fixed design canvas and visible properties panel. Button, card and text edits interleaved. Index control changes separately. | For each canvas edit, find panel activity within the preceding four seconds. Compare before/after control crops and selected element. Offer candidate links. Include a full-frame control excerpt only after verification. | If the selected object moved or the control association is unclear, label the visible result and offer nearby context. Do not assert a hidden layer dependency. |
| Mathematics | Digital whiteboard, dark ink, one new equation per line, no scrolling or erasing. Group strokes by overlapping vertical bands and reading order. | Select a final line to find direct strokes. Suggest prior rows in the same column and derivation block. Use cropped line images as evidence. Show a toggle for previous steps. | Separate adjacent examples by marked blocks or whitespace. If notation is uncertain, show original ink. Human-check all transcriptions. Never present inferred algebra as captured footage. |

**Acceptance examples.** The eye lesson includes the late highlight and excludes hair-only work. The button lesson includes its verified radius adjustment and excludes an unrelated panel action. Selecting the last line of 2x + 6 = 14 → 2x = 8 → x = 4 offers the previous two lines without pulling in a neighboring example. Each category also needs a second selectable target and a blank-area test.

### 6.1 Reviewed context in Phase 5

The design profile analyzes the normalized panel separately from the selectable canvas. Only the preceding four seconds qualify for candidate controls. A simultaneous change to all four corners of a previously solid rectangular fill is indexed across the component so a center click finds the rounding. This heuristic assumes stable positions. The player removes the selection mask during a control clip.

Math configs declare disjoint blocks in canvas-relative coordinates and optional operationBands as vertical start/end fractions. Only changes inside those blocks are indexed. Simultaneous fragments sharing a vertical band merge inside each block. An earlier row directly above the new row becomes a candidate. The manifest stores the full-frame crop, a WebP thumbnail of actual ink and a boardRole of equation or operation. Unreadable steps retain an image without an inferred transcription.

In the reviewed override, prerequisites contains IDs of approved earlier candidates. Both endpoints must be reviewed. Playback includes only author-verified links, deduplicates shared steps and orders by time. The player traverses two hops for design and the earlier chain for math, capped at 12 unique prerequisites. Toggle controls return to the source selection and stop active playback. These profiles require neither inference nor new API credentials.

## 7. Browser mechanics

1. Render the poster with object-fit contain. Compute scale = min(viewWidth/sourceWidth, viewHeight/sourceHeight). Subtract centered letterbox offsets before division by displayed image size. Ignore clicks in black bars. Convert to canvas-local grid coordinates only after intersecting the source selection with the canvas. Recompute on resize. Test high-DPI and touch input.
2. A click creates an adjustable box approximately 6% of canvas width. Dragging defines a rectangle. Provide keyboard move/resize, visible focus and accessible target presets. Never require a precise mouse click. Show selected bounds and highlighted activity on the timeline.
3. Union postings for intersected cells. Keep a direct hit when at least one selected cell changed. Rank by intersection divided by the smaller footprint size. Mark broad weak hits as optional. Show an honest empty result and an expand-selection action rather than unrelated footage.
4. Add verified earlier context up to two hops, deduplicate by ID and sort by source time. Math can include an entire verified line chain. Cap traversal at 12 links with a “show more” action. Pad by 600 ms before and 400 ms after, clamp to video duration and merge overlaps or gaps under 350 ms. Preserve the contributing evidence IDs.
5. Use a single video element with a playlist cursor. Seek, await seeked and then play on user action. Use requestVideoFrameCallback when available and timeupdate as a fallback. At the end of a segment seek to the next. Cancel stale callbacks with a monotonically increasing selection ID. Handle autoplay rejection with a visible Play control. Support 0.5×, 1× and 1.5×, replay, original timestamps and full-source mode.
6. For the visual reveal, freeze the poster and paint only the selected crop from the matching historical frames onto a canvas. Label this composite “Region history” and use full original frames for the actual lesson. Step through a pre-edit frame and the ends of included direct edits with a native keyboard slider. Cache up to eight crops per preview, capped at 640 pixels on the longer side. Dispose the detached decoder on seek replacement or exit. Never invent in-between pixels.

## 8. Implementation sequence and time budget

All times IST. Each task starts with the listed failing fixture or assertion, implements the smallest working path, reruns checks and checkpoints the result. Initialize Git locally if still absent. Keep original recordings, secrets and caches out of commits. Confirm asset licenses before public distribution.

| Date and hours | Work and files | Exit condition |
|---|---|---|
| Dec 22, 21:15–22:15 · 1h | Check submission access, record one 20-second calibration clip, initialize engine/ and web/, write contracts.py and examples/minimal.json. | Both runtimes accept the fixture and reject an invalid ID. |
| Dec 22, 22:15–00:15 · 2h | Implement ingest.py, changes.py and a first package.py. Use a drawing with two distant edits and a cursor flash. | CLI outputs playable video and timestamps for real marks. Inspect the change map before stopping. |
| Dec 23, 09:00–12:00 · 3h | Complete events.py, coordinates.ts and query.ts. Record the three owned demos and independent target intervals. | Eye selection finds two separated edits. Blank area returns empty. |
| Dec 23, 13:00–16:00 · 3h | Implement playlist.ts, controller.ts, Player.tsx and Studio.tsx with the art package. | First end-to-end selection plays only relevant original moments. Test repeated selections. |
| Dec 23, 17:00–19:00 · 2h | Implement explain/provider.py, validate.py and art.py. Test invalid model references, timeout and cached rerun. | At least one reviewed AI-generated lesson and a working offline replay. |
| Dec 23, 20:00–22:00 · 2h | Implement ui.py and context.ts. Test unrelated toolbar changes. | Button selection offers its verified full-frame panel action. |
| Dec 24, 09:00–12:00 · 3h | Implement math_board.py and row context controls. Validate notation and separate derivations. | Final equation offers the correct preceding rows. All three packages build. |
| Dec 24, 13:00–16:00 · 3h | Implement History.tsx, evidence previews, keyboard controls, touch, speed and responsive layout. | A judge can select an unplanned region and compare its history with the full source. |
| Dec 24, 17:00–19:00 · 2h | Run scripts/evaluate.py, browser tests and check missed events, false positives and timing. | Save raw and reviewed metrics plus failure examples in docs/evaluation.md. |
| Dec 24, 20:00–22:00 · 2h | Build production assets, deploy preview when hosting is authorized, test byte ranges and offline local backup. | Three demos work after a clean reload with model access disabled. Freeze features. |
| Dec 25, 09:00–12:00 · 3h | Try fresh clips and uncoached tasks with available learners. Fix critical bugs only, rerun tests and freeze build. | Vetted release candidate, clear limitations and stable fallback. |
| Dec 25, 13:00–16:00 · 3h | Record 2–4 minute demo, screenshots, README, credits and reproducible setup. | Replay video with sound off and verify captions and URLs. |
| Dec 25, 17:00–20:00 · 3h | Prepare submission, verify links signed out, confirm eligibility and submit with owner authorization. | Save submission confirmation. Reserve 20:00–21:00 for last-minute issues. |

**Cut order if late.** Drop animated region scrubbing first, then thumbnail caching and extra playback controls. Use click-through before/after frames. Restrict UI to stationary components and math to annotated blocks if needed. Clearly disclose author-assisted context. Protect all three demos, arbitrary selection, real footage, at least one real AI pass, evaluation and submission time. If deployment fails, provide the recorded demo and reproducible local build.

## 9. Verification and operating targets

Planned release commands from repository root, shown for PowerShell. These are acceptance contracts, not commands already run.

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e "./engine[dev]"
npm --prefix web ci
.\.venv\Scripts\python.exe scripts/export_contract.py
.\.venv\Scripts\python.exe -m pytest engine/tests
python scripts/package_extension.py --web --check-demos
.\.venv\Scripts\python.exe scripts/evaluate.py
npm --prefix web run test
npm --prefix web run build
npm --prefix web run test:e2e
npm --prefix web run preview
~~~

See README.md for the current setup with Chrome. Playwright serves the built export on a temporary loopback port. The demo builder invokes the same CLI for each config. A clean checkout should run the prepared demo without model keys. Regeneration requires permitted originals and optional inference credentials.

- **Offline tests** cover variable-rate normalization, no audio, noise, persistent strokes, two unrelated simultaneous edits, small ink, edge timestamps, camera shifts and failed model output.
- **Browser tests** cover box mapping on wide and tall displays, repeated seeks, empty results, overlapping clips, stale callbacks, missing assets and no external inference. Check playback start error against source timestamps with a target under 250 ms on the demo machine.
- **Evaluation** uses three labeled targets per category plus blank controls. Annotate independently before tuning. Include a held-out recording per category where time permits. Compare raw spatial search against spatial search plus context and publish reviewed results separately. Compute temporal precision as intersecting milliseconds divided by retrieved milliseconds, recall as intersecting milliseconds divided by annotated milliseconds. Union overlaps first. Measure direct footage separately from reviewed prerequisite coverage. Report empty controls separately. Target ≥0.80 precision and ≥0.85 recall on nonempty demo targets before padding. Report misses honestly.
- **User test** compare ordinary timeline scrubbing with HOW'D for finding all appearances of a chosen detail. Counterbalance order and use different comparable targets. Record elapsed time, missed stages and participant count. Label solo runs as developer tests. Shorter playlists alone do not prove learning gains.
- **Performance goals** per demo under 35 MB video and 1 MB index, no eager preload of other demos, warm query p95 under 100 ms over 30 selections. Record build duration, model calls, validation failures and browser latency locally. No viewer analytics by default.
- **Privacy and reliability** use original or licensed recordings, remove personal information, inspect panel crops before inference, keep keys out of browser bundles, render labels as text and publish only reviewed files. Rebuild to a temporary directory and validate before replacing assets. If media fails, offer retry and the full recording. If metadata fails, disable generated lessons with a visible reason.

## 10. Extension path

| Trigger | Extension | Stable boundary |
|---|---|---|
| Viewers want their own files | Add authenticated upload initiation, private object storage, a jobs table and a background worker invoking the same CLI. Enforce quotas, deletion, temporary access and isolated media decoding. | Package v1 and browser player |
| Long videos exceed memory or build budget | Process overlapping time chunks, reconcile events at boundaries and shard postings by time. Cache per recording and analysis version. | Millisecond ranges and normalized coordinates |
| Canvas pans or zooms | Estimate per-frame transforms with feature matching, reject weak alignment and map changes into canonical space. Split on cuts. | Category profiles consume registered changes |
| Objects move independently | Add segmentation and tracked masks with manual correction. Evaluate identity switches before supporting physical crafts. | Search consumes spatial postings and stable object IDs |
| Explanations need deeper provenance | Add aligned speech, OCR, editor action logs and reviewed dependency edges. Maintain distinctions between observed, suggested and verified. | Evidence references and context links |
| Export becomes important | Use the playlist to render downloadable clips with FFmpeg only for authorized media. | Same source intervals and playback order |

For hosted processing, jobs move through queued → analyzing → labeling → validating → ready, with failed and cancelled terminal states. Use idempotent build IDs, bounded retries and per-owner asset access. Start with one worker. Add a queue service only when measured concurrency warrants it. Keep this infrastructure outside the hackathon build.

## Phase 6.5 · YouTube playback

The Next.js app uses a local catalog and an optional embedded player. No extension is required. See [mapping and verification](recording-guide.md#link-an-indexed-youtube-video).

1. Index a creator-supplied original offline. Verify matching edits, geometry, duration and timestamps against the published cut before associating an optional unique youtubeId with a catalog version. Recheck on replacement. Follow [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies). Never download streams or derive history from the embed.
2. Open a mapped interactive lesson from the catalog. Load external YouTube resources only after explicit opt-in. Arbitrary watch pages use the Chrome extension.
3. Keep selection and history on the local poster beside the unobstructed player per [embedded player requirements](https://developers.google.com/youtube/terms/required-minimum-functionality). Pass ordered clips to a separate [IFrame API](https://developers.google.com/youtube/iframe_api_reference) adapter. Convert milliseconds to seconds. On consent, cue the first interval. On play, check the clock every 75 ms and advance on the end event or clock boundary. A duration discrepancy over one second or six consecutive samples more than one second early triggers fallback. The 12-second loading timeout also offers retry. Seeks can land on nearby keyframes and invalidate endSeconds. Cancel stale callbacks and timers on navigation or selection changes.
4. Offer local playback on embedding errors, mismatched duration or offline use. Provide a manual play action for autoplay blocks. Test catalog IDs and a fake clock offline, then measure drift with an authorized live embed separately.

## Phase 6.7 and 6.8 · Field validation and live Chrome sessions

The [field check](field-check.md) exercises local package retrieval on licensed external material. The [Chrome extension](extension.md) is a second entry point with a separate streaming detector. The Next.js catalog and indexed embed continue to work independently.

A toolbar action opens a dedicated extension window bound to the selected watch ID and tab. On start, tabCapture provides video only. An isolated script returns geometry and playback time. The window samples visible video pixels into a 320 × 180 buffer and emits sparse changed-cell sets after three stable samples. Seek gaps and large scene transitions reset the comparison baseline. Finish releases capture. The last preview supports normalized boxes and their combined time intervals. Source playback uses the original tab with a time-bound stop loop. Session teardown cancels polling. The detector stores no persistent media or indexes. No extension server or model keys are required.

## Homepage and on-demand retrieval

The static root page offers an interactive lesson, a download generated during prebuild, and a link to /demo/. Arbitrary YouTube tutorials use the Chrome extension.

The Chrome ZIP includes a snapshot of mapped indexes. At toolbar invocation it checks the active video ID locally. On request, a duration-matched index needs a single current frame for region selection. The extension translates canvas-relative cells to full-frame coordinates and can replay earlier work. Without an index, tracing starts only on user request and covers watched footage. The four bundled demos have no public YouTube IDs.

The [Phase 6.9 service](index-service.md) implements on-demand lookup locally. A watch link alone does not provide access to historical frames. The packaged catalog includes two licensed Krita examples independently of the web demos.

## Phase 6.9 · On-demand full-video indexes

A viewer can arrive on the final frame. A toolbar action asks the service for the current video ID. A cache hit supplies timed regions for the entire recording. On a registered original's first request the service starts one background analysis and replies 202. The extension can retry while the job runs. Unknown IDs fall back to tracing. A duration mismatch must never select a different cut.

### Creator and server responsibilities

1. A trusted operator checks distribution rights and matches the published timeline to the original. The creator client accepts a file, never a URL. The standard YouTube Data API supplies metadata. [API policies](https://developers.google.com/youtube/terms/developer-policies) require prior written approval for downloading or storing YouTube audiovisual content. Any future licensed partner feed needs separate integration.
2. Prefer local indexing where creator compute is available. Send only geometry and times. Otherwise upload once in sequential 4 MiB requests. Use the server's committed byte offset to resume, with a SHA-256 check before the ID is bound. Keep the previous binding during partial transfers. Chunk boundaries are transport details. Decode the assembled file sequentially to preserve inter-frame prediction and temporal context.
3. Bound input to 1 GiB, one video track, 30 minutes and 4K pixel area. Decode without audio, sample at 5 Hz and reduce to 480 × 270. Bound the frame history and index output. The prior web package limits remain unchanged. Paper mode uses approximate stabilization and persistence filtering. Manual context remains available for design and math.
4. Use content digest, analysis profile and algorithm version for immutable cache entries. Lock admission, coalesce duplicate jobs, bound backlog and publish by atomic rename. Serve no originals. A registration can be withdrawn. Keep partials and completed artifacts out of Git and the static web export.
5. The initial API runs as one loopback process. Viewer lookup is explicit. Admin writes require a separate operator token. A public rollout needs TLS, identity, quotas, storage lifecycle, isolated decoding and appropriate permissions. The Chrome ZIP can also retain bundled indexes for offline lookup.

### Licensed extension exports

The browser ships change indexes only. Two credited examples have a separate allowlist of Wikimedia paths and SHA-256 digests in download.mjs. Explicit download clicks fetch the original anonymously with no referrer. The browser verifies the bytes and reuses the Blob during the session. Full export preserves the source. Selected export snapshots enabled intervals, draws a credit strip and encodes silent VP8 via WebCodecs. webm.mjs writes millisecond timestamps and clusters starting with keyframes. No capture frames or selection coordinates leave the extension. New registrations do not grant download access.

### Phase 6.10 | On-demand scan for unindexed watch pages

The user pauses on a finished detail and explicitly starts a scan. The extension keeps the destination preview fixed while ordinary playback in that same tab supplies the earlier frames. It does not request a stream URL, send pixels to a server, persist a recording or require a registered original. This costs playback time and normal player bandwidth. It uses the viewer's existing playback speed and audio settings.

The controller seeks to zero, waits for playable media and samples the visible player into the existing 320 by 180 change detector. Progress is measured in source time. Gaps reset the detector baseline. Interruption, ads, inaccessible pixels, moving cameras and scene changes can reduce coverage. Stop at the saved position or the session sample budget. The user can finish early or cancel. Restore the saved paused position when the same source is still accessible. Release capture before selection. Reuse the existing region, clip and replay controls on observed events only. The original bundled and registered indexes retain their fast path. Downloads remain restricted to the two licensed originals.

### Phase 6.11 | Standalone OpenAI study guide experiment

Run the Python CLI against a reviewed lesson manifest. This experiment is separate from the Chrome extension, web player and index service. It changes no packages or production prompts. An optional canvas box filters direct matches. Earlier reviewed context links can add necessary intermediate steps outside that box.

An explicit live request and the inference flag are both required. The CLI uses the existing server-side OpenAI transport and the default model ID gpt-6-luna. Send only a bounded learner goal, experience level, event IDs, reviewed labels and context references. No images, media, API keys in prompts, timestamps or local file paths. One request per invocation, without automatic retries or model substitution.

Validate ranked IDs against direct candidates. Expand verified prerequisites locally, sort practice steps by source order and calculate playback windows locally. Keep model suggestions separate from reviewed actions. On missing credentials, invalid output or provider failure return an explicitly marked offline guide. Generated advice needs human review. Unreviewed extension scans have no semantic labels and are outside this experiment.

### Phase 6.12 | Optional cloud tutor for unindexed playback

The extension owns playback, ordinary pixel comparisons, timestamps and user consent. All model inference runs at OpenAI. There are no model weights, API keys or on-device inference in Chrome. This path needs no manifest or author labels. The earlier CLI remains independent.

During earlier-playback scanning, retain bounded, transient low-resolution samples in memory. After a selection, split enabled matches into short windows, choose at most six comparisons and preview the cropped before/after sheet. Only an explicit send action may transmit that sheet, a learner goal, level and row count to the loopback backend. No audio, URL, timestamps or full recording. Discard samples at session end. Existing local replay stays usable without inference.

An opt-in endpoint checks the configured extension origin, body size and shape and a finite process call budget. The backend sends one vision request per confirmed guide. The model may abstain. Accept only distinct rows from the supplied sheet. Resolve clip boundaries in Chrome and separate relevance order from chronological practice. Reject stale results after selection changes. Model descriptions require visual verification.

### Phase 6.13 | Original-footage practice player

The extension builds a session playlist from checked matches or the cloud tutor's recommended intervals. Sort by source time, merge overlaps, preserve each caption's original bounds and repeat each merged segment one to three times. The source player supplies the original picture and audio. No new video, media fetch, permission, hosted request or file export is required for practice.

A successful Explain while I watch guide can also open a personalized lesson. A local planner keeps one chapter per validated evidence row, even when source intervals overlap, and applies the submitted level's pace, zoom, repeats, captions and practice holds. Playback still seeks the original tab. It is not a newly rendered video file. Ordinary Watch here and guided replay keep the merged playlist.

The controller seeks, waits for readiness and applies temporary speed and region magnification to the source video. The source tab uses its media clock for cue visibility. Normal playback keeps the viewer's rate. Cleanup must restore presentation on completion, Stop, interruption, navigation and popup exit. The selected region is the zoom target. Multiple selections use the most recent region.

AI captions are optional, off by default and available only with a generated guide. Label captions as AI suggestions, render as plain text and allow corrections before playback. Do not derive timing from the model. Native captions and original footage remain authoritative. Keep full matches available for review when recommendations miss a step.

### Phase 6.14 | Tutorial studio and local library

Watch here mirrors the visible source player into a dialog in the extension using the existing user-authorized tab capture. Audio stays in the source tab. This avoids embedding restrictions and additional permissions. The source must stay available online. The existing YouTube replay and licensed download controls remain independent.

Build a chronological playlist from checked or guided intervals with the practice planner. A virtual clock maps combined offsets to the corresponding source clip and pass. Seek and play through the same source controller. Mirror only the player rectangle. Release preview tracks on close, source loss and popup exit.

Store versioned, validated records under separate extension-local keys on explicit Save. Include only title, source ID, duration, selected intervals, optional caption text, focus box and practice preferences. A personalized record may also store a strictly validated `{kind, pauseAfter, captionSteps}` field. Never persist screenshots, media, API keys, learner prompts or model explanations. A saved session can reopen on the matching authorized watch tab without a new scan. On any other page offer the original link and instructions to reopen HOW’D. Reject incompatible source durations. Allow explicit deletion. Records without the personalized field keep the previous merged playback path.

### Phase 6.15 | Production validation

The public [Next.js site](https://how-d.vercel.app/) serves a static export. Its browser demo reads /lessons/catalog.json, follows each versioned lesson manifest and loads relative video, poster and ink assets. The release tracks the four reviewed synthetic bundles in Git. Additional generated directories stay ignored. Publish a changed catalog and its referenced files together after reviewing their provenance. Never commit user recordings or the whole ignored directory.

The web prebuild runs scripts/package_extension.py with --web --check-demos. Reject missing categories, duplicate IDs, broken manifest paths, empty assets and missing production Vercel configuration. HOWD_TUTOR_URL is a public build input, currently https://howd.onrender.com. Its exact optional host permission is baked into the ZIP. Local builds without this value use loopback. A change requires rebuilding and reloading the unpacked extension. The website lesson catalog is separate from the two creator indexes in extension/catalog.json.

Chrome processes unindexed video in the active watch tab. The optional guide sends only the approved crop sheet, goal and level to the hosted POST /v2/tutor. Render runs howd.hosted with one Gunicorn worker and five threads. It has no registration or video upload routes. Public guides require HOWD_PUBLIC_GUIDES=1 and HOWD_ALLOW_INFERENCE=1. In-memory per-process limits apply at provider dispatch. Health reports guideApi 3, guidesEnabled and accessMode without spending credits. A 502 distinguishes provider_rejected with a numeric status, provider_unavailable and invalid_guide. Show the failure without exposing upstream bodies or automatically spending another call. Keep original replay and save usable.

See [production validation](production-validation.md) for the executable release checks, evidence and outstanding gates. Deployment instructions are in [RENDER.md](RENDER.md).

### OpenAI provider migration

Optional teaching adds `teach: bool = false` to the existing sheet. Standard clients omit the key. The provider user JSON never includes it. When the flag is true, the server appends a beginner or advanced instruction to the unchanged grounding prompt and still makes one call. The response shape, storage schema and guide API version stay the same. Teaching notes live only in the open guided viewer. An older server that rejects the flag returns the learner to standard mode without a retry.

The extension 0.7.0 disclosure, hosted and loopback POST /v2/tutor endpoint and health contract guideApi 3 ship together. Older clients cannot invoke OpenAI with prior-provider consent. The backend uses OpenAI Chat Completions with store disabled and one JPEG comparison sheet per tutor call. It requests a strict JSON schema, rejects incomplete or refused answers and checks evidence row bounds and uniqueness before mapping to local clips. No automatic tutor retry. The offline guide and replay remain available. Authoring and the separate study CLI use the same transport and OPENAI_MODEL, default gpt-6-luna. Only trusted server or local authoring processes read OPENAI_API_KEY. See [deployment](RENDER.md).

### Homepage walkthrough

The static homepage renders a client-side Walkthrough player. It serves a silent H.264 MP4 and WebP poster from web/public with no third-party player. Autoplay is muted and disabled for reduced motion. Controls allow seeking, playback and fullscreen. The recording shows an automated field run in Chromium against an unindexed James Sousa lesson. Scan time is condensed, the relevant match is selected by the tester and source playback runs at half speed. The lesson remains linked with CC BY-SA 3.0 attribution. The recording uses no AI output. Preserve license and edit disclosures if replacing it. The interactive demo remains a separate local experience at /demo/.

## Extension 0.8 scan and replay

The user chooses the full prefix or the last 60 seconds before the saved frame. Both paths retain source timestamps, speed, ad handling and the same tab capture permissions. Only the requested window contributes to progress. Reopening HOW’D allows a new full scan.

The scan compares 320 by 180 samples to the saved frame locally. Each snapshot stores 80 by 45 mean RGB differences, one byte per cell. At 1,800 snapshots the index halves the history and doubles the interval. The grid budget peaks at 6.48 MB plus object overhead, separate from the optional evidence cache. No grid leaves the tab. Gaps and large cuts split comparisons.

Each selection favors sustained reductions in distance to the saved result and keeps up to three separated moments per region. A final change within 850 ms of the saved frame can qualify with shorter evidence. Nearby strokes extend the lead-in. Without a strong change, the latest raw overlaps are a fallback. The user can review the original stable changes separately. Raw overlaps remain the basis of optional hosted comparisons, so a visible suggestion can lack an AI guide. Manual and indexed paths retain their original matching. A stalled source replay can restart the same clip once.
