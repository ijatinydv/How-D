# HOW’D 6.17 | Public guides for the hackathon

You are Grok 4.7 High, the coding agent in this repository. Implement the changes below in small tested commits. Do the implementation, not another plan. Preserve the OpenAI provider and current model. Work solo. Use Python standard library memory only. No Redis, database, new infrastructure, user accounts, new API keys or local AI. Stop before Phase 7.

## Definition of done

After installing the published extension, a judge can scan a video, select a region, review up to six cropped comparisons, enter a goal, choose Beginner or Advanced, optionally enable Explain while I watch, then explicitly submit once. No invitation field, login, hidden shared secret or authorization header. Chrome may still request permission for the exact packaged host. Hosted standard and enhanced guides use the same quotas. Everything else continues working, including offline replay and local pairing. A budget error never destroys selections, opens an automatic retry or blocks non-AI features.

Public access is deliberately anonymous. Anyone can use this endpoint and people on one Wi-Fi network can share a quota. Counters are per process. Free instance sleep, worker recycling, restart, deploy or scaling can reset or multiply them. This provides friction and a temporary ceiling per running process, never a durable daily cost limit. Do not advertise a guaranteed dollar cap. Document this in docs/RENDER.md.

## Inspect and protect

Start with git status --short, git log -4 --oneline and applicable repository instructions. Inspect actual files before changes. Baseline at handoff was 411140d with untracked web/AGENTS.md. Preserve unrelated work. No reset, stash, checkout of user files or blanket staging. No paid calls, no secret inspection, no production changes or push without explicit approval. Do not read .env values into chat, logs, fixtures, URLs or ZIP. Use isolated fake settings and provider mocks. Keep a small ignored phases/06.17-progress.md with checkpoint, commit, tests and next step.

Read engine/src/howd/hosted.py (WSGI factory, GET /health, POST /v2/tutor, current bearer check and lifetime HOWD_GUIDE_CALLS), engine/src/howd/tutor.py (Tutor.ask, Sheet, payload, send and validation), engine/src/howd/service.py (separate local-only operator security), extension/tutor.mjs, studio.html, studio.css, scripts/package_extension.py and scripts/check_release.py. Search repository references to guideToken, hostedAccess, HOWD_GUIDE_TOKEN, HOWD_GUIDE_CALLS, Authorization, requestGuide and invite text. Only remove hosted guide access-code requirements. Never remove local operator authentication, extension pairing, private upload controls, or provider authorization. Do not expose howd.service on Render.

## Required configuration contract

Use these exact names so the owner's Render checklist matches the implementation.

- HOWD_PUBLIC_GUIDES=1 enables the new anonymous hosted endpoint. Missing or 0 disables hosted inference. Require HOWD_ALLOW_INFERENCE=1 as a separate existing switch. When either switch is off, keep /health available with guidesEnabled false and POST returning 503 disabled before reading request bytes or calling the provider. Do not change the local CLI's existing enablement.
- OPENAI_API_KEY remains server-only. If enabled without a key fail closed with safe configuration error. Preserve OPENAI_MODEL default and gpt-6-luna handling. Never reflect secrets.
- HOWD_GUIDE_IP_HOURLY=10, HOWD_GUIDE_GLOBAL_DAILY=300, HOWD_GUIDE_CONCURRENCY=3. Defaults are those exact numbers. Parse once in create_app. Reject malformed, zero, negative and unreasonably large values with safe errors. Document chosen upper bounds. Do not allow zero to mean unlimited.
- HOWD_TRUSTED_PROXY_HOPS=0 by default (direct socket). For the direct Render deployment use 1 ONLY if the last appended forwarding address is verified as the client for this deployment. Document how to confirm the trusted chain before relying on IP fairness. Never trust an arbitrary leftmost value. Do not assume a custom proxy route. See chunk 1.
- Hosted mode must work with no HOWD_GUIDE_TOKEN or HOWD_GUIDE_CALLS. Ignore stale values, including HOWD_GUIDE_CALLS=10 on Render. Do not enable unauthenticated service merely because the token was deleted. No token header backdoor. Local tutor budgets must remain unchanged.
- Preserve /health status, guideApi 3, provider and model for scripts/check_release.py. Add guidesEnabled (boolean) and accessMode ("public" or "disabled"). Do not disclose keys, IPs, user content or remaining global quota. No OpenAI call for health checks.
- One instance, one Gunicorn worker, five threads, three provider slots. Process-local quota state instantiated once in the factory, shared by threads. No per-request limiter. Use the current Python build command pip install './engine[render]' and start command gunicorn 'howd.hosted:create_app()' --bind 0.0.0.0:$PORT --workers 1 --threads 5 --timeout 90. Keep the existing health path /health.

## Chunk 1 — Admission control

Build a small isolated module under engine/src/howd/ with injectable monotonic clock, a lock and bounded state. Write deterministic tests first. Use a sliding hour per normalized client and rolling 24 hours globally, not midnight resets. Count attempts that are admitted to provider dispatch. Prune expired entries including unused client keys. One simple bounded strategy is a global deque of (time, client) capped by the daily limit with per-client counts derived from that deque over the last hour. No dictionary allocations for rejected IPs. Do not hold the lock during decoding or network I/O.

Normalize with ipaddress, collapse IPv4-mapped IPv6 and equivalent textual forms. In direct mode ignore all forwarding headers and use REMOTE_ADDR. In trusted proxy mode, count from the right of the forwarded chain using only configured trusted ingress hops. Bound input, validate selected IP, and handle missing, malformed or too-short chains using a conservative shared bucket or verified socket peer. Never use raw untrusted strings as quota keys. No arbitrary extension ID, Origin header, user-agent or custom client ID as proof of identity. Keep health public. Do not broaden CORS or add permissions.

Atomically check and reserve both time-window quotas without partial debits. Use a nonblocking bounded semaphore for concurrent hosted work. Release in finally on every path. Reject busy work promptly, no unbounded queue. Do not charge quota when input invalid, blocked, disabled or busy. Reserve immediately before actual provider attempt. Charge provider errors and invalid returned answers because the upstream attempt may have cost money. Missing/invalid content length, malformed JSON, invalid RGB dimensions, invalid goal/level and too many pairs must never consume paid quota. Keep MAX_BODY and existing validation. No provider retries.

Return JSON error codes ip_limit and global_limit with status 429 and integer Retry-After seconds, rounded up from the oldest relevant timestamp with minimum 1. If both apply return a useful wait. Return 503 busy with Retry-After 5 when slots are full, 503 disabled when paused. Include Cache-Control no-store. Do not reflect request or provider secrets. Retain existing local 429 budget.

Tests: 10 admitted then 11th rejected, separate IP still allowed, rolling expiry at boundary, global exhaustion across addresses, blocked requests do not extend lockout, concurrent contenders with exactly N successes, fourth active request rejected, eventual slot recovery on success and exceptions, malformed forwarding, untrusted prefix ignored, IPv6 and bounded state. Use fake clocks, barriers/events and fake sends, no sleeps or external traffic.

Commit: feat(api): add bounded in-memory guide admission limits

## Chunk 2 — Hosted integration and compatibility

Replace hosted bearer gate in engine/src/howd/hosted.py with the explicit switches and limits above. Preserve strict request body and output validation. Avoid duplicating the vision request path. Suggested refactor: share validated request preparation and provider result parsing in tutor.py. Use the hosted limiter at the provider dispatch boundary and keep the existing lifetime remaining/lock checks for local Tutor.ask. No giant fake budget or resetting remaining on each request. Keep client identity per-request, never as mutable shared Tutor state. Keep the existing response schema for successful calls, both teach=true and standard requests. Never send client IP or quota metadata to OpenAI.

Update engine/tests/test_hosted.py, preserving route isolation, body boundaries and disabled tests. Add real WSGI app tests with a fake provider for code-free success, stale token and calls ignored, disabled health, cheap rejected requests, Retry-After headers, all failure paths and recovery. Show that legacy hosted lifetime budget does not stop client B after ten accepted calls by A. Confirm howd.service still denies unauthenticated operator work and local paired budget remains intact. Test enabled and disabled factory defaults and malformed configuration.

Commit: feat(api): enable opt-in public guides without invite codes

## Chunk 3 — Extension

Remove hosted code UI and related CSS, field references and custom bearer handling from extension/studio.html, studio.css and tutor.mjs. Update all requestGuide callers and tests. Keep local-only pairing details hidden in hosted builds. No credential in request body, storage, JS, manifest or ZIP. Maintain exact packaged HTTPS permission and localhost behavior, credentials omit, redirect error, current timeouts, abort/version handling, explicit preview and send consent, optional teaching and level-specific explanations. Keep current loading, cancel and privacy text truthful.

Map IP limit to “This network has reached its hourly guide limit. Try again in [time].” Map global to “Today’s demo guide limit has been reached. Try again in [time].” Handle shared Wi-Fi honestly. Busy suggests manual retry in a few seconds. Disabled says AI guides are paused. Use a safe fallback for absent/invalid Retry-After. Do not disable replay or retry automatically. Handle an older hosted 403 as service update required, not a request for a code. Keep local 403 pairing guidance and 429 budget text distinct. No changes to other controls. Bump the extension patch version relative to current.

Test extension-tests/hosted.test.mjs and browser UI. Prove no credential field or Authorization header, exactly one request per explicit click, permission denied and cancelled flows stay safe, replay remains usable after 429/503, changing levels never sends without user action, and stale responses cannot overwrite the current guide.

Commit: feat(extension): simplify hosted guides and explain temporary limits

## Chunk 4 — End-to-end, release checks and docs

Run an isolated packaged hosted-mode browser integration against controlled mocked service responses. Verify standard guide and Explain while I watch at both levels on identical evidence, editable captions and original replay. Exercise busy, exhausted, disabled, invalid guide, timeout and user cancel. Check permission prompts and no code field on mobile-width and desktop extension panels. No real paid calls. Existing local fixture alone does not validate the hosted build. Add tests for the hosted path. Do not ship test origins or a mock switch in the public ZIP.

Update docs/RENDER.md, current extension installation and production validation docs, .env.example if applicable, scripts/check_release.py and stale active user-facing guide-code instructions. Leave historical evaluation records intact. Add an explicit public-release health assertion for guidesEnabled true and accessMode public, and ensure the read-only checker never POSTs to a paid endpoint. Validate the hosted ZIP content against the repository including current tutor code, approved origin and no code field. Do not force a new web build pipeline. Vercel uses HOWD_TUTOR_URL=https://howd.onrender.com only. Never set provider secrets in Vercel.

Commit: test: verify anonymous guide onboarding and document rollout

## Test commands for Windows PowerShell

Run from repo root in a fresh shell. These are instructions, not prior evidence of passing. Run each line individually, check exit codes, fix failures and rerun. Follow repository test instructions if paths have changed. Use mocks only. Never load production credentials into tests.

```powershell
$env:HOWD_ALLOW_INFERENCE = "0"
$env:HOWD_PUBLIC_GUIDES = "0"
$env:HOWD_VERIFY_TUTOR = "0"
$env:HOWD_FLOWER_TUTOR = "0"
$env:HOWD_TEST_COMMONS = ""
$env:HOWD_COMPARE_LEVELS = ""
$env:HOWD_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $env:HOWD_PYTHON -m pytest -q engine/tests/test_hosted.py engine/tests/test_tutor.py
& $env:HOWD_PYTHON -m pytest -q engine/tests
node --test extension-tests/*.test.mjs
& $env:HOWD_PYTHON scripts/test_package_extension.py
$env:HOWD_MOCK_TUTOR = "1"
Push-Location web
try { node tests/extension.mjs } finally { Pop-Location }
$env:HOWD_TUTOR_URL = "https://howd.onrender.com"
& $env:HOWD_PYTHON scripts/package_extension.py --web --check-demos
npm.cmd --prefix web run build
npm.cmd --prefix web run test:e2e
git diff --check
git status --short
```

Also run your new hosted mock integration and named limiter test suite. For optional real-video testing with a mock provider set HOWD_FIELD=art, HOWD_QUICK=1, HOWD_COMPARE_LEVELS=mock and HOWD_ALLOW_INFERENCE=0, then from web run node tests/youtube-live.mjs. Record coverage honestly. This exercises the existing loopback fixture and is separate from hosted tests. Avoid real provider requests. The owner can later explicitly approve two paid hosted calls on the same reviewed art comparisons. Without approval report live inference unverified.

## Rollout notes for the owner

No current production changes until owner approval. Provide the owner with the exact proposed variables and command above. Keep HOWD_GUIDE_TOKEN and HOWD_GUIDE_CALLS present while old code is live. On Render stage the new non-secret values with Save only and confirm one worker. Publish only after the owner authorizes. Verify the new commit on Render and Vercel before removing old variables. On the new release remove HOWD_GUIDE_TOKEN and HOWD_GUIDE_CALLS and redeploy. Do not delete OPENAI_API_KEY or unrelated values. To suspend anonymous guides set HOWD_PUBLIC_GUIDES=0 and deploy the existing build. The app should remain healthy. Old code requires a new private token and valid lifetime calls setting before rollback. Distribute a freshly downloaded ZIP and reload the unpacked extension. The owner should expect resets on sleep/redeploy and should disable public guides after judging.

## Completion report

Leave one concise report with commit IDs and changed paths, test results including skipped tests, proof that unauthenticated guide requests still require explicit user action in the extension, exact per-process limits and reset caveat, proxy assumption and how it was verified, any blockers, and remaining owner steps. Distinguish code changes, mocked tests, actual live deployments and paid inference. Do not claim anything you have not verified. Do not begin Phase 7.
