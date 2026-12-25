# HOW’D

Point at a finished detail in a tutorial and replay the moments that created it. You don’t need to know the technique’s name or its timestamp.

[Website](https://how-d.vercel.app/) · [Art, design and math demos](https://how-d.vercel.app/demo/) · [Download for Chrome](https://how-d.vercel.app/howd-chrome.zip) · [Devpost](https://devpost.com/software/how-d)

## Try it without installing anything

Open the [interactive portrait](https://how-d.vercel.app/demo/?lesson=portrait) and select **Eye** to replay the relevant strokes. This lesson uses a prepared recording. To scan a YouTube tutorial yourself, use the extension.

## Try the Chrome extension

1. [Download the ZIP](https://how-d.vercel.app/howd-chrome.zip) and extract it. In desktop Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`.
2. Open [FSI’s inking tutorial at 7:30](https://www.youtube.com/watch?v=ZUzMB2T0yC4&t=450s). Pause on the eye and open HOW’D from Chrome’s Extensions menu.
3. Choose **Quick scan**. Keep the video visible while HOW’D checks the preceding minute and returns to the paused frame.
4. Select the upper eyelashes and replay a match. In our [live test](docs/evaluation.md#live-playback), the scan found **7:14–7:23**. Results depend on your selection and playback.

For a personalized lesson, choose **Beginner** or **Advanced**, enable **Explain while I watch** and try asking *How can I make the upper lashes look fuller while keeping the lines separate?* Review the crops before sending. Choose **Watch my personalized lesson** to play the original clips with captions, then **Save tutorial** to revisit them.

## Architecture

![Chrome finds matching YouTube timestamps locally and replays the clips. An optional hosted AI guide ranks clips and explains steps.](docs/extension-architecture.svg)

The extension detects visual changes locally and determines candidate timestamps. If you opt in, the hosted guide sends cropped before-and-after comparisons, your question and skill level to OpenAI to rank those moments and explain them. The full video stays in your browser. Replay works without AI. Public guides are rate limited.

Stable views work best. Camera movement, cuts and obstructions can cause missed or unrelated matches. For older edits, scan from the start. This can take about as long as the video.

[Local setup](docs/development.md#run-locally) · [Extension guide](docs/extension.md) · [Architecture details](docs/ARCHITECURE.md) · [Evaluation](docs/evaluation.md)

## Demo credits

The walkthroughs use cropped, retimed screen recordings with processing waits shortened. The adapted math excerpt is shared under CC BY-SA 3.0.

- Art: [FSI, Inking a Drawing](https://www.youtube.com/watch?v=ZUzMB2T0yC4), Creative Commons
- Design: [heathenX via Peppertop Comics](https://www.youtube.com/watch?v=0hfrKdCZ4eU), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Math: [James Sousa, Mathispower4u](https://www.youtube.com/watch?v=OnPZAq1hAj8), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
