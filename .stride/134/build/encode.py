"""Turns the raw takes into the page's clips and posters: python encode.py <desktop raw dir> <phone raw dir>, FFMPEG set."""

import os
import subprocess
import sys
from pathlib import Path

ffmpeg = os.environ["FFMPEG"]
media = Path(__file__).resolve().parent.parent / "media"
media.mkdir(exist_ok=True)
for stale in media.glob("*"):
    stale.unlink()

# Seconds kept from each take; a second range drops a stretch in between, such as a page that sat loading.
desktop = {
    "devices": [(0.8, 13.0)],
    "secret": [(0.8, 12.4)],
    "cards": [(0.8, 13.9)],
    "subagent": [(0.8, 15.8)],
    "quote": [(0.8, 11.3)],
    "automation": [(0.8, 9.0), (13.2, 18.6)],
    "provider": [(0.8, 21.0)],
    "extension": [(0.8, 13.9)],
    "mention": [(0.8, 9.3)],
    "card": [(0.8, 7.7)],
}
phone = ["connect", "conversation", "cards", "secret", "devices"]


def encode(source, name, ranges, size):
    keep = "+".join(f"between(t,{start},{end})" for start, end in ranges)
    subprocess.run(
        [ffmpeg, "-y", "-nostdin", "-loglevel", "error", "-i", str(source), "-an",
         "-vf", f"select='{keep}',setpts=N/FRAME_RATE/TB,{size},format=yuv420p",
         "-r", "60", "-c:v", "libx264", "-preset", "slow", "-crf", "29", "-movflags", "+faststart", str(media / f"{name}.mp4")],
        check=True,
    )
    subprocess.run([ffmpeg, "-y", "-nostdin", "-loglevel", "error", "-i", str(media / f"{name}.mp4"), "-frames:v", "1", str(media / f"{name}.png")], check=True)


for name, ranges in desktop.items():
    # The crop removes the window's border.
    encode(Path(sys.argv[1]) / f"{name}.mp4", f"desktop-{name}", ranges, "crop=1644:1138:3:3,scale=1320:-2")
for name in phone:
    encode(Path(sys.argv[2]) / f"{name}.mp4", f"phone-{name}", [(0.0, 60.0)], "scale=540:-2:out_range=tv")
for item in sorted(media.glob("*.mp4")):
    print(item.name, f"{item.stat().st_size / 1024:.0f} KB")
