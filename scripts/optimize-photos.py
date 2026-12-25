#!/usr/bin/env python3
"""
Batch media optimizer for the 1st Anniversary website (一周年).

Converts photos into stripped, web-optimized WebP files in `public/photos/`
and transcodes videos into WeChat/mobile-compatible H.264 faststart MP4 files
plus WebP poster frames in `public/videos/`, then prints a ready-to-paste JSON
snippet for `config.personal.json`.

Requirements:
  - Python 3.10+
  - Pillow (`pip install pillow`)
  - FFmpeg on PATH (only needed when processing video files)

Examples:
  python scripts/optimize-photos.py ./new-memories
  python scripts/optimize-photos.py img1.jpg img2.png clip.mov
  python scripts/optimize-photos.py ./trip --recursive --max-edge 1800 --quality 82
  python scripts/optimize-photos.py ./trip --dry-run
"""

from __future__ import annotations

import argparse
from datetime import datetime
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageOps

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
VIDEO_EXTENSIONS = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi"}

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PHOTOS_DIR = REPO_ROOT / "public" / "photos"
DEFAULT_VIDEOS_DIR = REPO_ROOT / "public" / "videos"


def configure_console_utf8() -> None:
    """Ensure Chinese filenames and JSON captions print cleanly on Windows consoles."""
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def format_size(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def next_numbered_index(directory: Path, pattern: re.Pattern[str]) -> int:
    """Find the next available 1-based numeric index in `directory` without overwriting."""
    if not directory.exists():
        return 1
    max_idx = 0
    for item in directory.iterdir():
        if not item.is_file():
            continue
        match = pattern.fullmatch(item.name)
        if match:
            max_idx = max(max_idx, int(match.group(1)))
    return max_idx + 1


def collect_inputs(paths: Iterable[str], recursive: bool) -> tuple[list[Path], list[Path]]:
    """Collect image and video files from the given file/directory paths."""
    images: list[Path] = []
    videos: list[Path] = []
    seen: set[Path] = set()

    def register(file_path: Path) -> None:
        resolved = file_path.resolve()
        if resolved in seen or not file_path.is_file():
            return
        ext = file_path.suffix.lower()
        if ext in IMAGE_EXTENSIONS:
            seen.add(resolved)
            images.append(file_path)
        elif ext in VIDEO_EXTENSIONS:
            seen.add(resolved)
            videos.append(file_path)

    for raw in paths:
        p = Path(raw)
        if not p.exists():
            print(f"[WARN] Path not found, skipping: {p}", file=sys.stderr)
            continue
        if p.is_file():
            register(p)
        elif p.is_dir():
            iterator = sorted(p.rglob("*") if recursive else p.iterdir())
            for child in iterator:
                if child.is_file():
                    register(child)

    return images, videos


def make_default_caption(source_path: Path) -> str:
    """Derive a tidy default caption from the source filename stem."""
    stem = source_path.stem.strip()
    stem = re.sub(r"[_\-]+", " ", stem).strip()
    return stem or "我们的瞬间"


def extract_media_date(source_path: Path, is_image: bool) -> str:
    """Extract YYYY-MM-DD from image EXIF DateTimeOriginal or fall back to file mtime."""
    if is_image:
        try:
            with Image.open(source_path) as im:
                exif = im.getexif()
                raw_dt = exif.get(36867) or exif.get(306)  # DateTimeOriginal / DateTime
                if isinstance(raw_dt, str):
                    m = re.match(r"(\d{4})[:\-](\d{2})[:\-](\d{2})", raw_dt.strip())
                    if m:
                        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
        except Exception:
            pass
    try:
        return datetime.fromtimestamp(source_path.stat().st_mtime).strftime("%Y-%m-%d")
    except Exception:
        return datetime.now().strftime("%Y-%m-%d")


def flatten_to_rgb(im: Image.Image) -> Image.Image:
    """Convert any image mode (including RGBA/LA/palette transparency) cleanly to RGB."""
    if im.mode == "RGB":
        return im
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGB", rgba.size, (255, 255, 255))
        bg.paste(rgba, mask=rgba.split()[-1])
        return bg
    return im.convert("RGB")


def save_clean_webp(im: Image.Image, out_path: Path, max_edge: int, quality: int) -> tuple[int, int]:
    """Resize if needed, strip all metadata (EXIF/GPS/XMP), and save as WebP."""
    im = flatten_to_rgb(im)
    w, h = im.size
    if max(w, h) > max_edge:
        scale = max_edge / float(max(w, h))
        im = im.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)

    # Copy pixels into a fresh Image to guarantee zero EXIF/GPS/ICC leftovers.
    clean = Image.new("RGB", im.size)
    clean.paste(im)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    clean.save(out_path, "WEBP", quality=quality, method=6)
    return clean.size


def optimize_photo(
    src_path: Path,
    dst_path: Path,
    max_edge: int,
    quality: int,
) -> dict[str, object]:
    orig_size = src_path.stat().st_size
    with Image.open(src_path) as im:
        im = ImageOps.exif_transpose(im)
        dims = save_clean_webp(im, dst_path, max_edge=max_edge, quality=quality)
    new_size = dst_path.stat().st_size
    return {
        "source": src_path,
        "output": dst_path,
        "width": dims[0],
        "height": dims[1],
        "orig_size": orig_size,
        "new_size": new_size,
    }


def probe_video_streams(video_path: Path) -> dict[str, object]:
    cmd = [
        "ffprobe",
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(video_path),
    ]
    out = subprocess.check_output(cmd, text=True)
    return json.loads(out)


def optimize_video(
    src_path: Path,
    dst_mp4: Path,
    dst_poster: Path,
    max_edge: int,
    crf: int,
    poster_time: float,
    poster_max_edge: int,
    poster_quality: int,
) -> dict[str, object]:
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg not found on PATH; cannot optimize video files.")

    orig_size = src_path.stat().st_size
    dst_mp4.parent.mkdir(parents=True, exist_ok=True)

    # Keep aspect ratio & even dimensions (-2) without upscaling.
    vf_scale = (
        f"scale='if(gte(iw,ih),min({max_edge},iw),-2)'"
        f":'if(gte(iw,ih),-2,min({max_edge},ih))'"
    )

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(src_path),
        "-vf",
        vf_scale,
        "-c:v",
        "libx264",
        "-profile:v",
        "main",
        "-level",
        "4.0",
        "-pix_fmt",
        "yuv420p",
        "-crf",
        str(crf),
        "-preset",
        "medium",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-map_metadata",
        "-1",
        str(dst_mp4),
    ]
    proc = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed for {src_path.name}:\n{proc.stderr[-600:]}")

    # Determine safe poster timestamp based on transcoded duration.
    width = height = 0
    duration = 0.0
    if shutil.which("ffprobe"):
        info = probe_video_streams(dst_mp4)
        duration = float(info.get("format", {}).get("duration") or 0.0)
        for stream in info.get("streams", []):
            if stream.get("codec_type") == "video":
                width = int(stream.get("width") or 0)
                height = int(stream.get("height") or 0)
                break

    seek_sec = poster_time
    if duration > 0 and seek_sec >= duration:
        seek_sec = max(0.0, duration * 0.25)

    with tempfile.TemporaryDirectory() as tmp_dir:
        raw_frame = Path(tmp_dir) / "poster.png"
        frame_cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            f"{seek_sec:.2f}",
            "-i",
            str(dst_mp4),
            "-frames:v",
            "1",
            str(raw_frame),
        ]
        subprocess.run(frame_cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        if not raw_frame.exists():
            # Fallback to very first frame if seek landed past keyframes.
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(dst_mp4), "-frames:v", "1", str(raw_frame)],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
        with Image.open(raw_frame) as poster_im:
            poster_dims = save_clean_webp(
                poster_im, dst_poster, max_edge=poster_max_edge, quality=poster_quality
            )

    return {
        "source": src_path,
        "output": dst_mp4,
        "poster": dst_poster,
        "width": width,
        "height": height,
        "duration": duration,
        "orig_size": orig_size,
        "new_size": dst_mp4.stat().st_size,
        "poster_size": dst_poster.stat().st_size,
        "poster_dims": poster_dims,
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Batch-optimize photos (WebP, EXIF stripped) and videos "
            "(WeChat-compatible H.264 faststart MP4 + WebP poster) for the anniversary site."
        )
    )
    parser.add_argument(
        "inputs",
        nargs="+",
        help="One or more photo/video files or directories containing them.",
    )
    parser.add_argument(
        "-r",
        "--recursive",
        action="store_true",
        help="Scan input directories recursively.",
    )
    parser.add_argument(
        "--out-photos",
        type=Path,
        default=DEFAULT_PHOTOS_DIR,
        help=f"Output folder for WebP photos (default: {DEFAULT_PHOTOS_DIR}).",
    )
    parser.add_argument(
        "--out-videos",
        type=Path,
        default=DEFAULT_VIDEOS_DIR,
        help=f"Output folder for MP4 videos & posters (default: {DEFAULT_VIDEOS_DIR}).",
    )
    parser.add_argument(
        "--start-photo-index",
        type=int,
        default=None,
        help="Starting number for photos (default: auto-detect next free number in out-photos).",
    )
    parser.add_argument(
        "--start-video-index",
        type=int,
        default=None,
        help="Starting number for videos (default: auto-detect next free number in out-videos).",
    )
    parser.add_argument(
        "--max-edge",
        type=int,
        default=1800,
        help="Maximum long edge in pixels for photos (default: 1800).",
    )
    parser.add_argument(
        "--quality",
        type=int,
        default=82,
        help="WebP quality 1-100 for photos and video posters (default: 82).",
    )
    parser.add_argument(
        "--video-max-edge",
        type=int,
        default=1280,
        help="Maximum long edge in pixels for videos (default: 1280).",
    )
    parser.add_argument(
        "--crf",
        type=int,
        default=24,
        help="FFmpeg H.264 CRF value; lower=higher quality, higher=smaller file (default: 24).",
    )
    parser.add_argument(
        "--poster-time",
        type=float,
        default=1.0,
        help="Timestamp in seconds to capture each video poster frame (default: 1.0).",
    )
    parser.add_argument(
        "--poster-max-edge",
        type=int,
        default=1200,
        help="Maximum long edge in pixels for video poster WebP (default: 1200).",
    )
    parser.add_argument(
        "--url-prefix-photos",
        default="/photos",
        help="Public URL prefix for photo JSON entries (default: /photos).",
    )
    parser.add_argument(
        "--url-prefix-videos",
        default="/videos",
        help="Public URL prefix for video JSON entries (default: /videos).",
    )
    parser.add_argument(
        "--date",
        default=None,
        help="Optional date string (e.g. 2027-01-01) for generated JSON entries (default: EXIF/mtime).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview planned output filenames and JSON without writing files.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    configure_console_utf8()
    args = parse_args(argv)

    images, videos = collect_inputs(args.inputs, recursive=args.recursive)
    if not images and not videos:
        print("No supported photo or video files found.", file=sys.stderr)
        return 1

    photo_idx = (
        args.start_photo_index
        if args.start_photo_index is not None
        else next_numbered_index(args.out_photos, re.compile(r"(\d+)\.webp", re.IGNORECASE))
    )
    video_idx = (
        args.start_video_index
        if args.start_video_index is not None
        else next_numbered_index(args.out_videos, re.compile(r"(\d+)\.mp4", re.IGNORECASE))
    )

    # config.personal.json stores both images and videos in the unified `photos` array.
    config_entries: list[dict[str, str]] = []

    if images:
        print(f"=== Photos ({len(images)}) -> {args.out_photos} ===")
        for src in images:
            out_name = f"{photo_idx:02d}.webp"
            dst = args.out_photos / out_name
            photo_idx += 1
            media_date = args.date or extract_media_date(src, is_image=True)
            if args.dry_run:
                print(f"[DRY-RUN] {src.name} -> {dst}")
            else:
                res = optimize_photo(src, dst, max_edge=args.max_edge, quality=args.quality)
                saving = (
                    (1.0 - res["new_size"] / res["orig_size"]) * 100.0
                    if res["orig_size"]
                    else 0.0
                )
                print(
                    f"[OK] {src.name} -> {out_name} "
                    f"({res['width']}x{res['height']}, "
                    f"{format_size(res['orig_size'])} -> {format_size(res['new_size'])}, "
                    f"{saving:+.1f}%)"
                )
            config_entries.append(
                {
                    "url": f"{args.url_prefix_photos.rstrip('/')}/{out_name}",
                    "type": "image",
                    "caption": make_default_caption(src),
                    "date": media_date,
                }
            )

    if videos:
        print(f"\n=== Videos ({len(videos)}) -> {args.out_videos} ===")
        for src in videos:
            stem = f"{video_idx:02d}"
            dst_mp4 = args.out_videos / f"{stem}.mp4"
            dst_poster = args.out_videos / f"{stem}-poster.webp"
            video_idx += 1
            media_date = args.date or extract_media_date(src, is_image=False)
            if args.dry_run:
                print(f"[DRY-RUN] {src.name} -> {dst_mp4} + {dst_poster.name}")
            else:
                res = optimize_video(
                    src_path=src,
                    dst_mp4=dst_mp4,
                    dst_poster=dst_poster,
                    max_edge=args.video_max_edge,
                    crf=args.crf,
                    poster_time=args.poster_time,
                    poster_max_edge=args.poster_max_edge,
                    poster_quality=args.quality,
                )
                saving = (
                    (1.0 - res["new_size"] / res["orig_size"]) * 100.0
                    if res["orig_size"]
                    else 0.0
                )
                pw, ph = res["poster_dims"]
                print(
                    f"[OK] {src.name} -> {stem}.mp4 "
                    f"({res['width']}x{res['height']}, {res['duration']:.1f}s, "
                    f"{format_size(res['orig_size'])} -> {format_size(res['new_size'])}, "
                    f"{saving:+.1f}%) + {stem}-poster.webp ({pw}x{ph}, {format_size(res['poster_size'])})"
                )
            config_entries.append(
                {
                    "url": f"{args.url_prefix_videos.rstrip('/')}/{stem}.mp4",
                    "type": "video",
                    "poster": f"{args.url_prefix_videos.rstrip('/')}/{stem}-poster.webp",
                    "caption": make_default_caption(src),
                    "date": media_date,
                }
            )

    print("\n=== Append these items to `photos` in config.personal.json ===")
    print(json.dumps(config_entries, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
