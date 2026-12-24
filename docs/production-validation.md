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
```

Run Chromium suites sequentially. Verify cancelled scans restore position, failed AI keeps replay enabled, valid guides map to actual clips, and speed, zoom, repeat, captions, saved playback and deletion work. The automation uses temporary capture privileges. Separately load the public ZIP in a fresh Chrome profile with normal permissions. Try the welcome link, deny guide access and verify replay remains available. Do not grant permanent access to all sites.

## 3. Check production after deployment

Run `python scripts/check_release.py` after Vercel and Render finish. It reads the public pages, ZIP, guide health, all four lesson manifests, referenced media and MP4 byte ranges. It compares ZIP members with source while ignoring text line endings and archive timestamps. It spends no inference credits. Resolve mismatches before claiming a deployed fix. A healthy API alone cannot verify inference.

For a permitted hosted test, use a private guide code and an authorized sample. Expect correct row selection, a visually supported caption and relevant practice advice. Record time and status without logging credentials or cropped data. No automatic retry. A 403 means wrong invite, 429 means process budget exhausted, 502 means inspect the sanitized error category, and 503 means disabled. Check Render settings and provider access before any separately approved retry. Allow an idle service to wake and time the first request separately from warm requests.

## 4. Measure previously unseen videos

Use one previously untested, sharing-authorized tutorial per category. Confirm its ID is absent from the shipped index. Pre-label the target box and relevant edit windows before running HOW’D. Start near the end. Run the scan with the player visible. Compare actual playback with the labels, including unrelated clips and missed edits. Use the same target for the optional guide. Report each case separately.

| Category | Suggested target | Evidence to record |
| --- | --- | --- |
| Art | Iris highlight | Actual stroke and any hand occlusion |
| UI design | Button radius | Setting change and visible result |
| Math | Solving for x | Transformation and preceding equation |

Record source duration, scan wall time, seconds observed, selected intervals, relevant clips / returned clips, labeled edits hit / total edits and any unsupported AI claims. A hit requires a visible edit during replay. Count an empty result as a miss for a labeled edit. Do not equate coverage with accuracy. Keep previously tested YouTube regressions, synthetic fixtures and new videos in separate groups. If no eligible source is available, mark that row pending. Phase 7 learner feedback and submission work remain separate.
