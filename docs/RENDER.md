# Run the optional HOW’D guide on Render

Use this for a public hackathon demo. Replay, scanning and saving work without an account or server. Only **Send to OpenAI** sends a goal, skill level and up to six cropped comparisons via Render. The extension does not send a full video. The OpenAI account owner pays for inference.

Public access is anonymous. Anyone can call the hosted endpoint. People on one Wi-Fi network can share a quota. Counters live in the running process. Free-instance sleep, worker recycling, restart, deploy or scaling can reset or multiply them. This is friction and a temporary ceiling per process, never a durable daily cost limit. Do not advertise a guaranteed dollar cap.

## 1. Prepare the repository

Push the commits containing `engine/src/howd/hosted.py` to your GitHub branch. Keep `.env` private. Do not put `OPENAI_API_KEY` in Vercel, a ZIP, a screenshot or this repository.

## 2. Create the web service

In [Render](https://dashboard.render.com/) choose **New → Web Service**, connect GitHub, select How-D and main, and leave Root Directory empty. Choose Python 3 and Free. Set the health check path to `/health`. Use one instance.

Build command

```sh
pip install './engine[render]'
```

Start command

```sh
gunicorn 'howd.hosted:create_app()' --bind 0.0.0.0:$PORT --workers 1 --threads 5 --timeout 90
```

Add these environment variables in Render only.

| Variable | Value |
| --- | --- |
| OPENAI_API_KEY | Your private provider key |
| HOWD_ALLOW_INFERENCE | 1 |
| HOWD_PUBLIC_GUIDES | 1 |
| HOWD_GUIDE_IP_HOURLY | 10 |
| HOWD_GUIDE_GLOBAL_DAILY | 300 |
| HOWD_GUIDE_CONCURRENCY | 3 |
| HOWD_TRUSTED_PROXY_HOPS | 0 |

Set OPENAI_MODEL to gpt-6-luna or leave it unset. The default is `gpt-6-luna`. Never expose howd.service, the separate local upload and registration tool.

`HOWD_PUBLIC_GUIDES=1` and `HOWD_ALLOW_INFERENCE=1` are both required. Missing or `0` keeps `/health` available with `guidesEnabled` false and makes POST `/v2/tutor` return 503 before reading the body. Hosted mode ignores stale `HOWD_GUIDE_TOKEN` and `HOWD_GUIDE_CALLS` values. Deleting the old token does not enable the service by itself.

Limit values are parsed once at startup. Zero, negative, malformed and oversized values fail closed. Allowed ranges: IP hourly 1–100, global daily 1–10000, concurrency 1–5, trusted proxy hops 0–8. Defaults are 10 requests per normalized client IP in a sliding hour, 300 admitted attempts in a rolling 24 hours, and 3 concurrent provider calls.

Keep `HOWD_TRUSTED_PROXY_HOPS=0` until the forwarding chain is verified. Direct mode uses the socket peer and ignores `X-Forwarded-For`. Set hops to 1 only after you confirm that the last appended forwarding address is the real client for this deployment. Count from the right of the chain. Never trust an arbitrary leftmost value. To confirm: send a request from a known client IP, compare `REMOTE_ADDR`, `X-Forwarded-For` and that known address, and leave hops at 0 if the last appended value is a proxy.

Click **Deploy Web Service**. Open the service URL with `/health` appended. Expect `{"status": "ok", "guideApi": 3, "provider": "openai", "model": "gpt-6-luna", "guidesEnabled": true, "accessMode": "public"}`. This checks the app without spending credits. The root path returns 404 by design.

## 3. Connect the extension

In PowerShell at the repository root, substitute your actual HTTPS Render URL with no path.

```powershell
$env:HOWD_TUTOR_URL = "https://your-service.onrender.com"
python scripts/package_extension.py --web
```

Distribute `dist/howd-chrome.zip`. For the static website, run `npm.cmd --prefix web run build` in that same shell and publish web/out. If a host rebuilds the website, set `HOWD_TUTOR_URL` there at build time. Vercel uses only `HOWD_TUTOR_URL=https://howd.onrender.com`. Never set provider secrets in Vercel. Without the public URL the build defaults to the local tutor.

## 4. Test the visitor experience

1. Extract the ZIP. In chrome://extensions enable Developer mode and choose Load unpacked. Select the folder containing manifest.json. For an existing install replace files in the same folder and click Reload.
2. Pin HOW’D. Open it on a blank tab to try the painting example. This tests indexed replay without AI.
3. For the AI check, use a different, unindexed tutorial you can share. Pause near the end, open HOW’D and choose Scan earlier playback. Keep the player visible. Draw a box around a changing detail when the scan finishes.
4. Preview the comparisons. Enter a goal and level. Choose Send to OpenAI and approve the exact host permission. There is no invitation field. A successful live request uses paid inference. Verify the captions against the original footage.

## Operating limits

Render [free services](https://render.com/docs/free) sleep after 15 minutes of inactivity. Open /health before presenting. A cold start may take about a minute. The extension waits up to two minutes. The [web service](https://render.com/docs/web-services) must stay on one worker. Hourly, daily and concurrency counters reset when that process sleeps, restarts or redeploys. A 429 with `ip_limit` means this network reached the hourly process limit. A 429 with `global_limit` means the process reached the rolling daily demo ceiling. A 503 with `busy` means three hosted calls are already in flight. A 503 with `disabled` means public guides are paused. A timeout may still result in a charge.

To suspend anonymous guides set `HOWD_PUBLIC_GUIDES=0` and deploy the existing build. The app should remain healthy. After judging, disable public guides.

## Upgrade an existing invite-only deployment

1. Keep `HOWD_GUIDE_TOKEN` and `HOWD_GUIDE_CALLS` present while the old code is live.
2. Stage the new non-secret values with Save only. Confirm one worker and the start command above. Do not delete `OPENAI_API_KEY`.
3. Publish only after the owner authorizes. Verify the new commit on Render and Vercel.
4. On the new release remove `HOWD_GUIDE_TOKEN` and `HOWD_GUIDE_CALLS` and redeploy.
5. Keep `HOWD_TUTOR_URL` on Vercel and rebuild the website. Replace the installed extension with version 0.8.1 or later.
6. Run `python scripts/check_release.py` after both deployments. The checker is read-only and never POSTs to the paid guide endpoint. With explicit spending permission, verify one visual comparison using the new extension. Health and mock tests cannot verify API billing, access or visual accuracy.

Rollback to old invite-only code requires a new private token and a valid lifetime calls setting.

## Troubleshooting guide access

A 429 is a temporary process limit, not a missing invitation. A 503 means paused or busy. A 403 from an older hosted build means the service or extension needs an update. A 502 with provider_rejected means OpenAI rejected the upstream request. Inspect the sanitized status and optional code. Check project key and permissions for 401 or 403, model access for 404, and API quota or rate limits for 429. See [OpenAI errors](https://developers.openai.com/api/docs/guides/error-codes). Never share request headers or raw provider responses.
