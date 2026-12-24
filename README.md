# HOW’D

Select a detail in a finished drawing, interface or equation and watch how it was made from the original video.

## Project status

Python indexes fixed-canvas recordings. Next.js App Router, TypeScript and Tailwind CSS power the static frontend. The [architecture](docs/ARCHITECURE.md) describes the target system. The [example manifest](contracts/examples/minimal.json) is illustrative and has no associated footage.

## Local setup

Use Node 24, Python 3.13, Google Chrome and FFmpeg with ffprobe on PATH. From the repository root in PowerShell run

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -c engine/requirements-dev.lock -e "./engine[dev]"
npm.cmd --prefix web ci
.\.venv\Scripts\python.exe scripts/calibration.py
.\.venv\Scripts\python.exe -m howd.cli build --id calibration
node scripts/demo_media.cjs
.\.venv\Scripts\python.exe -m howd.cli build --id portrait
.\.venv\Scripts\python.exe -m howd.cli build --id button
.\.venv\Scripts\python.exe -m howd.cli build --id equation
npm.cmd --prefix web run build
npm.cmd --prefix web run dev
~~~

If the regenerated MP4 differs from the reviewed recording, use the build option `--unreviewed` and follow the [review workflow](docs/ai.md) before expecting reviewed labels.

Open the address printed by Next.js. No API key is needed for the starter. The engine lives under engine/src/howd. Browser code lives under web/src. Keep public lesson files and private input recordings separate.

## Try the player

Choose **Portrait in layers** and click the left eye or draw a rectangle over it. The checkboxes select which moments to keep. Play the clips, adjust speed, or open the original recording at a timestamp. **Final frame** returns to the poster. Keyboard users can focus the image and use arrows to move or Shift plus arrows to resize.

All demo recordings are synthetic, without narration. They use a stationary canvas. Reviewed labels and links are tied to the source MP4 and event timestamps.

- **Portrait in layers** — Pick Eye to see the outline, iris, pupil and highlight. Add the two earlier base layers if useful.
- **Travel card** — Click the center of Explore now. The related radius setting plays at full frame. Hide related controls to watch only edits on the canvas.
- **Linear equations** — Click x = 4 or y = 5. Inspect the original ink next to each step. Hide previous steps to isolate the result.

Rebuild the export after changing the lesson catalog.

## Verification

After building all four packages, run the following from the root. The Playwright tests start a temporary loopback server for the static export. For manual preview use npm.cmd --prefix web run preview on port 4173.

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q engine/tests
npm.cmd --prefix web run typecheck
npm.cmd --prefix web run test
npm.cmd --prefix web run test:e2e
~~~

## Test your own art recording

After the setup and web build above, run this from the repository root with an MP4 you have permission to use.

~~~powershell
.\.venv\Scripts\python.exe scripts/try_art.py "C:\Videos\drawing.mp4"
~~~

Open http://127.0.0.1:4174/demo/ after indexing. To use a different port, append `--port 4175`. Select a stroke on the final frame and check the returned clips against the source. Use **Show base layers** for large edits. Stop the preview with Ctrl+C.

Use one video stream, up to 120 seconds, 200 MiB and 8,294,400 pixels per frame. A stationary screen recording with the canvas filling the frame works best. Hold the final drawing for two seconds. Zooms, cuts, hands covering the drawing and rapid timelapses can cause missed or unrelated clips. The preview detects changes locally and skips AI labeling and author review.

The command builds a temporary copy under `.cache/preview-*` and serves it on loopback. The recording stays out of the release catalog. Normal exit removes the temporary folder. A forced shutdown may leave files behind. To verify the preview with the calibration fixture, run `.\.venv\Scripts\python.exe scripts/check_art_preview.py`.

## Try region history

Choose **Show demo** on the homepage or visit /demo/. The homepage download is rebuilt from extension sources and verified catalog mappings by the npm prebuild and predev commands. These commands require Python 3 on PATH.

Choose Portrait in layers, select Eye and open **Region history**. Drag the slider or use the arrow keys to step through historical crops over the finished frame. **Play lesson** returns to the recording. Enable **Show base layers** to include the early fills.

## Skip to a finished detail

[Try the two indexed Krita tutorials or register a creator original](docs/index-service.md). The Chrome extension ships with compact indexes for those examples. Other recordings can use an optional loopback service with resumable uploads or index-only registration. There is no general YouTube downloader. The web demo catalog is separate.

## Trace an unindexed video in Chrome

[Install the standalone extension](docs/extension.md) to trace visible changes while you watch an authorized tutorial. Select regions and replay their matches in the source tab. If you skipped ahead without an index, pause on the result and choose **Scan earlier playback**. The source tab plays from the beginning while HOW’D analyzes visible changes locally. The live workflow uses manual context selection and has been tested against local tab fixtures. See the [live extension checks](docs/evaluation.md) for two indexed watch pages.

## YouTube playback in the web app

Paste a linked YouTube watch or youtu.be URL into **YouTube link** and choose **Find lesson**. Select a region, choose **Load YouTube**, then **Play clips on YouTube**. The catalog lookup runs locally. Loading the embed contacts YouTube.

The included synthetic recordings have no linked uploads. Only recordings with a [verified creator mapping](docs/recording-guide.md#link-an-indexed-youtube-video) can use this player. Unrecognized links leave the current lesson available.

## Development

- [Recording guide](docs/recording-guide.md) covers the three demonstration videos.
- [AI and data boundaries](docs/ai.md) describes what goes to a provider and how evidence is checked.
- [Evaluation](docs/evaluation.md) defines how to measure relevance.
- [Contributing](docs/development.md) covers dependencies and build boundaries.

Only use footage with permission. The project draws on [Prochronism of Drawing](https://fukuchilab.org/en/projects/misc/prochronism_of_drawing/) and [Chronicle](https://www.youtube.com/watch?v=tXkxsfXj2S0) as design precedents.

## Hosted AI guides

[Deploy the optional guide service on Render](docs/RENDER.md) and build the Chrome ZIP with its public URL. Visitors can scan, replay and save without Python. Only the optional AI request needs a private demo code.

## Experimental study guides

The [standalone OpenAI CLI](docs/study-guide.md) ranks reviewed lesson clips and suggests practice steps for a learner’s goal and level. Paid inference is opt-in.

The extension also offers an [optional OpenAI cloud tutor](docs/extension.md#cloud-tutor-for-unindexed-videos) for unindexed scans. Preview cropped comparisons, request a ranked replay and practice from illustrated steps. The paired Python backend handles credentials and all model calls.

[Practice with the original footage](docs/extension.md#practice-with-the-original-footage) in Chrome. Play selected moments in order, slow down, zoom into a detail and repeat each step. Optional AI captions can be edited before playback.

[Watch and save a combined tutorial](docs/extension.md#watch-here-and-save) in the extension. Revisit saved chapters on the same device without rescanning. Playback uses the original online video.
