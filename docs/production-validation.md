# Phase 6.15 · Production validation

Start here on a fresh checkout. Read [architecture](ARCHITECURE.md), [deployment](RENDER.md) and [evaluation](evaluation.md). Use the repository root. Keep the working tree and credentials private. A new agent can follow these steps without the ignored phases folder. Record the commit, browser, source type, observed result and failures. Commit fixes with regression tests. Obtain approval before a new push or paid inference.

## 1. Verify the release inputs

Install the dependencies described in README.md. Use the reviewed Git assets. Avoid regenerating them during verification.

```powershell
git status -sb
$env:HOWD_TUTOR_URL = "https://howd.onrender.com"
python scripts/test_package_extension.py
node --test extension-tests/*.test.mjs
.\.venv\Scripts\python.exe -m pytest engine/tests/test_hosted.py engine/tests/test_tutor.py engine/tests/test_explain.py -q
npm.cmd --prefix web run build
npm.cmd --prefix web run test:e2e
```

Stop on a failing command. Confirm all four catalog entries and every referenced asset exist on a clean checkout. Check the three learner tasks using Eye, Button and Solve x. Calibration is a regression fixture.

## 2. Exercise Chrome locally

```powershell
$env:HOWD_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
$env:HOWD_MOCK_TUTOR = "1"
$env:HOWD_VERIFY_TUTOR = "0"
$env:HOWD_TEST_COMMONS = ""
$env:HOWD_FLOWER_TUTOR = "0"
Push-Location web
try { node tests/extension.mjs } finally { Pop-Location }
Push-Location web
try { node tests/hosted-extension.mjs } finally { Pop-Location }
```

Run Chromium suites sequentially. Verify cancelled scans restore position, failed AI keeps replay enabled, valid guides map to actual clips, and speed, zoom, repeat, captions, saved playback and deletion work. The automation uses temporary capture privileges. Separately load the public ZIP in a fresh Chrome profile with normal permissions. Try the welcome link, deny guide access and verify replay remains available. Do not grant permanent access to all sites.

## 3. Check production after deployment

Run `python scripts/check_release.py` after Vercel and Render finish. It reads the public pages, ZIP, guide health, all four lesson manifests, referenced media and MP4 byte ranges. It compares ZIP members with source while ignoring text line endings and archive timestamps. It spends no inference credits. Resolve mismatches before claiming a deployed fix. A healthy API alone cannot verify inference.

For a permitted hosted test, use an authorized sample and the public ZIP. Expect no guide-code field, one request per explicit send, correct row selection, a visually supported caption and relevant practice advice. Record time and status without logging cropped data. No automatic retry. A 429 means a temporary process limit, 502 means inspect the sanitized error category, and 503 means paused or busy. Check Render settings and provider access before any separately approved retry. Allow an idle service to wake and time the first request separately from warm requests. The read-only checker asserts `guidesEnabled` true and `accessMode` public, and never POSTs to `/v2/tutor`.

## 4. Reproduce the field checks

The first run on each of these sources uses a previously unindexed video. Subsequent runs are regressions. The test starts near the finished detail, checks that no bundled entry exists, requests 2x muted playback, and records elapsed time and candidate ranges. The browser harness grants temporary YouTube capture permission. It never sends crops for these cases. Choose a single case in a fresh PowerShell window with Playwright Chromium installed.

~~~powershell
$env:HOWD_FIELD = "math"  # art, design or math
$env:HOWD_FLOWER_TUTOR = "0"
$env:HOWD_ONLY = ""
Push-Location web
try { node tests/youtube-live.mjs } finally { Pop-Location }
~~~

| Case and source | Selected frame | Reference observation |
| --- | --- | --- |
| art, [FSI Inkscape drawing](https://www.youtube.com/watch?v=ZUzMB2T0yC4), shared under Creative Commons | 450 s | More upper lashes between 437 and 444 s |
| design, [heathenX via Peppertop](https://www.youtube.com/watch?v=0hfrKdCZ4eU), CC BY 4.0 | 435 s | The upper insert changes from white to a gradient between 426 and 435 s |
| math, [James Sousa](https://www.youtube.com/watch?v=OnPZAq1hAj8), [CC BY-SA 3.0](https://mathispower4u.com/) | 215 s | The lower-right equation gains the answer -9 between 206 and 215 s |

The runner checks temporal overlap and plays one matching clip in isolation. It does not rank relevance. Inspect the saved frame, all candidate ranges and the replay in context before reporting semantic accuracy. Preserve failed attempts, including ad interruptions. Keep screenshots under .cache.

## 5. Measure additional unseen videos

Use one previously untested, sharing-authorized tutorial per category. Confirm its ID is absent from the shipped index. Pre-label the target box and relevant edit windows before running HOW’D. Start near the end. Run the scan with the player visible. Compare actual playback with the labels, including unrelated clips and missed edits. Use the same target for the optional guide. Report each case separately.

| Category | Suggested target | Evidence to record |
| --- | --- | --- |
| Art | Iris highlight | Actual stroke and any hand occlusion |
| UI design | Button radius | Setting change and visible result |
| Math | Solving for x | Transformation and preceding equation |

Record source duration, scan wall time, seconds observed, selected intervals, relevant clips / returned clips, labeled edits hit / total edits and any unsupported AI claims. A hit requires a visible edit during replay. Count an empty result as a miss for a labeled edit. Do not equate coverage with accuracy. Keep previously tested YouTube regressions, synthetic fixtures and new videos in separate groups. If no eligible source is available, mark that row pending. Phase 7 learner feedback and submission work remain separate.

## Quick scan regression

From web, set HOWD_QUICK=1 with each HOWD_FIELD case above. Leave paid guide flags off. Run node tests/youtube-live.mjs. Check the initial suggestions before isolating any row. Require the labeled second inside a displayed interval, confirm the checkbox is selected and inspect the replay screenshot for the start of the action. Unset HOWD_QUICK to test the whole prefix. Record coverage, wall time, retry behavior and visible action separately. Run scripts/check_release.py after publishing to verify both walkthroughs and seeking.
