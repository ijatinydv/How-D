# HOW’D · on-demand index service

## Demo without a server

Extract the ZIP from the homepage and [load it in Chrome](extension.md). Open [David Revoy’s speedpainting](https://www.youtube.com/watch?v=93lMLEuxSLk&t=145s), pause at 2:25 before the outro and click HOW’D. Choose **Use current frame** and click the vertical bar in the bright window. Select **Only** beside the interval around 1:38, then **Replay selected**. Other strokes at the same screen position can also match.

The two bundled examples contain derived timing and grid data. No video is in the ZIP. Both come from David Revoy under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). [Speedpainting](https://commons.wikimedia.org/wiki/File:Speedpainting_timelapse_Krita_2.8.webm) and [Transform tool](https://commons.wikimedia.org/wiki/File:Krita_tech_demo_-_Transform_tool.webm) credit the corresponding original uploads. The titles and authors matched YouTube oEmbed metadata. The current YouTube cuts have not been compared frame by frame. A version change can invalidate timing even with a matching duration. Only use the extension where authorized.

From the project root, reproduce the indexes with the engine environment, FFmpeg and FFprobe installed. The fetch option retrieves only the two pinned Commons originals when absent and checks the expected SHA-256 values.

~~~powershell
.\.venv\Scripts\python.exe scripts/prepare_showcase.py --fetch-commons
python scripts/package_extension.py --web
~~~

## Add another authorized recording

This is a loopback development service. It indexes an MP4 or WebM that you supply. The viewer and service run on the same machine. It is not publicly hosted. Use a matching creator original with the same framing, duration and timeline. The operator is responsible for confirming that match and permission to process the recording. A public watch URL or API key alone is insufficient.

In one PowerShell window, generate a temporary operator token and start the server as a background job. The job inherits the token. Reuse this window for the operator commands below.

~~~powershell
$env:HOWD_OPERATOR_TOKEN = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
$indexJob = Start-Job -ArgumentList $PWD.Path -ScriptBlock {
  param($folder)
  Set-Location $folder
  .\.venv\Scripts\python.exe -m howd.service
}
Receive-Job $indexJob -Keep
~~~

Wait for the listener on 127.0.0.1 port 4175. Substitute an authorized file and the exact 11-character watch ID. Choose one method.

~~~powershell
# Compute on the creator machine and send only the index
.\.venv\Scripts\python.exe -m howd.register VIDEO_ID_11 "C:\Videos\drawing.mp4" --local --profile paper --confirmed

# Or upload the original once for analysis at first lookup
.\.venv\Scripts\python.exe -m howd.register VIDEO_ID_11 "C:\Videos\drawing.mp4" --profile screen --confirmed
~~~

The paper profile is experimental and intended for dark graphite on neutral paper. It aligns small translations against the first frame, filters saturated pixels and waits for five stable samples. Long occlusions, blank sheets, erasing, colored drawing and camera moves may still produce errors. Screen mode uses three samples. Both produce visual timestamps, with no AI labels. Use **Add region** for context.

Open the matching YouTube tab. Choose **Check local index** on an unbundled recording and grant optional loopback access. The extension sends the video ID only to the local service and waits for a ready index. On a match, pause on the detail and choose **Use current frame**. If processing outlasts polling, retry later. Unknown recordings can still use live tracing. Bundled entries take priority. Previously distributed snapshots cannot be revoked remotely.

~~~powershell
.\.venv\Scripts\python.exe -m howd.register VIDEO_ID_11 --withdraw
Stop-Job $indexJob
Remove-Job $indexJob
Remove-Item Env:HOWD_OPERATOR_TOKEN
~~~

Withdrawal removes the lookup binding immediately. It does not delete shared files, already downloaded indexes or private originals. Stop the service and manage the dedicated .cache/index-service directory according to your retention agreement. Do not include this directory in releases.

## Protocol and budget

- Operator requests use a bearer token. GET /v1/upload/{id}/{profile}/{sha256} with Upload-Length returns the next byte offset. PUT on the same route appends at Upload-Offset. Resume by rerunning the registration command. A duplicate or stale offset returns 409. SHA-256 mismatch prevents publication. Identical media reuses one original across IDs.
- PUT /v1/index/{id} accepts validated index JSON from the operator. DELETE removes the mapping. GET requires no operator token and returns only metadata. Treat all registered indexes as readable by local clients. Lookup returns 200 for ready, 202 for pending, 404 for missing, 422 for failed and 503 for a full queue. Register again after correcting a failure.
- Six request handlers each accept up to 4 MiB of body data. Only one decoder runs. At most four distinct jobs are admitted, including the running job. A 1 GiB upload takes 256 full chunks. Retries send missing bytes only. A complete copy still consumes server disk in upload mode. Audio is ignored during analysis.
- One video stream, 1 GiB, 30 minutes, 4K pixel area, 5 samples per second. Index capped at 600,000 cell references and 4 MiB. The 480 × 270 BGR sample buffer is 388,800 bytes. This is not a total process memory benchmark. FFmpeg buffers, Python objects, HTTP and OS caching add overhead.
- A public service needs HTTPS, operator identity and ownership checks, viewer consent, rate and storage limits, job isolation, durable scheduling, monitoring and automatic deletion. Do not expose the built-in HTTP server to the internet.
