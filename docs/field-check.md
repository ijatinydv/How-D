# Phase 6.7 · Real footage check

Two short excerpts from David Revoy’s [Speedpainting timelapse Krita 2.8](https://commons.wikimedia.org/wiki/File:Speedpainting_timelapse_Krita_2.8.webm) and [Krita tech demo - Transform tool](https://commons.wikimedia.org/wiki/File:Krita_tech_demo_-_Transform_tool.webm), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Download the Commons originals under their underscore filenames into .cache/ and run `python scripts/field_check.py` with the project environment. Only muted, transcoded test excerpts are indexed, in temporary storage. No footage is shipped.

I inspected one-second frame samples before running the detector and marked rough stage windows in original seconds. The check uses the existing local art profile without overrides and the default browser query. Any positive overlap counts as finding a stage. This is a small smoke test, with no participants or independent annotator.

| Excerpt | Target | Expected | Retrieved |
|---|---|---|---|
| 94–110 s speedpainting | Window bars | 99–101 | 99.2–101.2 |
| 72–86 s transform | Forearm | 76–79, 81–83, 84–86 | 75–78, 75.6–75.8, 78–81, 81–84, 84–86 |

Both left-margin controls were empty. All four stages overlapped a detection. One unmatched detection fell inside a longer hit. The arm results merge into a long interval, illustrating how continuous movement reduces the time saved. These results do not establish accuracy on physical paper, UI settings, math prerequisites or live tab capture.
