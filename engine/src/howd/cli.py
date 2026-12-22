"""Local HOW'D package authoring commands."""

import argparse
import json
from pathlib import Path

from .package import build, inspect, validate


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="python -m howd.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    builder = commands.add_parser("build")
    builder.add_argument("--id", required=True)
    for name in ("validate", "inspect"):
        command = commands.add_parser(name)
        command.add_argument("manifest", type=Path)
    args = parser.parse_args(argv)
    if args.command == "build":
        print(build(args.id))
    elif args.command == "validate":
        lesson = validate(args.manifest)
        print(f"Valid package: {lesson.id}")
    else:
        print(json.dumps(inspect(args.manifest), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
