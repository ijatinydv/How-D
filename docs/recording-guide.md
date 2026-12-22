# Capture guide

Use original or explicitly licensed footage. Before recording hide notifications and account details. Check publication rights and provider-processing permission separately. Keep permission records local.

Record 1280×720 at 30 fps for 60–120 seconds. Keep the same canvas position throughout. Turn off zoom, scrolling, cuts and animated overlays. Hold a clean final frame for two seconds. Keep the cursor outside the artwork while idle.

| ID | Sequence | Negative example |
|---|---|---|
| portrait | Draw eye outline, switch to hair, return to iris, finish with a highlight | Hair edits must not enter an eye lesson |
| button | Draw a card, add a button, change its radius in the visible panel, edit unrelated text | An unrelated panel action must stay separate |
| equation | Write 2x + 6 = 14, 2x = 8 and x = 4 on separate rows. Add a second example in another column | Context must stay in the selected derivation |

Store each MP4 under fixtures/recordings using the ID as filename. Use matching JSON stems under fixtures/configs, annotations and overrides. Config records category (art, ui or math_board), normalized canvas and optional panel rectangles. Frame coordinates use the top-left origin. Capture a separate calibration clip with two distant marks and a passing cursor.

Check streams before processing.

~~~powershell
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate:format=duration -of json fixtures/recordings/portrait.mp4
~~~

Review first, middle and final frames. Re-record if the canvas shifts. Check that deliberate changes remain visible for at least 600 ms. Log missing steps or speedups explicitly.

Run .venv/Scripts/python.exe scripts/calibration.py for the 20-second synthetic control. Its original geometric shapes use no external assets. The entire frame is the canvas. The script checks two permanent marks and a brief cursor flash.

## Phase 4 fixture provenance

Run `node scripts/demo_media.cjs` after installing web dependencies and Chrome. It renders three original synthetic SVG sequences using geometric shapes and system text. Each clip is a fixed 60-second 1280×720 canvas at 30 fps, without camera footage, third-party illustrations, personal information or audio. The frames are staged layer changes, not recordings of a real creator. Use them for reproducible development and identify them as synthetic when presenting.

The boxes and timestamps in fixtures/annotations were labeled from the scripted sequences before tuning. Run `python -m pytest engine/tests/test_demo_media.py` against the generated MP4s to check all nine targets and three unchanged controls without the engine detector. Missing recordings skip the corresponding check. Keep annotations out of production queries. Real creator footage and user evaluation remain release checks.

External processing is separate from local generation. Keep per-run authorization in the local project ledger. Generating a clip does not grant blanket upload approval.

## Link an indexed YouTube video

Use an authorized original MP4 and a matching published cut with embedding enabled. Confirm identical framing, duration, edit order and timing at the start, middle and end. The local hash detects replacement of the original. It cannot detect a different upload, a later YouTube edit or an incorrect ID.

For example, to link a verified portrait recording, compute its hash from the repository root.

~~~powershell
(Get-FileHash fixtures/recordings/portrait.mp4 -Algorithm SHA256).Hash.ToLowerInvariant()
~~~

Add the following field beside the existing category in `fixtures/configs/portrait.json`. Replace both placeholders before building. Use the 11-character video ID only. The ID appears in the public catalog, so do not include private links.

~~~json
{
  "youtube": {
    "id": "<video ID>",
    "sourceSha256": "<lowercase SHA-256>"
  }
}
~~~

~~~powershell
.\.venv\Scripts\python.exe -m howd.cli build --id portrait
npm.cmd --prefix web run build
npm.cmd --prefix web run preview
~~~

Check **Find lesson** with a watch link and a short link. Confirm no external requests before **Load YouTube**. Select two distant clips, compare their actual start and end times with the local timeline and record the largest observed drift. Test a blocked embed, switching lessons and local playback. Remove the mapping and rebuild if the cuts diverge. The player never downloads the YouTube recording. The local package still contains the original video and requires permission to distribute.
