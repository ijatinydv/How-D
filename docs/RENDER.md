# Run the optional HOW’D guide on Render

Use this for an invite-only demo. Replay, scanning and saving work without an account or server. Only **Send to Novita** sends a goal, skill level and up to six cropped comparisons via Render. The extension does not send a full video. The Novita account owner pays for inference.

## 1. Prepare the repository

Push the commits containing `engine/src/howd/hosted.py` to your GitHub branch. Keep .env private. Generate a private demo code in PowerShell and keep it in a password manager.

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

## 2. Create the web service

In [Render](https://dashboard.render.com/) choose **New → Web Service**, connect GitHub, select How-D and main, and leave Root Directory empty. Choose Python 3 and Free. Set the health check path to `/health`.

Build command

```sh
pip install './engine[render]'
```

Start command

```sh
gunicorn 'howd.hosted:create_app()' --bind 0.0.0.0:$PORT --workers 1 --threads 2 --timeout 90
```

Add these environment variables in Render only.

| Variable | Value |
| --- | --- |
| NOVITA_API_KEY | Your private provider key |
| HOWD_GUIDE_TOKEN | The generated demo code |
| HOWD_ALLOW_INFERENCE | 1 |
| HOWD_GUIDE_CALLS | 10 |

Optionally set HOWD_VISION_MODEL to a compatible vision model enabled for your Novita account. The default is `qwen/qwen4-35b-a3b`. Never expose howd.service, the separate local upload and registration tool.

Click **Deploy Web Service**. Open the service URL with `/health` appended. Expect `{"status": "ok", "guideApi": 2}`. This checks the app without spending credits. The root path returns 404 by design.

## 3. Connect the extension

In PowerShell at the repository root, substitute your actual HTTPS Render URL with no path.

```powershell
$env:HOWD_TUTOR_URL = "https://your-service.onrender.com"
python scripts/package_extension.py --web
```

Distribute `dist/howd-chrome.zip`. For the static website, run `npm.cmd --prefix web run build` in that same shell and publish web/out. If a host rebuilds the website, set HOWD_TUTOR_URL there at build time. Only the public URL belongs in website settings. Without it the build defaults to the local tutor.

## 4. Test the visitor experience

1. Extract the ZIP. In chrome://extensions enable Developer mode and choose Load unpacked. Select the folder containing manifest.json. For an existing install replace files in the same folder and click Reload.
2. Pin HOW’D. Open it on a blank tab to try the painting example. This tests indexed replay without AI.
3. For the AI check, use a different, unindexed tutorial you can share. Pause near the end, open HOW’D and choose Scan earlier playback. Keep the player visible. Draw a box around a changing detail when the scan finishes.
4. Preview the comparisons. Enter a goal, level and the demo code. Choose Send to Novita and approve the exact host permission. A successful live request uses paid inference. Verify the captions against the original footage.
5. Share the code privately with trusted testers. The code stays in the current window. Rotate it in Render if shared unintentionally.

## Operating limits

Render [free services](https://render.com/docs/free) sleep after 15 minutes of inactivity. Open /health before presenting. A cold start may take about a minute. The extension waits up to two minutes. The [web service](https://render.com/docs/web-services) uses one worker. Its call allowance is shared across visitors and resets on restart, redeploy or wake. A 429 means that process has exhausted its allowance. A 403 means the code is invalid. A timeout may still result in a charge.

The code grants paid access to anyone holding it. Use a restricted provider budget where available. Add persistent quotas and individual authentication before a public rollout. Never publish the demo code or provider key in a ZIP, website, repository or screenshot.

## Troubleshooting guide access

A direct 403 from /v1/tutor means the invite was rejected. A 502 containing provider_rejected and status 403 means the guide server accepted the invite and the upstream service refused the request. Confirm the Render service uses the intended Novita key, has access to the configured vision model and satisfies any source IP policy. Check the provider account's alerts. See Novita's [model access](https://docs.novita.ai/guides/llm-model-access) and [network access](https://docs.novita.ai/guides/llm-network-access) guides. The server passes through only the recognized denial codes model_access_denied and ip_access_denied when supplied. A bare 403 cannot establish which condition applies. Avoid sharing full request headers, screenshots of credentials or raw upstream responses. A 502 never triggers an automatic retry.
