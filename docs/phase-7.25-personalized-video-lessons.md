# HOW’D Phase 7.25 | Personalized video lessons

You are Grok 4.7 High, the implementation engineer in this repository. Implement this feature in the Chrome extension, test it end to end and commit each working chunk. Work solo, one chunk at a time. This is an additive release before submission. Start with the repository as it exists. Do not spend a turn restating this plan.

## The 15-second product promise

A learner has selected a detail, asked a question and obtained an AI teaching guide. One click on **Watch my personalized lesson** plays original footage with the right pace, framing, repetitions, captions and guided practice for the level that generated the guide. No second inference request, no manual construction, no new setup. The learner can still choose the existing player and custom settings.

Deliver a real playable sequence inside the existing extension viewer, using the active YouTube tab. The AI already selects evidence rows and supplies teaching content. A deterministic local planner assembles the lesson. Do not call it a newly rendered video file. No downloading YouTube media, generating frames, server-side video processing, new AI model, paid voice, new service, Redis, website redesign or permissions. Preserve licensed download paths unchanged.

## Start here

1. Read git status -sb, git log -5 --oneline and applicable AGENTS.md. At planning time local main had two useful unpushed Phase 7.2 commits (22bacc1, 7a28a1a) and unrelated untracked web/AGENTS.md. Preserve all current work. Do not reset, stash, checkout user files, discard untracked files, stage the whole repo or amend anyone else's commits. If the current tree differs, adapt. Read the relevant Next guide when required by web/AGENTS.md.
2. Read only the current chunk's source and tests. Use rg to find call sites before changing signatures. No dependency upgrades. Establish the free baseline using commands below. Keep .env values out of chat and logs. No live paid inference or production mutations. No push, submission or deployment without separate authorization. The two earlier paid pairs are already spent.
3. Keep an ignored phases/07.25-progress.md with completed chunk, files, exact test results, commit ID and next action. When context grows, resume with the next chunk and this log. No agents or parallel edits. Before each commit run git diff --check, stage explicit paths or hunks, inspect git diff --cached and git diff --cached --check. Use one short descriptive commit per working chunk. Fix failures rather than weakening tests or moving the reference target.
4. Existing demo footage is the fallback. Do not overwrite dist/phase-7.2, dist/HOWD-phase-7.2.zip, web/public videos, production ZIP, or previous raw evidence. Copy existing dist/howd-chrome.zip and web/public/howd-chrome.zip to a fresh ignored backup folder before tests that regenerate them. Produce a local candidate at the end. Do not publish it on a partial pass.

## What already exists

| Path | Contract to preserve |
| --- | --- |
| extension/tutor.mjs | resolveSteps validates 1-based row IDs, maps to local clips, preserves original rank and sorts chronologically. step.caption is a learner edit. The callback onGuide(steps,submitted) has the actual submitted level, teach flag and goal. Form controls can change while the previous guide stays visible. |
| extension/studio.mjs | setupTutor callback owns guide and teaching. activeCaptions reads the existing checkbox. preferences and draft(guided) read the manual controls. startQueue, next, progress polling, stopReplay, session tokens and bounded recovery own source playback. |
| extension/practice.mjs | planLesson merges touching or overlapping intervals, then repeats. Preserve that behavior for regular, guided and old saved playback. |
| extension/library.mjs | lesson(data) validates and strips unknown fields. timeline(data) creates parts and offsets in source seconds. from(t) trims the first part. Storage prefix howd.lesson.v1. Existing stored tutorials must survive. |
| extension/viewer.mjs | setupViewer, open, run, sync, stopped, pause, save, shelf and dialog cleanup already handle mirroring. Existing teaching uses noteAt and sourceAt. These are ambiguous when two personalized steps share source time. |
| extension/source.mjs | sourceVideo and presentLesson run in the source tab without closures. Speed/zoom/caption setup, end handling and cleanup are already implemented. The mirrored video can already include source overlays. |
| extension/studio.html and studio.css | Existing controls #watch, #play, #watchGuide, #guided, #captions, #rate, #zoom, #repeat, #guideOption, #tutor, #lesson, #viewer, #picture, #scrub, #toggle, #store, #teachPanel, #teachTry, #chapters. Keep their semantics and IDs. |
| scripts/package_extension.py | Explicit FILES list. Register any new extension module and verify the actual ZIP contains it. |
| web/tests/hosted-extension.mjs, web/tests/extension.mjs | Existing hosted mock and loopback browser fixtures. Extend them or add a narrow independent scenario. |
| web/tests/youtube-live.mjs, web/tests/record-guides.mjs | Existing live source tests. The hosted recorder can spend money. Do not run it. Add a separate free mock field path if needed. |
| docs/evaluation.md | Phase 7.2 records verified source, selection and timing. Caption quality is limited by visual evidence. |

## User journey and visual design

Leave the pre-guide screen, regular replay controls and the explicit AI send flow intact. Use existing fonts, CSS variables, colors and rounded controls. No additional modal, wizard, top navigation, side panel or duplicate level picker. No automatic paid request. Keep the existing guide accessible even if the new planner fails.

1. In #tutor, when Explain while I watch is checked, add one short line to the existing helper: “Includes a video lesson at your pace.” Preserve the existing cost and consent text. Do not require a second checkbox or auto-check this one.
2. Only after a successful nonempty teach=true result, reveal a compact block at the top of #guideOption. Also offer a small text link near #guideStatus after success to jump/focus the same action if offscreen. Never auto-scroll, move focus or autoplay on response. Use the actual submitted level. If controls have changed, retain the existing previous-guide warning and label the action with the old level until a replacement succeeds. Do not silently relabel or re-charge.
3. This block has one primary button. Keep existing manual and guided alternatives visible and usable. Avoid stacking several equally prominent actions. Existing #watchGuide can take secondary styling only while the personalized action is displayed. Hide the block on invalidation, empty results, invalid intervals, missing region or absent teaching metadata. Keep ordinary captions opt-in. The new action explicitly previews its own caption defaults.
4. Suggested compact copy for a two-step beginner guide follows. Pluralize and derive values from the actual plan. If all captions were cleared, omit the captions claim.

```text
YOUR VIDEO LESSON                          Beginner
2 steps · 0.5× speed · 2× zoom · 2 passes
Captions on · Practice between steps
[ ▶ Watch my personalized lesson ]
Watch guided lesson here    Play guided lesson
```

5. On click open #viewer directly. Use existing player, controls and transport. Put a compact level, step number and pass indicator above or adjacent to #picture. Keep the picture the largest element. Prefer one legible caption strip immediately below the image without obscuring the selected region. Use the current teaching panel for Why and Try. Avoid printing the same caption twice. If using the strip, disable duplicate injected source cues only in this path. Leave legacy YouTube captions and manually edited captions alone. Let the learner turn personalized captions off and back on without a request. Treat cleared text as intentionally absent. Do not display filler.
6. At a practice boundary keep the final image visible, show the completed step's practice line and provide **Replay this step** and **Continue**. Do not show both Resume and Continue for the same action. The last step ends on **Play again** with its practice suggestion visible. Save and Close work in all states. Status updates should announce step transitions, never fire on every frame. Use semantic buttons, visible focus, keyboard accessible controls, no forced animation and a clear reading order at 360×740, 560×780 and 1080×800. Check long wrapped copy up to 320 characters, 4:3 source video and narrow panels. Avoid a timer-based forced restart.

## Exact defaults and data rules

| Property | Beginner | Advanced |
| --- | --- | --- |
| Speed | 0.5× | 1×, explicitly set even after a 2× scan |
| Zoom | 2× | 1.5× |
| Passes per step | 2 total, first play included | 1 |
| Caption | Edited caption or generated change | Edited caption or generated change |
| Coaching | Simple Why and a visible Try prompt | Technical Why and a comparison check |
| Practice | After the last pass of each nonfinal step | Pause only after the rank-1 key step if another step follows. Otherwise show the final check at completion. |
| Finish | Natural completion with final practice | Same |

- Use a pure builder such as buildPersonalizedLesson({steps,level,videoId,duration,box}). Pass only a validated, current teach=true guide. No reading live dropdown settings. Never mutate the items, manual controls, guide rank, saved records, source settings or active loopback behavior.
- Inputs are real resolveSteps entries {step:{row,change,why,practice,caption?},clip:{start,end,...},rank}. One through three steps. Validate finite source bounds 0 <= start < end <= duration and normalized region. Use source times exclusively from the captured evidence. No generated timestamps or new matching algorithm. If any essential input is invalid, leave regular guide/replay intact with a concise fallback. Never fabricate steps, divide a single real change into fictional stages, or use production video IDs as logic.
- Use stable chronological ordering, then original rank for ties. Retain a distinct logical chapter for each validated evidence row even if intervals overlap. Each chapter carries its own caption and teaching note. Do not feed these chapters through the normal merging behavior. Exact same source intervals with distinct row IDs must have deterministic identities. On re-entry, chapter jumps and overlaps use step index, not source time alone, to pick the right teaching. Keep noteAt and ordinary merging unchanged for legacy lessons.
- Cue text is (step.caption ?? step.change).trim(). An empty edit stays empty. Render via textContent, never innerHTML. Do not resubmit a goal or send edits. Start with personalized captions on when nonempty, allow a local toggle. Do not change the original #captions state. Avoid excessive zoom for large selections: use the highest supported zoom at or below the preset that keeps the full selected area visible, otherwise 1×. For example a 0.8-wide region cannot fit 2×. Verify edge boxes visually. Use existing source zoom exactly once, never also scale the mirrored canvas.
- Parts need immutable source start/end, chapter identity, pass, repeat, rank or precomputed practice boundary, and continuous offset. Example two rows [438,443] and [441,444], second ranked best. Beginner order is 1A,1B,2A,2B. Source length with repetitions is 16 s, expected media playback is 32 s at 0.5× before pauses or buffering. Advanced duration is 8 s. Distinguish combined elapsed time from original timestamps. Either convert UI time to playback seconds consistently for offsets, seek, bar, labels and remaining time, or leave existing internal source offsets and translate at the personalized view boundary. Never apply speed twice. Label any estimates as playback time excluding pauses. Gaps, replay waits and ads must not advance the lesson.
- Save only on explicit Save. Reopen should reproduce chapter order, per-step captions when enabled, pacing, repeats, zoom and pause boundaries with the original source. No network AI calls on save/reopen. Current viewer notes are session-only. Do not persist goal, level label, raw response, Why/Try, evidence, frames, provider data or credentials. Tell the learner exactly what is saved. Reopened practice boundaries may use generic “Ready for the next step?” without fabricated AI notes.
- Preferred storage is a strictly validated optional personalized field on the existing allowlisted v1 record, e.g. {kind:"personalized", pauseAfter:[0], captionSteps:[0,1]}. Define and test the zero-based mapping, especially if a middle caption is removed. Derive chapter order from stored clips. Check one to three ordered intervals, unique valid indexes, caption alignment, bounded lengths and nonfinal pauses. Do not serialize arbitrary object spreads. A record without the field follows the old path unchanged. Keep the current storage prefix and support corrupt entry display and deletion. Prefer a separate explicitly versioned format only if necessary and support both on read. No destructive migration.

## Playback lifecycle to protect

Current next(token) shifts the next part, source("progress", clip.end) reports state.ended, then the player advances. stopReplay(true) currently means complete. Calling it at a practice checkpoint would falsely mark the whole lesson finished. Do not treat ordinary source pauses or browser interruptions as a completed pass.

For a personalized run use a small explicit state model. A safe implementation is to give the existing viewer ownership of checkpoint state, with a synchronous boundary callback from studio before next(token). At a boundary, the source is already paused and restored. Invalidate the old poll/session, clear its remaining queue, stop mirroring without clearing the last canvas image, and hold the next exact offset. Use a distinct checkpoint state instead of sending Reach End or invoking stopped(true). The final practice state keeps the finished note even if the stored transport position is the next part's offset. On Continue call the viewer run function once from the next offset using a fresh epoch and user gesture. Prevent duplicate transitions or replaying skipped passes. Replay this step starts at pass 1 of the completed chapter, follows the same preset and returns to the boundary. Save must still serialize the full original plan.

Rules for transitions:
- Ordinary pause during a pass resumes from the same position. Scrubbing, direct chapter jumps and retries recalculate step and pass. An intentional jump bypasses prior practice stops. Only actual end of the last pass triggers a checkpoint. Never pause between a beginner's first and second passes.
- On open and on each seek, update caption and teaching immediately from chapter identity. Current renderTeach finds notes by sourceAt/clip time. It needs a personalized branch keyed by step identity to avoid swapping overlapping notes. Use the current step's rank only for ranking and choosing the advanced boundary. Preserve final step after playback ends.
- Closing during buffering or checkpoint, pressing Escape, invalidation, source changes, thrown capture errors, ads and rapid double clicks must cancel stale work. Preserve session and epoch guards. Stop acquired media tracks and callbacks, restore rate, scale, transforms, temporary captions and listeners. Never unmute, autoplay after closure or commandeer a different tab. Keep existing original playback and bounded stall recovery intact.
- No automatic request on playback, seek, step changes, settings, pause, replay, saving or opening a saved tutorial. Keep AI generation an explicit separate consent action. No replacement of local pairing, Render access mode, in-memory quotas or the new teachingRevision.

## Implementation prompts in dependency order

Use each section as the next chunk prompt. Complete and test it, inspect the diff, commit and update the small progress log before proceeding. Keep the code minimal and composable.

### A. Pure planner and acceptance tests

Write failing Node tests for both profiles, deterministic ordering, source bounds, rejected malformed metadata, edited or cleared captions, large and edge selections, frozen inputs, single step and overlapping two-step fixture. Implement the smallest pure planner in a dedicated extension module or existing practice module. Keep DOM, storage and requests out. Register new shipped files in scripts/package_extension.py. Run the new tests, legacy practice and tutor tests, and packaging checks.

Done when using the exact two-row example above yields the correct pass order, durations and pause decisions with no changes to ordinary planLesson. Also test rank 1 first versus last for Advanced. Commit `feat(extension): plan personalized playback from validated guide steps`.

### B. Timeline, identity and saved records

Implement a personalized timeline path and safe saved mapping in library.mjs. Preserve from(time), pass numbers, full interval for replay, correct remaining duration when seeking into repeated clips and chapter indexes. Keep untouched legacy shapes byte-compatible where feasible. Add tests for exactly adjacent, overlapping and identical source intervals, skip, restart, step boundaries, caption omissions, paused saves, v1 round trip, saved caption-off, malformed payload, unavailable storage and remove. Prove Why/Try and private input are absent from JSON. Inspect library listing for misleading counts/duration.

Done when the same saved plan reopens with correct cues and intentional boundaries, ordinary recordings still merge the old way, and no hidden provider callback runs. Commit `feat(library): preserve personalized chapters and saved playback settings`.

### C. Optional entry and viewer

Wire the new action in studio.html, studio.css, tutor.mjs where necessary, studio.mjs and viewer.mjs. Leave existing draft(guided), manual watch and guided playback paths available. Use a distinct openPersonalized method or explicit mode instead of overloading existing booleans. Snapshot current edits when the learner actually clicks. Use existing validated onGuide metadata. Render actual plan settings and step count. Keep the session-only practice content synchronized by step ID and provide accessible caption toggling. Mirror original frames only. Verify via isolated hosted mocks, including no extra send on any playback action. Do not make the new action appear for a normal guide, stale selection or empty steps.

Done when one click from both enhanced levels starts the correct original sequence and returning to manual replay keeps original preferences. Commit `feat(viewer): play level-specific video lessons with synchronized captions`.

### D. Practice checkpoints and recovery

Implement the lifecycle above with minimal changes to studio.next and the viewer. If helpful, extract a small state transition helper and test it without a browser. Ensure repeated clips, controls, restart, hide notes, close, save, copy, direct YouTube playback, original tab interruptions, and multiple consecutive lesson sessions all reset cleanly. Confirm end-of-video and seek-stall states never trigger two advances. Check that a paused checkpoint preserves a useful frame. Do not freeze an ad or a blank frame as practice material.

Done when the automatic holds, manual Continue and Replay this step, completion and restoration pass for one and two steps. Commit `feat(viewer): pause for practice at personalized step boundaries`.

### E. End-to-end tests, polish and screenshots

Extend the hosted mock integration with realistic clips and the same evidence for both levels. Keep existing standard, denied, stale-response, budget, cancellation, timeout and invalid-guide tests passing. Add fixture data only to tests and label mock results. Use a small deterministic local video and a mock provider that returns multiple validated rows to test overlap. If the current one-row calibration fixture is insufficient, add a test-only multi-event fixture. Do not fabricate live footage or hardcode a successful response in shipped code. Exercise the built ZIP from a temporary extraction with test-only origin grants. Do not change the production manifest permissions. Keep the previous runtime tests and add assertions beyond button visibility.

Take screenshots at narrow and wide sizes of the action, both playing levels, checkpoint and completion. Inspect them for clipped controls, obscured artwork, doubled captions, mismatched step/pass, unreadable contrast and incorrect zoom. Fix actual defects. Save local artifacts under .cache/phase-725 or dist/phase-7.25. No production changes from tests.

Done when the acceptance matrix below passes, raw source returns to its original appearance and speed, and requests counted by the mock remain unchanged throughout watch/save/reopen. Commit `test(extension): cover personalized playback from guide to saved replay`.

### F. Package and handoff

Bump the extension patch version from 0.8.1 to 0.8.2 if still current. Update relevant sections of docs/ARCHITECURE.md, docs/extension.md and docs/evaluation.md. Describe real-time original-clip assembly, caption handling, level defaults, privacy, saved limitations, coverage and remaining live checks. Keep unrelated documentation intact. Build the hosted candidate and verify its manifest, all imports, origin and package contents. Do not use scripts/check_release.py against the old live site as evidence for an unpublished ZIP. Do not replace public demo recordings. Leave both the tested candidate ZIP and a short judge walkthrough in dist/phase-7.25. Commit `docs: prepare the personalized video lesson release`.

## Acceptance matrix

| Scenario | Required observation |
| --- | --- |
| Default state and standard guide | No new action or changed caption default. Ordinary scan, trace, indexed replay, local pairing, custom player, guided replay, saved library and licensed downloads still behave as before. |
| Enhanced beginner | One click. 0.5×, 2× for small box, two actual passes for every step. One hold between two chapters. End on Play again. |
| Enhanced advanced | 1× even if source started at 2×, 1.5×, one pass. Pause after nonfinal top pick only. When top pick is last, no mid-lesson pause. |
| Level changed without new request | Previous guide keeps its submitted level and warning. New plan only replaces it on successful explicit generation. |
| Evidence and failure | Empty answer, missing preview, ordinary guide, cancelled request, rejected permission, 429 or 503 never trigger a new AI request or invalidate manual playback. No stale clips from a different region. |
| Caption editing | Edited text visible, cleared caption absent, caption toggle usable, no duplicate text on canvas and strip, long content wraps, tags shown as text. No changes to legacy checkbox. |
| Two overlapping intervals | Both chapters play with correct cues independent of rank. Jumping from second pass of one to first of the other selects the correct step even at the same original timestamp. |
| Transport | Speed and zoom visible on source during play. Verify currentTime advances, real pixels in canvas, scrub and duration mapping, remaining passes, repeated restart, original source stop and cleanup on all exits. |
| Storage | Save during pause and after completion. Reopen, seek and replay without AI. No raw crops or explanation data except explicitly enabled edited captions. Old saved records work. Saved-only generic practice text is honest. |
| Cost and packaging | Only the original explicit guide requests. No changed service, provider, API key, origin, permission, production fixture or remote code. All modules included in ZIP. |

## Windows PowerShell verification

From repository root in a fresh shell. Do not print secrets. Commands are to run during implementation, not evidence that this new feature works. Run separately and check each exit code before continuing. Replace commands only where the actual repository requires it. Allow at least three minutes for the hosted timeout scenario. If setup is missing document it instead of treating a skipped browser run as passed.

```powershell
$env:HOWD_ALLOW_INFERENCE = "0"
$env:HOWD_PUBLIC_GUIDES = "0"
$env:HOWD_VERIFY_TUTOR = "0"
$env:HOWD_FLOWER_TUTOR = "0"
$env:HOWD_RECORD_HOSTED = "0"
$env:HOWD_TEST_COMMONS = ""
$env:HOWD_COMPARE_LEVELS = ""
$env:HOWD_FIELD = ""
$env:HOWD_MOCK_TUTOR = "1"
$env:HOWD_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
$env:HOWD_TUTOR_URL = "https://howd.onrender.com"
node --test extension-tests/*.test.mjs
& $env:HOWD_PYTHON scripts/test_package_extension.py
& $env:HOWD_PYTHON scripts/package_extension.py --web --check-demos
npm.cmd --prefix web run build
Push-Location web
try { node tests/extension.mjs } finally { Pop-Location }
Push-Location web
try { node tests/hosted-extension.mjs } finally { Pop-Location }
npm.cmd --prefix web run test:e2e
git diff --check
git status -sb
```

Run your new focused tests as well. Browser tests use installed Chromium via Playwright. If needed set PLAYWRIGHT_BROWSERS_PATH to the installed browser cache. Keep offline hosted routes intercepted. Ensure test code fails closed if interception is missing. Run the final packaging command again after any packaging tests that overwrite artifacts. Inspect extracted candidate before copying to dist/phase-7.25/howd-chrome.zip. Do not change .env. No backend change is needed. If there is a real backend regression run the affected Python suite and explain it.

## Same-art acceptance and final demo

For the free field check use [FSI Inking a Drawing](https://www.youtube.com/watch?v=ZUzMB2T0yC4&t=450s), paused at 450 s, small upper lash selection centered x=0.20, y=0.30, original target around 437–444 s. Use Quick scan. Goal: “How can I make the upper lashes look fuller while keeping the lines separate?” Keep the same preview bytes and goal at both levels. With free mock inference, extend the field harness to explicitly click the NEW action and verify playback. The existing compare branch only checking #watchGuide is insufficient. Keep mock and paid modes separate. If a mock returns an unrelated row, label that as mechanics-only and do not claim teaching quality. Report real network failures separately from deterministic tests. Do not alter extension logic or the label to pass this example.

```powershell
$env:HOWD_FIELD = "art"
$env:HOWD_QUICK = "1"
$env:HOWD_COMPARE_LEVELS = "mock"
$env:HOWD_RECORD_HOSTED = "0"
Push-Location web
try { node tests/youtube-live.mjs } finally { Pop-Location }
```

If desired, use previously saved sanitized guide samples for a clearly labeled offline regression with matching test intervals. No old result may be represented as fresh inference or included in the shipped ZIP. The previous 7.2 recording proves teaching notes, not these new automatic presets.

After free acceptance, stop for approval before any paid hosted retake. A later authorized recording requires the NEW candidate package, a dedicated new artifact directory, recorded proof of the selected preset and full playback, original live evidence and two explicit submissions maximum, one per level. Never reuse the hardcoded .cache/published72 extraction or approval file for a 7.25 release. Keep the three existing demo videos intact. Before using new footage in the final film visually confirm the result against the artist's actual strokes. If a prior model description is wrong, flag it and use truthful footage. Do not spend additional calls automatically.

Suggested 30-second demo cut after successful live verification:
- 0–4 s. Show the selected eye, the learner's question and Beginner.
- 4–15 s. Click Watch my personalized lesson. Include a slow close-up and the real pass counter advancing. If the model returns one step, show its final practice instead of implying a between-step pause.
- 15–19 s. Show the same selection and question with a separately submitted Advanced guide. Condense the wait with a visible edit.
- 19–28 s. Show the faster replay, actual technical check and real step transition if available.
- 28–30 s. End on Save tutorial and the saved entry. Never imply saved coaching or offline media.

## Release decision and report

Ship only when critical playback, original control restoration, zero extra requests, legacy saves and actual ZIP smoke checks pass. Keep the fallback existing player usable if the new path fails. If time becomes short, skip decorative polish and optional recording work before cutting tests. Never ship a broken branch to meet a deadline.

Report concise commit IDs, changed paths, exact test totals and failures, mock versus live evidence, candidate ZIP and screenshots, remaining risks, and what still requires owner approval. State explicitly whether the public ZIP changed. Do not represent a mock as paid verification, claim universal video support, or describe the output as an exported MP4.
