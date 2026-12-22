"""Regenerate the browser contract from the Python source of truth."""

import json
import subprocess
from pathlib import Path

from howd.contracts import Lesson


ROOT = Path(__file__).resolve().parents[1]
SCHEMA = ROOT / "contracts/lesson.v1.schema.json"
TYPES = ROOT / "web/src/lesson/types.ts"


def main() -> None:
    SCHEMA.parent.mkdir(parents=True, exist_ok=True)
    TYPES.parent.mkdir(parents=True, exist_ok=True)
    schema = Lesson.model_json_schema()
    schema["$schema"] = "https://json-schema.org/draft/2020-12/schema"
    # The TS generator does not infer element types from homogeneous prefixItems.
    for rect in (schema["properties"]["canvas"], schema["$defs"]["Event"]["properties"]["crop"]["anyOf"][0]):
        rect.pop("prefixItems")
        rect["items"] = {"type": "number"}
    SCHEMA.write_text(json.dumps(schema, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    cli = ROOT / "web/node_modules/json-schema-to-typescript/dist/src/cli.js"
    subprocess.run(["node", str(cli), "--input", str(SCHEMA), "--output", str(TYPES)], check=True)


if __name__ == "__main__":
    main()
