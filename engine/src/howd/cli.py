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
    builder.add_argument("--unreviewed", action="store_true", help="Ignore all author overrides")
    suggest = commands.add_parser("suggest", help="Request local review suggestions for approved art crops")
    suggest.add_argument("manifest", type=Path)
    suggest.add_argument("--max-calls", type=int, choices=range(13), default=0)
    for name in ("validate", "inspect"):
        command = commands.add_parser(name)
        command.add_argument("manifest", type=Path)
    args = parser.parse_args(argv)
    if args.command == "build":
        print(build(args.id, unreviewed=args.unreviewed))
    elif args.command == "suggest":
        from .explain.review import review
        print(json.dumps(review(args.manifest, args.max_calls)))
    elif args.command == "validate":
        lesson = validate(args.manifest)
        print(f"Valid package: {lesson.id}")
    else:
        print(json.dumps(inspect(args.manifest), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
