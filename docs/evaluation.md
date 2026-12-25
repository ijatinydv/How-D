# Evaluation protocol

Set up at least three nonempty target boxes and one blank control per category. Label relevant time intervals in advance, separately marking direct work and earlier context. Keep annotations isolated from production code.

A single annotation entry could look like this

~~~json
{"target":"eye","box":[0.1,0.2,0.05,0.06],"directMs":[[12000,13600]],"contextMs":[]}
~~~

Use full-frame normalized boxes and half-open millisecond ranges. Merge overlaps before computing durations. Score direct retrieval before padding. Precision is overlap divided by retrieved duration. Recall is overlap divided by labeled duration. For an empty prediction on a nonempty target report recall zero and precision undefined. Count blank false positives separately. Compare direct-only, model-assisted and human-reviewed outputs. Report sample counts, missed stages and unrelated clips.

Targets are 80% precision and 85% recall on nonempty demo targets, warm query p95 below 100 ms over 30 selections and playback start within 250 ms. Record hardware and browser. For practice tests compare finding all stages with standard scrubbing and with HOW’D. Report actual participant count and never label simulated data as user outcomes.

## Phase 6 results

Run `python scripts/evaluate.py` in the project environment with Node 24 and the original fixture recordings. The script rebuilds raw and reviewed packages in temporary workspace storage, runs the web index and context lookup, and logs partial or unmatched intervals. No model calls are needed.

Nine synthetic targets, three per recording, plus three blank controls. Each cell shows matched / predicted / labeled milliseconds summed across boxes after merging within each box. Context is scored separately for the default selection.

| Variant | Portrait | Design | Equation | Precision | Recall |
|---|---|---|---|---:|---:|
| Raw | 2800/2800/2800 | 1600/2000/1600 | 600/600/600 | 92.6% | 100% |
| Assisted, label-only projection | 2800/2800/2800 | 1600/2000/1600 | 600/600/600 | 92.6% | 100% |
| Reviewed with base layers | 2800/2800/2800 | 1600/1600/1600 | 600/600/600 | 100% | 100% |
| Reviewed default | 1600/1600/2800 | 1600/1600/1600 | 600/600/600 | 100% | 76% |
| Reviewed context | 0/0/0 | 200/200/200 | 1600/1600/1600 | 100% | 100% |

All variants returned zero false positives on three blanks. Raw design retrieval added 50.0–50.2 s for Button and 25.0–25.2 s for Title. Review removed both. Default portrait recall was 57.1%. Iris, Smile and Hair each omitted 2.0–2.2 s and 14.0–14.2 s. **Show base layers** restores both. Default overall recall misses the 85% target.

Label assistance alone leaves timestamps and cells unchanged, so its row reuses raw detections. No independent model accuracy was measured. These fixtures also inform review decisions. Results describe regression coverage on known synthetic examples. Generalization to unseen recordings and human time savings remain untested (zero participants).

## Browser measurements

Windows, Intel Core i5-1155G7, Chrome 159.0.8154.113, local production export. Run `npm.cmd --prefix web run test:e2e` after building. The full 11-test run recorded **3.5 ms p95** across 30 portrait preset clicks after three warmups (nearest rank 29). Timing starts at a programmatic click and ends at the selected button's DOM update, excluding paint. One warm Eye lesson took **22.1 ms** from click to the video playing event. Network hosting, cold start and YouTube latency remain unmeasured.

## Phase 6.5 verification

The offline regression run passed 52 Python tests, 35 Vitest tests and 14 Chrome journeys. Three browser journeys injected a simulated IFrame API and test catalog mapping. They covered local resolution, opt-in, mobile layout, clip exclusion, blocked playback, cancellation, retry and recovery after an embed error. Fake-clock checks exercised end boundaries and drift handling. No authorized matching upload was available. Real playback, YouTube timing drift and browser permissions on a deployed origin remain unverified.

## Phase 6.9

Using the loopback operator upload and a cold cache, a Chromium test opened the local portrait fixture at 58.4 s, requested the full index and replayed the 22 s eye edit through 23.14 s. Run `python scripts/check_service.py` in the project environment after exporting the site and installing Playwright Chromium.

The full [licensed recordings](index-service.md) produced 200,395 and 313,033 bytes of compact JSON respectively from 7,132,173 and 12,063,038 source bytes. With HOWD_TEST_COMMONS=1, run `node tests/extension.mjs` from web after preparing the sources. The extension selected the window at 145 s on the local Commons speedpainting and replayed the chosen earlier clip through 101.66 s. Other time windows also matched the region. Physical camera footage, and production load remain unverified.

## Live extension checks

From web, run `node tests/youtube-live.mjs` with Playwright Chromium installed. The test opens two real watch pages near the end, using a temporary extension copy with YouTube host access and Chrome’s test capture grant. It skips the toolbar permission interaction. The static site's embed is a separate integration.

| Video | Arrival | Selected detail | Observed replay stop |
| --- | --- | --- | --- |
| 93lMLEuxSLk | 145 s | painting window | 101.68 s |
| kgTkfebleCE | 154 s | mouth before credits | 150.71 s |

These checks cover one earlier match per video. Other regions can produce unrelated changes. Layout, ads and buffering affect results. A repeat run reported a partially visible player on both pages before another run succeeded.

Run `node tests/downloads.mjs` from web with FFmpeg and ffprobe on PATH. It checks the hidden controls on an unknown ID, both real Commons downloads and two fixed one-second excerpts per recording. FFmpeg decodes each edited file and ffprobe checks its final timestamp and audio exclusion. The live watch-page test separately checks that choosing one match enables export.

## Phase 6.10 | Empty catalog verification

From web, set HOWD_TEST_SCAN=1 and run `node tests/youtube-live.mjs`. The temporary extension has an empty catalog. No service is queried. The browser test pauses near the end, scans earlier playback, verifies the saved timestamp, selects a point and checks a matching interval and actual replay end. HOWD_ONLY optionally restricts the run to one video ID. The test uses Chromium test grants as above.

| Live watch page | Arrival | Approximate observed time | Change samples | Region | Example match | Replay stopped |
| --- | --- | --- | --- | --- | --- | --- |
| 93lMLEuxSLk | 2:25 | 2:06 | 361 | window | 1:38 to 1:41 | 101.76 s |
| kgTkfebleCE | 2:34 | 2:19 | 366 | mouth | 2:24 to 2:26 | 146.41 s |

Both runs needed playback recovery. Earlier attempts encountered stalls and slow player initialization. These measurements demonstrate two known moments with no preloaded change data. The test selects one expected result among multiple candidates. It does not measure ranking, recall, visual understanding or behavior on arbitrary tutorials. The final popup wording reports the observed time alongside the requested duration.

For a local comparison, set HOWD_TEST_COMMONS=scan and run `node tests/extension.mjs` with the licensed painting available in .cache. The local scan observed 2:24 of 2:25 and replayed the same window stroke through 101.57 s. Run without either flag for the small fixtures, including cancellation, restoration and replay of an unregistered calibration video.

### New art tutorial with the release catalog

From web run `$env:HOWD_NEW="1"; node tests/youtube-live.mjs` in PowerShell. The test verifies that QLBxmFuBR6g is absent from the unchanged release catalog. On the [cat drawing](https://www.youtube.com/watch?v=QLBxmFuBR6g&t=49s), the finish is visible at 49 seconds before an outro. An eye stroke was visible around 31 seconds. The first scan stopped at an ad. After adding a bounded wait, the repeat scan observed 48 of 49 seconds and returned four ranges. The test chose the range containing the reference stroke (21–39 seconds) and replay stopped at 39.81 seconds. This verifies retrieval with manual review. The clip contains other work, and the expected time guides the test's choice. No new UI or math tutorial was tested.

### Phase 6.12 | Hosted vision on unindexed scan evidence

Three paid Novita Qwen4 calls were made with licensed painting crops. The first used a manually prepared comparison. The second used the real extension in isolated Chromium, an empty catalog, the licensed Commons painting served on a local watch fixture and a paired loopback Python service. There was no YouTube transmission to Novita and no reviewed lesson data. The third checked the revised prompt against the six cropped comparisons from that run.

At 145 seconds, the automated selection of the glowing window produced 13 matches, 144 seconds observed and six candidate pairs. The hosted model picked 98–101 seconds first. Its replay stopped at 101.71 seconds. The test then replayed the original match as an independent control. No expected timestamp entered the ranking request. The first explanation inferred stroke order. A revised prompt correctly described the two diagonal bars in the best row, but a secondary claim of a newly visible horizontal bar was unsupported. Treat explanations as tentative and review the paired images. This single example does not measure generalization. Live YouTube transport and the new hosted guide were tested separately.

For an offline browser regression set HOWD_PYTHON to the absolute virtual environment interpreter and HOWD_MOCK_TUTOR=1 before running `node tests/extension.mjs` in web. This uses an isolated service with a mock provider. Separately, HOWD_TEST_COMMONS=scan plus HOWD_VERIFY_TUTOR=1 and explicit inference credentials opt into a single paid call on the licensed sample. Do not set those flags for routine tests.

### New live hand drawing with cloud ranking

On [Maggie Art's chamomile](https://www.youtube.com/watch?v=yGoHPHs-TA0&t=113s), the release catalog had no entry. Chromium opened the watch page at 113 of 115 seconds and selected the flower center. Independent inspection at 25 and 28 seconds showed repeated small loops. The model received a beginner goal and six crop pairs, without timestamps. The test played its top choice without filtering by expected time.

The initial replay covered 22–26 seconds but the explanation claimed zigzags. Allowing a longer after-frame window improved coverage to 24–30 seconds, with replay stopping at 30.33 s. The model still inferred cross-hatching. The final caption-only prompt check on the same sheet chose the correct row again but still described crisscrossing lines. Ranking succeeded and technique accuracy failed. Original replay is primary and AI notes are collapsed. No synchronized captions are implemented.

The live test requires explicit paid opt-in via HOWD_FLOWER_TUTOR=1, HOWD_ALLOW_INFERENCE=1 and HOWD_PYTHON pointing to the environment interpreter when running node tests/youtube-live.mjs from web. One provider attempt per run. A technique mismatch is a regression failure even when the replay succeeds. Review the images manually as well.

### Phase 6.13 | Original-footage practice

Run `node tests/practice.mjs` from web to verify region placement with letterboxing, literal caption text and cleanup on pause and navigation. The mock tutor extension run verifies corrected captions, a repeated guided segment, a manual stop and restoration to the viewer's starting 1.25× rate. No paid calls are required.

With HOWD_PRACTICE=1 and HOWD_ONLY=93lMLEuxSLk, run `node tests/youtube-live.mjs` from web to repeat the indexed window edit twice on the real YouTube watch page. Both passes ran at 0.5× and 2× zoom. Playback paused at 101.66 seconds and restored 1× speed and default scale. This run used temporary Chromium capture permissions. Caption behavior was tested separately on the local browser fixture with a mock provider.

### Phase 6.14 | Tutorial studio

The browser fixture played two nonadjacent checked portrait intervals, verified nonblank player pixels, paused, saved a title, scrubbed into the second chapter, closed the popup and reopened the saved lesson at 0.5× without scanning. It confirmed deletion. Set HOWD_TEST_LIBRARY=1 to isolate this case in web/tests/extension.mjs. The mock tutor path also opens guided playback with a corrected caption.

With HOWD_VIEWER=1 and HOWD_ONLY=93lMLEuxSLk, the live Chrome test reached 145 s, replayed the window edit on YouTube, displayed mirrored frames in HOW’D, saved the lesson and replayed it from the library through 101.66 s. Two earlier attempts failed the original frame selection because the player was off screen. A later attempt passed. Startup now allows five seconds for layout changes. The live check uses temporary browser grants. It does not demonstrate offline playback or permanent access to a closed YouTube tab.

### Phase 6.15 | Production validation

Release 8b118df, Chrome extension 0.6.2. The previous live /lessons/catalog.json returned 404. A fresh Git index export using installed dependencies built the four reviewed bundles. All 18 Playwright website tests passed. The deployed [website](https://how-d.vercel.app/) and ZIP passed scripts/check_release.py against the release files including all 4 manifests, posters, ink thumbnails, MP4 bytes and HTTP 206 ranges. Fresh Chromium loaded the rebuilt ZIP with no permanent YouTube permission. The live demo opened via Show demo and sought from 53.4 to 21.4 s for Eye, 42.4 to 1.4 s for Button and 50.4 to 2.4 s for Solve x.

The mock browser suite passed cancellation, failed-guide fallback, guided replay, edited captions, zoom, slow motion, repeat, save, seek, reopen and deletion. Packaging passed 3 tests and extension units passed 29. The browser capture harness uses temporary test grants. The fresh ZIP check verified startup separately.

The previously tested unindexed [cat tutorial](https://www.youtube.com/watch?v=QLBxmFuBR6g) observed 48 of 49 seconds, yielding 238 change samples and four ranges. The second range (21 to 39 s) included the labeled 31 s eye edit. Playback ended at 39.78 s. The other three ranges remain ungraded. This regression does not measure general precision or real-world accuracy across categories.

Render health passed and an unauthenticated empty POST returned 403. Two authorized synthetic guide requests comparing a highlight and a distractor returned 502 after 2.55 s and 1.18 s. The second confirmed an upstream HTTP 403 after the server accepted the invite. No guide was generated. The original denial subtype was unavailable. Later tests use simulated denials. No paid retries are authorized. Validate the provider configuration before seeking separate permission.

Open checks include a successful hosted guide, a timed cold start, ordinary user capture prompts, and three previously unseen authorized tutorials. Follow the [handoff](production-validation.md).

### OpenAI and public field follow-up

On d15d598 the Render health route reported guideApi 3, OpenAI and gpt-6-luna. The public website, extension package and all four demo bundles passed the release check. A single authorized POST with two synthetic comparisons returned 200 in 3.83 seconds. It selected only row 1, identified a white highlight at the upper left of the circle and gave a beginner comparison prompt. This verifies a controlled comparison. No YouTube pixels went to OpenAI. Health responses after an idle interval took 3.55 and 0.33 seconds, without independent confirmation of a cold start.

The unindexed math test paused at 215 s. An early attempt was interrupted by an ad, another timed out. A later isolated scan observed 215 s in 168.07 s and selected two clips totaling 6.2 s, with the handwritten -9 in the 207 to 210 s replay. Selection size and frame sampling affect results. A wider box also picked up earlier unrelated changes, and the in-extension viewer could not connect during that run.

The [homepage walkthrough](https://how-d.vercel.app/howd-in-action.mp4) uses a separate successful recorded run. The scan took 170.586 s and observed 204 of 215 s. Two matches totaled 6.9 s. The tester isolated the first match and replayed in YouTube at 0.5x. This is edited screen footage of the actual extension using temporary test grants, with compressed scan time and cropped views. The original source is [James Sousa, Mathispower4u](https://www.youtube.com/watch?v=OnPZAq1hAj8). The adaptation is shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

Design initially reported an unexpected seek after 209 of 435 seconds. A retry stopped during source recovery. Art stalled after 194 of 450 seconds observed. These attempts did not reach the labeled edits and count as retrieval failures. Regression tests cover time spent processing a previous frame and a slow watch-page reload. Do not infer broad accuracy or claim that all long scans succeed. See the [field protocol](production-validation.md).

### Extension 0.7.2 long-scan reruns

Both 0.7.1 long cases stopped around 249 s after repeated stalls. The updated scanner permits at most three reload attempts per 60 seconds of progress and twelve per scan. The time guard and cancellation still apply. The updated cases reached the selected frame with partial coverage.

| Unindexed case | Wall seconds | Observed / requested seconds | Raw candidates | Result |
| --- | ---: | ---: | ---: | --- |
| Design | 337.162 | 398 / 435 | 46 | Miss. No range satisfied the preselected 431 s check with one second tolerance. No target replay. |
| Art | 310.043 | 430 / 450 | 30 | Hit. The last range at 437 to 444 s replayed through 444.12 s and included the upper-lash edit. |

The test harness picks a candidate by reference time. It does not prove that the first recommendation was correct. These were unpaid local scans. Long scans, incomplete coverage, overlapping edits at the same coordinates and false positives remain limitations. The math walkthrough demonstrates a successful example only.

## Phase 6.15 follow-up, recent edits

In isolated Chromium at 2x, using the same unindexed sources, pause times and coordinates as the earlier full scans, one suggested clip per run included the reference action. No provider requests. Times are displayed to whole seconds.

| Source | Quick scan elapsed | Observed in last 60 s | Suggested replay | Stopped at |
| --- | ---: | ---: | --- | ---: |
| Design | 37.584 s | 57 s | 7:10 to 7:15 | 435.08 s |
| Art | 50.270 s | 55 s | 7:17 to 7:24 | 444.02 s |
| Math | 55.980 s | 59 s | 3:27 to 3:35 | 215.06 s |

The design control run using the original stable detector on the last minute produced eight clips and missed the late fill. The recorded test recovered from a playback stall. The art and design runs preceded the subsequent extension of nearby lead-in strokes for math. The initial math replay started on an already-written answer. The retest includes the writing, verified from the initial replay frame. The elapsed times include playback delays such as the math ad. These examples all involve late edits. This is neither a whole-video speed benchmark nor an estimate of general accuracy.

The demo page includes a silent, cropped and captioned recording from that design test. It omits waiting and the playback retry. Source [heathenX episode 017 via Peppertop Comics](https://www.youtube.com/watch?v=0hfrKdCZ4eU), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The subsequent full design retest on e93309a took 331.839 s, observed 378 of 435 seconds and suggested 5:13 to 5:19 and 7:10 to 7:15. The latter passed the unchanged design target and replay stopped at 435.09 s. The earlier full run had 46 matches and missed the target. Coverage varies with buffering and system load. The large time saving applies to narrowing the window.

## Phase 6.16 | Optional teaching

This is mock evidence only. No OpenAI call was made.

On the unindexed [inking guide](https://www.youtube.com/watch?v=ZUzMB2T0yC4&t=450s), `HOWD_FIELD=art`, `HOWD_QUICK=1` and `HOWD_COMPARE_LEVELS=mock` paused at 450 seconds, scanned the last minute in 49.238 seconds and observed 55 of 60 seconds (82 change samples). The selection at (0.20, 0.30) produced one match, 7:13–7:23, and one comparison row. The local mock returned the same row for both levels.

| Level | Source interval | Rank | Notice | Why | Practice | Calls |
| --- | --- | --- | --- | --- | --- | ---: |
| Beginner | 7:13–7:19 | 1 | A dark mark appears beside the line. | The edge looks fuller. | Pause and compare the gap. | 1 |
| Advanced | 7:13–7:19 | 1 | The edge gains a closer dark mark. | Spacing changes the visual weight. | Compare the gap at both ends. | 1 |

These sentences come from the fixture, not a model. They prove the panel, level label and session-only wording. They do not show that a model can teach the upper lashes. A live two-call comparison remains pending. Empty grounded output would pass safety and still would not demonstrate teaching.

## Phase 7.2 | Hosted teaching on the same art selection

Developer-operated Chromium run on [Inking a Drawing by FSI](https://www.youtube.com/watch?v=ZUzMB2T0yC4&t=450s), shared under Creative Commons per the uploader. The published 0.8.1 ZIP was extracted to a temporary test copy with test-only YouTube and Render host grants and tab capture allowlisting. This bypasses the manual permission steps. The video was absent from the packaged index. Both levels used the same half-speed original playback, with Explain while I watch enabled. The service reported public OpenAI access and gpt-6-luna. This was a hosted test, without provider mocks.

The first pair exposed a misleading reference to a corner outside the crop. Commit 28b03ae revised enhanced teaching instructions to avoid screen directions, ignore selection handles and focus on distinct teaching points. Render /health confirmed teachingRevision 2 before the retake. Four paid requests total across both pairs. The second scan was fresh, so there is no claim of identical pixels between the first scan and retake.

On the retake, the source was paused at 7:30. Quick scan at double speed took 48.137 seconds, observed 57 of 60 seconds and suggested 7:14 to 7:24. We selected the same upper lash point (0.20, 0.30) and reviewed three pairs. Both POSTs used exactly the same RGB bytes, row count and question, checked before forwarding. The goal was “How can I make the upper lashes look fuller while keeping the lines separate?”

| Level | HTTP | Evidence rows observed in player | Original footage | Paused at |
| --- | --- | --- | --- | --- |
| Beginner | 200 | 2 | 7:18 to 7:23 | 443.996 s |
| Advanced | 200 | 2 then 3 | 7:18 to 7:24 | 444.516 s |

The beginner guide points out separate lines and asks the learner to compare gaps. The advanced guide explains the tradeoff between density and separation, then asks the learner to compare gaps near the base. The second advanced row shows a subtle adjustment with selection handles visible. Treat its description of density as an interpretation. The original footage is the reference. Both runs reached Replay complete and paused. The beginner replay recovered from a stalled seek. The demo excerpts remove waiting, hold the final frames and enlarge AI notes without replacing the source action.

To reproduce only with new paid authorization, run scripts/check_release.py first and extract the matching public ZIP into .cache/published72. From web run node tests/youtube-live.mjs with HOWD_FIELD=art, HOWD_QUICK=1, HOWD_RECORD_HOSTED=1, no HOWD_COMPARE_LEVELS and the flower fixture off. Inspect the unique .cache/guides-* review.png and timestamps before writing SEND TWO to that run's approval.txt. Without approval it times out. No retries are budgeted. Keep raw outputs private.

This tests one late edit, not general accuracy or measured learning outcomes. No independent learner study or manual-scrubbing speedup is claimed.

## Phase 7.25 | Personalized video lessons

The 0.8.2 candidate assembles a playable lesson from the original clips and the already returned teaching guide. No second model call, download, new permission or backend change is required. Beginner playback uses 0.5×, up to 2× zoom, two passes and a practice hold after each nonfinal step. Advanced playback uses 1× even if the scan ran at 2×, up to 1.5× zoom, one pass, and a hold only after a nonfinal top pick. Captions use the edited or generated change text, stay off the source overlay on this path, and can be cleared. Personalized timers show playback duration after speed and repeats. Saves keep timings, presets, pause indexes and enabled captions only. Turning personalized captions off before Save keeps them off on reopen.

Free coverage includes planner and library unit tests, hosted mock playback for one and two steps, and a packaged-ZIP Chromium run with a mock two-row guide on the calibration recording. That mock labels teaching text as fixture copy. The calibration clips used there do not overlap; overlapping chapter identity is covered by library tests. Screenshots are local under `.cache/phase-725`.

A same-art mock field check on the FSI inking video can exercise the new action when YouTube is reachable. It is not paid verification. Live personalized playback on that art selection, including whether a fresh model returns one or more rows, still needs owner approval before any hosted retake. The previous 7.2 recording proves teaching notes, not these automatic presets. The public ZIP is unchanged until that approval.
