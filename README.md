# HOW’D

Select a detail in a finished drawing, interface or equation and watch how it was made from the original video.

## Project status

Python indexes fixed-canvas recordings. Next.js App Router, TypeScript and Tailwind CSS power the static frontend. The [architecture](docs/ARCHITECURE.md) describes the target system. The [example manifest](contracts/examples/minimal.json) is illustrative and has no associated footage.

## Local setup

Use Node 24, Python 3.13 and FFmpeg with ffprobe on PATH. From the repository root in PowerShell run

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -c engine/requirements-dev.lock -e "./engine[dev]"
npm.cmd --prefix web ci
.\.venv\Scripts\python.exe scripts/calibration.py
.\.venv\Scripts\python.exe -m howd.cli build --id calibration
npm.cmd --prefix web run build
npm.cmd --prefix web run dev
~~~

Open the address printed by Next.js. No API key is needed for the starter. The engine lives under engine/src/howd. Browser code lives under web/src. Keep public lesson files and private input recordings separate.

## Development

- [Recording guide](docs/recording-guide.md) covers the three demonstration videos.
- [AI and data boundaries](docs/ai.md) describes what goes to a provider and how evidence is checked.
- [Evaluation](docs/evaluation.md) defines how to measure relevance.
- [Contributing](docs/development.md) covers dependencies and build boundaries.

Only use footage with permission. The project draws on [Prochronism of Drawing](https://fukuchilab.org/en/projects/misc/prochronism_of_drawing/) and [Chronicle](https://www.youtube.com/watch?v=tXkxsfXj2S0) as design precedents.
