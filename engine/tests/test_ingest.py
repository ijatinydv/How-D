import subprocess

import pytest

from howd.ingest import IngestError, normalize, samples


def make_video(path, duration=2, rate=24, audio=False, variable=False):
    command = [
        "ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
        f"testsrc2=size=64x48:rate={rate}:duration={duration}",
    ]
    if audio:
        command += ["-f", "lavfi", "-i", f"sine=frequency=440:duration={duration}"]
    if variable:
        command += ["-vf", "setpts=N/(15*TB)+mod(N\\,2)/(60*TB)", "-fps_mode", "vfr"]
    command += ["-c:v", "libx264", "-pix_fmt", "yuv420p"]
    if audio:
        command += ["-c:a", "aac", "-shortest"]
    command += [str(path)]
    subprocess.run(command, check=True, capture_output=True)


def test_twenty_seconds_yields_100_timestamped_bgr_samples(tmp_path):
    source = tmp_path / "silent.mp4"
    output = tmp_path / "normalized.mp4"
    make_video(source, duration=20)
    info = normalize(source, output)
    frames = list(samples(output))
    assert (info.width, info.height, info.duration_ms) == (64, 48, 20000)
    assert [time for time, _ in frames] == list(range(0, 20000, 200))
    assert all(frame.shape == (48, 64, 3) and frame.dtype.name == "uint8" for _, frame in frames)


def test_variable_rate_and_audio_normalize(tmp_path):
    source = tmp_path / "variable.mp4"
    output = tmp_path / "normalized.mp4"
    make_video(source, duration=3, audio=True, variable=True)
    info = normalize(source, output)
    times = [time for time, _ in samples(output)]
    assert info.duration_ms > 2000
    assert times == list(range(0, len(times) * 200, 200))


def test_corrupt_and_unsupported_inputs_fail_clearly(tmp_path):
    bad = tmp_path / "bad.mp4"
    bad.write_bytes(b"not a video")
    with pytest.raises(IngestError, match="probe|video|corrupt"):
        normalize(bad, tmp_path / "out.mp4")
    with pytest.raises(IngestError, match="not found"):
        normalize(tmp_path / "missing.mp4", tmp_path / "out.mp4")
    with pytest.raises(IngestError, match="normalized|probe"):
        list(samples(bad))


def test_duration_limit(tmp_path):
    source = tmp_path / "long.mp4"
    make_video(source, duration=121, rate=1)
    with pytest.raises(IngestError, match="120 seconds"):
        normalize(source, tmp_path / "out.mp4")
