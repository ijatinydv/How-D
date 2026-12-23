"""Regenerate the two CC BY 3.0 demonstration indexes from pinned Commons files."""
import argparse
import hashlib
import json
from urllib.request import urlopen

from howd.full_index import analyze
from howd.package import ROOT

# David Revoy, CC BY 3.0. Attribution and original links in extension/credits.html.
CLIPS = {
    "93lMLEuxSLk": ("e/ee/Speedpainting_timelapse_Krita_2.8.webm",
                    "495b7143508d39ad223c14080baa113ead154321a4f5434fb5e83e8d13a7e17b"),
    "kgTkfebleCE": ("e/ea/Krita_tech_demo_-_Transform_tool.webm",
                    "7bd25353874b184195ae1f2963967991896549460fb91ae980d6d572948f9204"),
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--fetch-commons", action="store_true")
    args = parser.parse_args()
    cache = ROOT / ".cache"
    cache.mkdir(exist_ok=True)
    catalog = {}
    for video_id, (name, digest) in CLIPS.items():
        file = cache / name.split("/")[-1]
        if not file.exists() and args.fetch_commons:
            with urlopen("https://upload.wikimedia.org/wikipedia/commons/"+name, timeout=45) as response:
                with file.open("xb") as output:
                    while chunk := response.read(256*1024):
                        output.write(chunk)
        with file.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError("Unexpected source version. Check matching cuts.")
        data = catalog[video_id] = analyze(file, "screen")
        print(video_id, data["durationMs"], len(data["events"]), len(json.dumps(data,separators=(",",":"))))
    (ROOT / "extension/catalog.json").write_bytes(json.dumps(catalog,separators=(",",":")).encode()+b"\n")


if __name__ == "__main__":
    main()
