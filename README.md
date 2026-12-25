# HOW’D

Pause a tutorial, point at the finished detail, and replay the original moments that made it.

**Live demo:** [how-d.vercel.app](https://how-d.vercel.app/)  
**Try the clickable lesson:** [how-d.vercel.app/demo/?lesson=portrait](https://how-d.vercel.app/demo/?lesson=portrait)  
**Source:** [github.com/ijatinydv/How-D](https://github.com/ijatinydv/How-D)

No account. No API key for the public demo.

## Try it in 60 seconds

1. Open the [live site](https://how-d.vercel.app/) and watch the math walkthrough.
2. Open [Show demo](https://how-d.vercel.app/demo/) and switch Art, Design, and Math. These are real licensed YouTube recordings.
3. Click **Try it yourself**.
4. Click **Eye**. HOW’D returns only the moments that built that eye, then plays them from the original video.

## The problem

A learner who skips to the end of a tutorial can see the finished eye, button, or equation. Finding the few seconds that created it means scrubbing the whole video. Most people cannot name the step they need, so search and captions do not help.

## What HOW’D does

HOW’D turns a selected region into a short lesson made from the original footage.

- **Web demo:** watch real art, design, and math scans, then try the interactive player.
- **Chrome extension:** pause a YouTube tutorial, scan the visible tab, select a detail, and replay the matches.
- **Region history:** step through how the selected crop changed over time.

The public recordings are edited screen captures of the real extension. Scan time is condensed. Sources:

- Art: [FSI, Inking a Drawing](https://www.youtube.com/watch?v=ZUzMB2T0yC4), Creative Commons
- Design: [heathenX via Peppertop Comics](https://www.youtube.com/watch?v=0hfrKdCZ4eU), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Math: [James Sousa, Mathispower4u](https://www.youtube.com/watch?v=OnPZAq1hAj8), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)

## How AI is used

HOW’D is a vision system first. A local detector finds **when** and **where** pixels changed. Those timestamps never come from a language model.

OpenAI is optional. After the learner opts in, the hosted guide receives cropped before/after frames, a short goal, and a skill level. The model may label or rank visible changes. It cannot invent times, tools, or missing frames. If the model fails, replay still works.

The interactive demo labels some clips **AI · reviewed**. That means a vision model proposed the wording and a person checked it against the source frames.

## Architecture

![HOW'D architecture: select a detail, detect visible changes locally, optionally ask OpenAI to label crops, then replay the original footage](docs/architecture.png)

1. The learner selects a region on the finished frame.
2. The web player or Chrome extension finds the matching source intervals.
3. Local vision owns time and location.
4. Optional OpenAI labels crops. Replay uses the original video either way.

Stack: Python, OpenCV, Next.js, Chrome Manifest V3, optional OpenAI vision on Render.

## Limits

- Best on a stable camera, visible canvas, and a held final frame.
- Ads, cuts, zooms, hands, and long scans can miss or add extra clips.
- Quick scan is the reliable path for a recent edit. A full scan can take about as long as the video.
- The interactive lesson uses prepared recordings. Arbitrary YouTube tutorials need the Chrome extension.
- No learner study has been run yet. Shorter playlists are not a measured learning gain.

## Run locally

Need Node 24, Python 3.13, Chrome, FFmpeg, and ffprobe.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -c engine/requirements-dev.lock -e "./engine[dev]"
npm.cmd --prefix web ci
npm.cmd --prefix web run build
npm.cmd --prefix web run preview
```

The preview serves the static export at `http://127.0.0.1:4173` with video range requests. No API key is required.

- `/demo/` plays the real art, design, and math recordings.
- `/demo/?lesson=portrait`, `/demo/?lesson=button`, and `/demo/?lesson=equation` open the three reviewed interactive packages.
- Reload keeps the selected lesson.

More detail: [architecture notes](docs/ARCHITECURE.md), [AI policy](docs/ai.md), [extension](docs/extension.md), [evaluation](docs/evaluation.md).
