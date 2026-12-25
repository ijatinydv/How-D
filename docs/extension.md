# HOW’D for Chrome · 0.8.2

[Download the published extension](https://how-d.vercel.app/howd-chrome.zip) or [follow the YouTube walkthrough](../README.md#try-the-chrome-extension).

This standalone Manifest V3 extension can start a new session on a standard desktop YouTube watch page without a catalog entry. It analyzes the portion played while tracing. If you skipped ahead, use the on-demand scan to play and analyze the earlier section. See the [server and demo instructions](index-service.md). It does not need a server, OpenAI key or installed Python environment.

## Jump to the end

Each packaged ZIP includes a compact snapshot of recordings with [verified YouTube mappings](recording-guide.md#link-an-indexed-youtube-video). The repository includes two CC BY examples from David Revoy. See Credits in the extension. The current synthetic demos have no linked uploads. Packaging copies mapped video IDs, durations, region geometry, cells and event times only. Rebuild and reinstall the ZIP after adding mappings.

On a match, pause at the finished detail, open HOW’D and choose **Use current frame**. The extension checks duration and captures the selection surface, then immediately releases capture. Select the eye to search all the recorded edits, including those before you arrived. If you registered a recording with the optional service, choose **Check local index**. The extension never continuously observes browsing.

## Skipped ahead on an unindexed video?

1. Pause on a finished detail before any credits. Keep the entire player visible. Click HOW’D and choose **Scan from start**. This saves your preview and plays the earlier section in the original tab. The scan takes about the playback time plus buffering. Faster playback may miss short edits.
2. Keep both windows open. Avoid seeking, switching videos or covering the player with menus. The scan stops at the saved time or 7,200 samples. **Use scanned portion** keeps the changes found so far. **Cancel scan** discards them. A stalled seek may reopen the same watch page near the beginning. During playback the extension can reopen at a checkpoint up to three times. The observed duration is approximate and excludes long gaps. Keep the session open until the saved frame returns.
3. Once the player returns, select a region on the saved image. Review the matching moments, remove unrelated clips and choose **Replay on YouTube**. If the scan was interrupted, only observed sections are available. Retry after ads finish or trace a shorter section manually.


## Install and try

1. Use Chrome 116 or later on desktop. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select the repository’s `extension` directory. If using the ZIP, extract it first and select the directory containing manifest.json. Pin HOW’D.
2. Open a watch page you have permission to analyze. For example, the supplied [Sayataru Creation pencil sketch](https://www.youtube.com/watch?v=nOJwZflOkEI) has a supported URL. Its actual playback and permissions have not been verified.
3. Pause before the section of interest, wait for ads to finish, keep the full video in view and click the toolbar icon. In the separate HOW’D window choose **Start watching for edits**. Play the original at normal speed. Keep both windows open. Avoid scrolling, changing theater mode or resizing. A first pass of 30–90 seconds works well for checking alignment.
4. When a stroke is visible and the hand has moved away, leave the video playing for about a second. Choose **Finish tracing** before an outro or camera move. This releases capture and pauses the source.
5. Drag a box over the detail on the last observed frame. Click for a small box. Arrow keys move it and Shift with arrows resizes it. Choose **Add region** before selecting a related setting, previous equation or second detail. Up to five regions contribute to a merged timeline.
6. Deselect unrelated clips and choose **Replay on YouTube**. The original player seeks through matches. The history slider pauses the original at an edit boundary. Close the window or use **End session** to discard the index. Start again to watch a different section.

## Watch here and save

1. Open HOW’D on a desktop YouTube watch page. Scan or select a frame, choose one or more details and check the matching moments you want. Choose practice settings first.
2. Choose **Watch here** for checked clips, or **Watch guided lesson here** after generating a guide. After a successful **Explain while I watch** guide, **Watch my personalized lesson** assembles the same original clips at the submitted level: Beginner uses 0.5×, up to 2× zoom, two passes and a practice hold after each nonfinal step; Advanced uses 1×, up to 1.5× zoom, one pass and a hold only after a nonfinal top pick. Zoom drops when the selected region would not stay fully visible. The combined time bar skips excluded source time and includes repeats. Each chapter shows its position in the lesson and the original interval. Pause, resume, scrub or click a chapter. Personalized elapsed time, seeking, progress, chapter offsets and saved duration use playback seconds, so 0.5× doubles the shown length. Chapter labels keep the original source timestamps. Personalized captions start on when text remains, appear in one strip under the picture, and can be turned off without another request. Saving with captions off keeps them off when the tutorial is reopened.
3. Edit the title and choose **Save tutorial** inside the player. Later, open **My tutorials** on that watch page and choose **Watch here**. For a different source, use **Open YouTube**, activate HOW’D on the newly opened tab and return to **My tutorials**. Watching a saved tutorial needs no rescan or new model call. Delete twice to confirm removal.
4. **Replay on YouTube** still plays your selection directly in the original tab. The licensed download controls are independent.

The viewer mirrors the visible player while the source tab provides audio. Keep the source open, online, visible and stationary. Avoid scrolling, covering the player with private overlays or changing its layout during playback. Buffering can pause the lesson between clips. If the player is partly off screen, restore the regular desktop layout, scroll the player into view and retry. Protected or unavailable video can prevent viewing.

Saves use extension-local storage in this Chrome profile. Each save contains title, source ID, duration, selected intervals, latest region, speed, zoom, repeats and any enabled caption text. It contains no recording, image samples or prompt. Clearing extension data or uninstalling can remove saves. A duration check blocks visibly different cuts but cannot identify a replacement with the same duration.

## Practice with the original footage

Select a detail and check the moments you want. **Replay on YouTube** plays those intervals in time order in the original tab. **Only** keeps a single match. Overlapping intervals play once per pass. The player seeks between clips, so buffering can create pauses. The creator's video and audio stay in the source tab. Practice settings do not alter exports.

| Control | Behavior |
| --- | --- |
| Speed | As set preserves the current rate. Choose 1×, 0.75×, 0.5× or 0.25× for temporary playback. |
| Zoom | Use 1×, 1.5×, 2× or 3× around the latest box. Keep the whole video visible and use the regular desktop player. Resizing can interrupt the effect. |
| Each clip | Play once, twice or three times before moving to the next interval. |
| Stop replay | Pause the video, clear the remaining queue and restore the original styling and playback rate. Change settings before starting again. |

**Play guided lesson** becomes available after a successful cloud guide. It plays recommended originals in chronological order. **Replay original** in the guide plays the top recommendation alone. Check **Show AI captions** to overlay the corresponding change descriptions only while their source intervals play. The extension does not replace the creator's subtitles. Captions are suggestions and may misidentify a technique. Open optional AI notes to edit or clear each caption before starting. With Explain while I watch off, changing your goal, experience level or selection clears the old guide. Captions default to off for each new guide. These controls reuse the existing response and make no extra model requests.

**Still unclear? Teach me this step** appears only after a valid comparison preview and before a guide exists. It scrolls to the existing form and focuses **Explain while I watch** without checking it or sending a request. The checkbox is off by default. When checked, the next explicit send includes `teach: true` and the selected level. Toggling, changing level, playback and repeat do not spend a call. Standard sends omit the flag. A completed teaching guide stays visible until the next explicit send, labeled as the previous guide. Watch guided lesson then shows session-only notes beside the original footage. The personalized action uses that same response and does not send again. Saved tutorials still store timings, settings and enabled captions only. A personalized save also keeps chapter order, pause indexes and which captions were enabled. It does not store Why/Try notes, the goal, level label, crops or provider data. Reopened practice holds use “Ready for the next step?” because coaching text stays session-only.

## Cloud tutor for unindexed videos

For the hosted ZIP, review the crop preview and choose Send to OpenAI. No invitation, login or Python setup is needed. Shared Wi-Fi can share a temporary process limit. See [Render deployment](RENDER.md) for the host. The steps below describe the optional local service.

Use **Scan from start** on an authorized video and select one detail on the saved frame. Scanning locally samples the player. No ML model runs in Chrome. The guide only appears after a scan with usable comparisons. Normal manual tracing and **Use current frame** on existing indexes do not collect the required image pairs.

1. Install the engine with its ai extra, keep OPENAI_API_KEY in the project's ignored .env and enable HOWD_ALLOW_INFERENCE=1 in the backend process only. Existing index service users should restart that process with the guide flags.
2. Open **Pair this extension with the tutor** and run the displayed command from the project root with the virtual environment active. It pairs your installed ID with port 4175. The sample command permits three provider attempts per service lifetime. Restarting resets the budget. The server defaults to gpt-6-luna. OPENAI_MODEL can override it for a compatible provider model. An existing operator token is optional for tutor-only startup.
3. Enter a goal, choose beginner or advanced and inspect **Preview what you’ll send**. Low-resolution samples of the player stay in memory during the session. A crop includes nearby context, which may include private overlays. Exclude unwanted clips or change the region before sending. Only the latest selection is used for tutoring.
4. **Send to OpenAI** transmits the preview pixels, goal, level and row count to the paired loopback server. It converts the sheet to JPEG and sends one paid cloud request. Cancel stops waiting and cannot retract an accepted request. The backend does not save images or provider responses. Origin pairing limits browser access and is not authentication against other local processes. Keep this service loopback-only.
5. Choose **Replay original** to watch the top clip. Other clips follow in playback order. Open optional AI notes only if useful. Treat generated statements as suggestions. Scene motion, low resolution, text legibility, occlusion and missing samples can cause errors. At most six comparisons are shown. A relevant change may fall outside the shortlist. Raw matches remain available even if the guide fails.

## Boundaries and privacy

Use only where permitted by the creator and platform. A public URL alone does not establish permission. Review [YouTube terms](https://www.youtube.com/static?template=terms) before distribution. Use an authorized local original with the web preview if capture is restricted.

The toolbar uses activeTab, scripting and [tabCapture](https://developer.chrome.com/docs/extensions/reference/api/tabCapture). Chrome makes the visible tab image available to the extension. It reads player geometry and time, crops the displayed video, and controls playback in the selected tab. Avoid showing private overlays. Tracing captures no audio and downloads no source video. Cloud tutoring is optional. No analytics are sent. The optional service lookup sends an ID to 127.0.0.1:4175 after permission. That service stores registrations on disk. A transient preview, comparison buffers and cell changes stay in memory during the session. The original page continues to communicate with YouTube.

The live detector samples roughly four times per second, uses an 80 × 45 grid and stops after 7,200 processed samples. Changes must persist over several samples. Scrubbing gaps, cuts, ads, low frame rates, camera motion, captions, pointer movement and hands can cause misses or unrelated matches. A suppressed or protected capture may be blank. Select only stable, visible regions. Replays are approximate and can include padding. A skipped section receives no new samples. Close the session before navigating.

This prototype groups visual edits. It does not infer semantic prerequisites, identify tools, generate reviewed labels or recreate the web app’s composite crop history. For design and math, the learner adds relevant context explicitly. The extension and web catalog are separate.

## Verification

From the root run `node --test extension-tests/*.test.mjs` and, with the licensed originals described in [field check](field-check.md), `node extension-tests/field.mjs`. The streamed frame test found the window change at 99.25 s and grouped arm movement into one 75.5–86.1 s padded replay. Both blank controls stayed empty.

After the standard web export, run `node tests/extension.mjs` from web with Playwright Chromium installed. The automated run uses a temporary copy with localhost-only test access and Chrome’s test-only capture flag. The shipped manifest has no host permissions. The test uses actual tab video, cropping and playback against local fixtures for calibration, portrait, button and equation. It does not exercise YouTube’s network, actual toolbar permission grant, advertising, or site-specific buffering. Manually confirm those on authorized footage before publishing.

Build a local installable ZIP with `python scripts/package_extension.py`. No store release is performed.

## Saving a lesson

Reload the unpacked extension in chrome://extensions after replacing the files. Reopen HOW’D from the watch page.

Only the two credited Krita examples have download rights and sources configured here. **Download full tutorial** requests the complete original with sound from Wikimedia Commons. For a shorter lesson, select a detail, uncheck unwanted ranges and choose **Download selected clips**. Keep the panel visible until Chrome starts saving the silent, credited WebM. Cancel export stops preparation.

**Check local index** only queries an existing registration. If the service is offline or has no entry, start tracing before playing the relevant section. A stalled replay may reopen the same watch page at the requested time. If Chrome reports a cropped player, leave theater mode, fit the player in the tab and retry.

## Finding the right moment faster

Choose **Quick scan** when the edit happened during the last minute before your paused frame. For older work reopen the extension and choose **Scan from start**. Set playback to 2x in YouTube first if you prefer speed over fine detail. Scan time depends on playback, buffering and ads.

Select the finished detail. Suggestions favor changes that resemble the final result. **Review all detected changes** shows the underlying stable edits when available. Switching lists resets checkboxes. A moving camera, overlays and very short edits can still cause misses.
