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
