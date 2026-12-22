# Evaluation protocol

No performance measurements have been collected yet. Set up at least three nonempty target boxes and one blank control per category. Label relevant time intervals in advance, separately marking direct work and earlier context. Keep annotations isolated from production code.

A single annotation entry could look like this

~~~json
{"target":"eye","box":[0.1,0.2,0.05,0.06],"directMs":[[12000,13600]],"contextMs":[]}
~~~

Use full-frame normalized boxes and half-open millisecond ranges. Merge overlaps before computing durations. Score direct retrieval before padding. Precision is overlap divided by retrieved duration. Recall is overlap divided by labeled duration. For an empty prediction on a nonempty target report recall zero and precision undefined. Count blank false positives separately. Compare direct-only, model-assisted and human-reviewed outputs. Report sample counts, missed stages and unrelated clips.

Targets are 80% precision and 85% recall on nonempty demo targets, warm query p95 below 100 ms over 30 selections and playback start within 250 ms. Record hardware and browser. For practice tests compare finding all stages with standard scrubbing and with HOW’D. Report actual participant count and never label simulated data as user outcomes.
