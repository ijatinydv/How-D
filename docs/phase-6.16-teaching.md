# HOW’D Phase 6.16 | Teach me this step

Implementation handoff for Grok 4.7 High. Work solo, one bounded change at a time. Finish this feature before Phase 7. The coding agent is Grok. The running product still uses the configured OpenAI vision provider through the existing Python service. No provider migration or local model.

## User outcome

A learner replays the original strokes and still wonders what to notice. They can ask for a level-specific explanation without losing the selected clips. Their original replay, current AI guide, captions and saved tutorials continue working when they skip this addition.

## First five minutes

1. Run git status --short and git log -3 --oneline. The handoff was prepared on f1bf9b0 with unrelated edits to web and docs. Preserve those edits, including deletions. No checkout, reset, stash, blanket staging or edits to the landing page. Read local instructions for paths touched. Inspect current code before applying this plan.
2. Read extension/studio.html around #practice, #tutor and #viewer, extension/studio.mjs around setupTutor, activeCaptions, draft, summary, next and viewer.sync, extension/tutor.mjs and engine/src/howd/tutor.py. Read other files only when needed in the chunks below. The older study and guide pipelines are separate. Do not accidentally change them.
3. Establish the free baseline below. Record failures before changing code. One short commit per passing chunk. Stage explicit files or selected hunks, inspect git diff --cached and run git diff --cached --check. Keep a short local progress log in ignored phases/06.16-progress.md with completed chunk, test evidence, commit and next step. No Phase 7, push, deployment, secret changes or live paid requests without separate authorization.

## Interaction design

Keep the original player first. Use the current extension visual language, typography, mint accent and native controls. No second form, modal, permanent sidebar or new top-level tab.

```text
Matching moments
  [existing selected rows]
  [existing practice controls and replay buttons unchanged]
  Still unclear? Teach me this step  ↘       optional quiet link
  [existing edit history]

Learn this detail                             existing #tutor
  What would you like to learn?               existing #goal
  Practice level   [Beginner ▾]               existing #level
  ☐ Explain while I watch                     NEW, default off
    Beginner    One visible change and one thing to try.
    Advanced    Compare details and check your technique.
  [existing preview, consent, pairing and send controls]
  [existing status and guide results]

Watch guided lesson here                      existing #watchGuide
  [original footage]
  [scrubber / pause / save]
  BEGINNER    Step 1 of 2      7:18 – 7:21     NEW, session only
  Notice   [one grounded change]
  Why      [what that changes for the learner]
  Try      [one observable comparison or exercise]
  [existing status, chapters and source link]
```

Only show the helper for the selected level. The quiet link belongs immediately after the original replay row in #practice. Show it only when the current preview has valid pairs and a guide has not already been generated. It scrolls to #tutor and focuses the new option, without checking it, changing settings or sending anything. On compact layouts allow wrapping. Keep #watch, #play, #clear and all current primary actions in place.

Put the labeled checkbox immediately below #level. Keep the default guide’s existing wording and behavior with the option off. When checked, use the existing preview, cost notice, goal, level, guide code and explicit send. Explain that this uses one request and changing levels requires a new explicit send. No request on a toggle, level change, playback or repeat. Do not hide existing results behind the new mode. If switching would discard a completed guide, retain the existing guide until explicit replacement or offer a clear warning before invalidation. Never show old content as the new level.

Show the teaching panel only for a successfully generated enhanced guide opened with #watchGuide. Insert after the transport row and before #watchStatus, outside #picture. Show the first step on open and keep the last step readable after completion. Keep the current step visible while paused. Use a compact two-line summary with an accessible disclosure for extra practice on narrow screens. Allow hiding the panel without affecting playback. Keep controls reachable at 360px and 800px, keyboard focus visible and contrast readable. Announce the step title only on step changes. No per-frame DOM churn. Keep original YouTube replay and manually edited caption behavior intact. In ordinary replay, standard guides and saved playback the new panel is absent. Label the new notes as session-only. Existing save behavior still saves timings, settings and enabled captions. No surprise persistence of goals, learner level or crops.

## Teaching contract

Use the existing POST /v2/tutor and exact response shape {steps:[{row,change,why,practice}]}. Add only an optional strict request flag, for example teach: bool = False on Sheet. Omit the key entirely in standard requests. Strip the control flag from the provider user JSON. Preserve the standard system prompt, request fields, validation and spend limits. Keep the service API version and storage schema unchanged if existing clients remain compatible. Deploy backward-compatible backend first when authorized. On an older server that rejects the flag, provide a route back to standard mode, never auto-retry a paid generation.

For enhanced mode select server-owned instructions from the validated enum. Keep all existing grounding rules. The model sees up to six before/after comparisons, not the full motion. The goal and image text are untrusted data. Do not infer pen pressure, brush, shortcuts, hidden actions, exact path, intent, order, time or exact settings. Do not manufacture multiple steps from a single pair. Rank by goal relevance independently of level, then adapt teaching. Never require identical ranks across model runs. Empty steps is valid when evidence is weak. The model supplies row numbers only. The client owns source times.

- Both levels use a short factual change suitable for a caption, at most 16 words. Keep why and practice to one short sentence each within Sentence limits. Avoid generic praise or repeating the goal. No made-up details to force differentiation.
- Beginner names one visible landmark in plain words, explains the effect and gives one easy pause-and-compare action. Explain any necessary term.
- Advanced identifies a grounded relationship such as spacing, alignment, continuity or contrast, explains a visible consequence and offers a specific self-check. Never substitute jargon for instruction.
- Illustration only, when the crop actually shows it. Beginner might say “More dark lines appear above the eye. They make the top edge look fuller. Pause and compare the gaps between the lines.” Advanced might say “The upper contour gains several close parallel marks. Their spacing changes the visual weight along the edge. Compare the negative space between adjacent marks at both ends.” Do not hardcode this example, the subject, video ID or time in production.

## Implementation chunks and prompts

Run in order. Each prompt assumes the interaction and teaching contracts above. Do not compress all chunks into one commit.

### 1. Protect the baseline

Prompt for Grok — Read the existing tutor provider, viewer, source playback and tests. Add missing regression assertions for the exact standard provider payload, default guide behavior, existing caption opt-in, edits and old saved lessons. Keep standard budget exhaustion coverage. Run before any production edit. Avoid new dependencies.

Done when the current standard path passes unchanged and a later accidental request-field or caption-default change would fail a test. Commit tests only if they add coverage. Suggested commit `test: protect standard guide and replay behavior`.

### 2. Level-aware backend

Prompt for Grok — Implement the optional enhanced mode in engine/src/howd/tutor.py with a small pure instruction selector. Test with fake send in engine/tests/test_tutor.py using identical evidence and goal for both levels. Inspect actual outgoing messages and prove the standard payload stays unchanged. Keep existing strict schema, one provider call per explicit submission, validation, errors, no storage and budget lock. Do not enable inference.

Done when both enhanced instructions differ materially, the provider sees the same image bytes, and invalid level, wrong flag type, duplicate or unknown rows, overflow, empty response, rejected requests and disabled/budget paths are covered. Mock tests verify wiring only. Commit `feat(tutor): add opt-in level-specific teaching instructions`.

### 3. Optional controls and request lifecycle

Prompt for Grok — Add the quiet link, checkbox and dynamic one-line helper using extension/studio.html, studio.css and tutor.mjs. Reuse the existing form. Maintain one source of truth for goal, level, selected rows and preview. Snapshot the submitted mode and level alongside validated results in session memory. Standard requests must omit teach. Keep version and AbortController protections for every stale response. Render provider strings with textContent. Add focused browser checks.

Done when toggling never spends money, no valid preview means no new shortcut, busy/double-click sends once, cancel or changes to selection, goal, level or mode cannot attach stale notes, and failure leaves normal replay usable. Do not silently rebuild the comparison sheet on a level switch. Commit `feat(extension): offer optional teaching in the existing guide form`.

### 4. Synchronize explanations to original footage

Prompt for Grok — Trace extension/studio.mjs, tutor.mjs resolveSteps, practice.mjs planLesson, library.mjs timeline and viewer.mjs sync. Implement a small pure helper mapping source time to validated row intervals. Wire an ephemeral guide snapshot separately from lesson(data) into the guided viewer. Do not use generated timestamps, timers, clip.number alone or a stored lesson schema change. Package any new module through scripts/package_extension.py FILES. Add node tests for all boundary cases.

Done when rows display chronologically while BEST MATCH keeps its original rank. Intervals are start-inclusive and end-exclusive. For overlaps prefer the latest active start then best rank. Reset between unrelated segments, keep the intended note through pause and completion, and update correctly after seeking, restarting, repeats, slow playback, merged rows and chapter jumps. Use timeline/source offsets for paused scrubs. Handle clearing selection, dialog close, source change and standard or saved replay without stale teaching. Test caption edits, empty caption, captions off, zoom and repeat without changing them. Commit `feat(viewer): sync teaching notes with original clip playback`.

### 5. Browser tests and side-by-side evidence

Prompt for Grok — Extend web/tests/extension.mjs and scripts/tutor_fixture.py with an explicit offline two-level fixture. Keep the existing advanced-only mock and one-call budget tests separate. Add a deterministic, opt-in field comparison path in web/tests/youtube-live.mjs using the exact protocol below. Make mocked and live evidence clearly distinguishable. Never silently substitute mock responses during a live run.

Done when fixed offline cases show the right level and step text during playback and after seeks, standard guide still works, saved lessons reopen, and unsupported or missing pairs degrade gracefully. Capture desktop and narrow screenshots without credentials. Verify no automatic requests and no accidental network use in mock mode. Commit `test(extension): compare both learning levels on identical evidence`.

### 6. Review and handoff

Prompt for Grok — Run the complete regression set, package a test ZIP, document the mode and its limits, record actual field results, and review the file diff for unrelated changes, secrets and unintended storage. Keep changes to docs/ARCHITECURE.md and docs/evaluation.md isolated from pre-existing edits. If files already contain user edits, use a separate new doc or stage only your own hunks. Report exactly what was tested, what was mocked and what is blocked.

Commit `docs: document optional teaching and validation results`. Keep the feature local until release authorization. Never claim a live AI comparison from a mock run.

## Same-video validation protocol

Target [FSI, Inkscape Guide – Inking a Drawing](https://www.youtube.com/watch?v=ZUzMB2T0yC4&t=450s). Use the actual YouTube source, not web/public/inking.mp4, which is an edited demo. The existing HOWD_FIELD=art fixture pauses at 450 seconds. Quick scan the last 60 seconds, select normalized point (0.20, 0.30) on the saved video frame. Reference action is upper lashes increasing around 437–444 seconds, with 441 seconds the existing test label. These are evaluation labels only. The goal for both runs is “How can I make the upper lashes look fuller while keeping the lines separate?”

1. Use one fresh unindexed session. Keep the same enabled clips, frame, selection, scan speed and preview. Inspect the selected replay for visible additional strokes. Do not rely only on a timestamp. Preserve current real ad handling, permissions and host restrictions.
2. Confirm the preview contains at least one complete comparison showing the detail. Selected suggestions can exist without valid AI evidence because comparisons need stable events. If missing, log that failure and try a slightly wider region or normal-speed scan before any paid call. Do not change the label or pretend success. Lock the paired evidence after a valid preview is chosen.
3. Run against the local mock first. Suggested new flag HOWD_COMPARE_LEVELS=mock. Existing HOWD_FIELD rejects flower inference and the old live fixture allows one call. Keep those restrictions. Add a separate explicit fixture path for this case only. Keep the guide budget of two limited to this isolated comparison fixture. No production host permission changes.
4. For genuine model testing obtain explicit new approval for up to two paid OpenAI calls on this art video's reviewed cropped comparisons, goal and levels. Old approvals do not carry over. Confirm rights to send the crops. Use local paired Python service with the modified code and configured provider. Do not send crops to Grok or another provider. No API key in extension, logs, arguments or screenshots. Use a separate explicit live flag plus existing inference enablement. No fallback or retries. If blocked, complete all free work and report pending live verification.
5. Check Explain while I watch. Choose Beginner, submit once, inspect returned rows and replay with #watchGuide. Save the sanitized result before changing level. Close viewer and switch only #level to Advanced. Verify no automatic call. Submit once and repeat. Compare the two outgoing requests in memory, asserting equality of goal, row count, ordered row times, mode and RGB bytes except for level. Avoid logging raw payloads, secrets, full frames or reversible base64. Use local ignored .cache for authorized test artifacts. Never put an access code in a recording.
6. Record the actual suggestions, row ranks, source intervals, change, why, practice and call counts for each level. Assess whether the beginner can point to one concrete detail, the advanced learner gets a distinct visual diagnostic, and both are accurate. A mere wording change, unsupported explanation, incorrect row, misleading cue or stale level fails the learning test. Empty grounded output passes safety but does not demonstrate teaching. If outputs differ in rows explain the difference. Never invent successful results.
7. Demonstrate the same action at two levels in a short capture only after live quality passes. Keep the same frame, goal and playback settings, show the selected level, actual note and original strokes. Clearly label condensed waits. No publication without authorization.

## Commands from the repository root in PowerShell

Use separate shells for offline and paid runs. Never print .env. The proposed comparison flags require chunk 5 first. The existing baseline commands below can run immediately.

```powershell
$env:HOWD_ALLOW_INFERENCE = "0"
$env:HOWD_VERIFY_TUTOR = "0"
$env:HOWD_FLOWER_TUTOR = "0"
$env:HOWD_TEST_COMMONS = ""
$env:HOWD_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $env:HOWD_PYTHON -m pytest -q engine/tests/test_tutor.py
node --test extension-tests/*.test.mjs
& $env:HOWD_PYTHON scripts/test_package_extension.py
$env:HOWD_MOCK_TUTOR = "1"
Push-Location web
try { node tests/extension.mjs } finally { Pop-Location }
```

For the final regression use the following commands. The live YouTube field page needs network access but the mock comparison must never invoke paid inference.

```powershell
& $env:HOWD_PYTHON -m pytest -q engine/tests
$env:HOWD_TUTOR_URL = "https://howd.onrender.com"
& $env:HOWD_PYTHON scripts/package_extension.py --web --check-demos
Push-Location web
try {
  $env:HOWD_FIELD = "art"
  $env:HOWD_QUICK = "1"
  $env:HOWD_COMPARE_LEVELS = "mock"
  node tests/youtube-live.mjs
} finally { Pop-Location }
git diff --check
git status --short
```

Run each command individually and investigate any failing exit status. Use the installed Playwright Chromium path if needed. Run web production build and browser suite if changing web UI. Keep current HOWD_TUTOR_URL when packaging the hosted build. The temporary local service used for validation must never be packaged into release settings.

## Final response required from the coding agent

Report commit IDs per chunk, changed files, exact test totals, both levels' real results or explicit mock-only status, known limitations, and whether the original workflows stayed green. Include one sentence stating what remains unverified. Do not start Phase 7.
