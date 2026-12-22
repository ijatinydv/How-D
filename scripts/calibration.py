"""Generate and check the owned, synthetic fixed-canvas calibration clip."""
from pathlib import Path
import subprocess

import cv2

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "fixtures/recordings/calibration.mp4"


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    filters = [
        "drawbox=x=180:y=220:w=80:h=40:color=black:t=fill:enable='gte(t,3)'",
        "drawbox=x=640:y=360:w=20:h=20:color=red:t=fill:enable='between(t,8,8.12)'",
        "drawbox=x=980:y=420:w=80:h=40:color=black:t=fill:enable='gte(t,14)'",
    ]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                    "color=white:s=1280x720:r=30:d=20", "-vf", ",".join(filters),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", str(OUT)], check=True)
    cap = cv2.VideoCapture(str(OUT))
    for ms in (0, 3200, 8000, 8400, 14200, 19800):
        cap.set(cv2.CAP_PROP_POS_MSEC, ms)
        ok, frame = cap.read()
        assert ok and frame.shape[:2] == (720, 1280)
        assert (frame[240, 200, 0] < 100) == (ms >= 3000)
        assert (frame[370, 650, 0] < 100) == (ms == 8000)
        assert (frame[440, 1000, 0] < 100) == (ms >= 14000)
    cap.release()


if __name__ == "__main__":
    main()
