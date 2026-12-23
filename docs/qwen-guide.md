# Qwen study guide experiment

The Python CLI works with reviewed lesson manifests. Chrome, the web player and the index service have no connection to it. The guide is JSON for human review. A raw change index does not supply reviewed labels.

From the repository root after building the demo lessons, try an offline run in PowerShell.

```powershell
$root = "web/public/lessons"
$lesson = Get-Content "$root/catalog.json" -Raw | ConvertFrom-Json | Where-Object id -eq portrait
$manifest = Join-Path $root $lesson.manifest
.\.venv\Scripts\python.exe -m howd.qwen $manifest --goal "Make the iris look shiny" --level beginner --box 0.4 0.43 0.075 0.08
```

The box is optional and uses normalized canvas x, y, width and height. Choose beginner or advanced. Provide a goal of up to 160 characters. Offline ranking uses word overlap and favors localized edits on ties. It supplies general practice prompts.

For paid use install the engine's ai extra, configure NOVITA_API_KEY privately, enable HOWD_ALLOW_INFERENCE=1 for that invocation and add --live. Each invocation makes at most one Novita chat request to qwen/qwen4-35b-a3b. The goal, level, reviewed labels, IDs and dependency references leave the machine. Use non-sensitive text. The existing authoring model setting is separate.

The shortlist includes at most twelve direct candidates. The model may choose up to three or abstain. Ranking uses relevance order. Steps follow source order and include earlier verified context. All playback windows are in milliseconds and calculated locally. The action field comes from the reviewed lesson. The why and practice fields in AI mode are suggestions. Check their accuracy before sharing. Schema validation cannot verify teaching quality. Look at mode and notice to identify offline fallback.

## Verification

Three approved synthetic requests returned responses. The portrait ranked the iris highlight first. The button ranked corner rounding first and also suggested the card background, an example of a weak secondary match. The math request fell back because the model ranked a prerequisite alongside the direct result. The revised validator keeps a verified prerequisite as context only when attached to a ranked direct action and all explanations are present. This correction was verified with mocked responses. No fourth request was made.

Run `python -m pytest engine/tests/test_guide.py -q` after building the lessons for all three integration checks. Tests never call Novita.
