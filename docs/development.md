# Development workflow

Start with the root README. Run commands from the repository root. Use the virtual environment's interpreter directly. The web lockfile is managed by npm. Review changes to dependencies and avoid global installs.

## Run locally

Need Node 24, Python 3.13, Chrome, FFmpeg, and ffprobe.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -c engine/requirements-dev.lock -e "./engine[dev]"
npm.cmd --prefix web ci
npm.cmd --prefix web run build
npm.cmd --prefix web run preview
```

The preview serves the static export at `http://127.0.0.1:4173` with video range requests. No API key is required.

- `/demo/` plays the real art, design, and math recordings.
- `/demo/?lesson=portrait`, `/demo/?lesson=button`, and `/demo/?lesson=equation` open the three reviewed interactive packages.
- Reload keeps the selected lesson.

## Ownership

- engine/src/howd owns authoring and the Pydantic contract. contracts/examples/minimal.json represents a small accepted document. Generate the public schema from models when they exist.
- web/src consumes versioned packages. Next.js App Router exports web/out. Put Tailwind theme styles in src/app/globals.css and interactive components behind the Studio client boundary. Keep geometry, search and playlist logic independent of React. Keep model credentials out of all client code.
- fixtures/configs, annotations and overrides are separate inputs. Never use evaluation annotations to decide which clips to return. Keep original recordings and generated public packages outside version control by default.
- scripts contains repository-level tooling. Package modules must work independently of scripts.

## Change checks

Use a failing unit case before changing behavior. Add tests under engine/tests or web/tests. Keep browser journeys in web/tests/e2e and exclude them from Vitest when adding Playwright. Run the relevant suites once introduced.

~~~powershell
.\.venv\Scripts\python.exe -m pytest engine/tests
npm.cmd --prefix web run test
npm.cmd --prefix web run build
npm.cmd --prefix web run test:e2e
git diff --check
~~~

Empty test collections are not proof of correctness. Inspect staged paths before committing. Avoid committing personal data, credentials, copyrighted assets or unpublished demo footage. Publishing a package requires separately copying reviewed assets into the deployment build. A clean Git checkout alone has no demo videos.


## Commit discipline

After each meaningful verified change, stage only its related files, inspect git diff --cached and run git diff --cached --check. Commit with a short imperative subject such as "feat(search): merge overlapping lesson clips" or "test(engine): cover transient cursor noise". Keep a feature and its tests together. Split unrelated work. Never stage secrets, local plans or unrelated edits. Record the short hash in the local ledger when present. Do not push or rewrite history without approval.
