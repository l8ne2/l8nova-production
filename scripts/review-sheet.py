#!/usr/bin/env python3
"""L8NOVA v4.1 — Planche contact 1 fps + QA mesurée (100% gratuit, local).

Usage :
  python scripts/review-sheet.py "../../05_OUTPUT/chariot_final.mp4"
  python scripts/review-sheet.py "../../06_TEMP/chariot_raw.mp4" --out "../../06_TEMP/chariot_review"
  python scripts/review-sheet.py "../../05_OUTPUT/chariot_final.mp4" --cols 9 --skip-audio

Produit :
  - sheet.jpg          : planche contact 1 frame/seconde (avec label 0s, 1s, 2s...)
  - review_report.json : métriques mesurées (HSV, plans figés, audio LUFS/TP, durée, FPS)
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
from pathlib import Path

import cv2
import numpy as np


def measure_audio_loudnorm(video_path: Path) -> dict | None:
    """Mesure LUFS intégré et True Peak via ffmpeg loudnorm (gratuit, local)."""
    cmd = [
        "ffmpeg", "-hide_banner", "-nostats",
        "-i", str(video_path),
        "-map", "0:a:0",
        "-af", "loudnorm=I=-14:TP=-1.0:LRA=7:print_format=json",
        "-f", "null", "-",
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    except FileNotFoundError:
        return None
    stderr = proc.stderr or ""
    m = re.search(r"\{\s*\"input_i\".*?\}", stderr, flags=re.S)
    if not m:
        return None
    try:
        data = json.loads(m.group(0))
        lufs = float(data["input_i"])
        tp = float(data["input_tp"])
        lra = float(data["input_lra"])
        return {
            "lufs_i": round(lufs, 2),
            "true_peak_dbtp": round(tp, 2),
            "lra_lu": round(lra, 2),
            "lufs_ok": -15.5 <= lufs <= -12.5,
            "tp_ok": tp <= -1.0,
        }
    except (KeyError, ValueError, json.JSONDecodeError):
        return None


def make_grid(items: list[tuple[str, np.ndarray]], out_path: Path, cols: int = 9) -> None:
    cols = max(1, min(cols, len(items)))
    h, w = items[0][1].shape[:2]
    rows = (len(items) + cols - 1) // cols
    canvas = np.full((rows * (h + 6) + 6, cols * (w + 6) + 6, 3), (38, 22, 18), dtype=np.uint8)
    for i, (label, img) in enumerate(items):
        x = 6 + (i % cols) * (w + 6)
        y = 6 + (i // cols) * (h + 6)
        cell = canvas[y : y + h, x : x + w]
        cell[:] = img
        for thickness, color in ((4, (0, 0, 0)), (1, (255, 255, 255))):
            cv2.putText(cell, label, (8, 26), cv2.FONT_HERSHEY_SIMPLEX, 0.68, color, thickness, cv2.LINE_AA)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(out_path), canvas, [cv2.IMWRITE_JPEG_QUALITY, 94]):
        raise OSError(f"Impossible d'écrire {out_path}")


def main() -> int:
    ap = argparse.ArgumentParser(description="Planche contact 1 fps + QA mesurée pour L8NOVA v4")
    ap.add_argument("video", type=Path, help="Chemin du MP4 à analyser")
    ap.add_argument("--out", type=Path, default=None, help="Dossier de sortie (défaut: à côté de la vidéo)")
    ap.add_argument("--cols", type=int, default=9, help="Colonnes dans sheet.jpg (défaut: 9)")
    ap.add_argument("--skip-audio", action="store_true", help="Ne pas mesurer LUFS/TP audio")
    ap.add_argument("--dark-threshold", type=float, default=70.0, help="Seuil luminosité V moyenne (0-255)")
    ap.add_argument("--static-threshold", type=float, default=2.2, help="Seuil diff pixel 1s->1s (plan figé)")
    args = ap.parse_args()

    video = args.video.resolve()
    if not video.exists():
        raise FileNotFoundError(f"Vidéo introuvable : {video}")
    out_dir = args.out.resolve() if args.out else video.parent
    out_dir.mkdir(parents=True, exist_ok=True)

    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise ValueError(f"Impossible d'ouvrir {video}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(round(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration = total_frames / fps if fps > 0 else 0.0

    thumbs: list[tuple[str, np.ndarray]] = []
    per_sec: list[dict] = []
    prev_small: np.ndarray | None = None
    dark_secs: list[int] = []
    static_secs: list[int] = []

    frame_idx = 0
    sec_idx = 0
    try:
        while cap.grab():
            if frame_idx == round(sec_idx * fps):
                ok, frame = cap.retrieve()
                if not ok:
                    break
                small = cv2.resize(frame, (216, 384), interpolation=cv2.INTER_AREA)
                hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
                mean_s = float(np.mean(hsv[:, :, 1]))
                mean_v = float(np.mean(hsv[:, :, 2]))
                diff = float(np.mean(np.abs(small.astype(np.float32) - prev_small.astype(np.float32)))) if prev_small is not None else 99.0
                prev_small = small

                flags = []
                if mean_v < args.dark_threshold:
                    dark_secs.append(sec_idx)
                    flags.append("DARK")
                if sec_idx > 0 and diff < args.static_threshold:
                    static_secs.append(sec_idx)
                    flags.append("STATIC")

                label = f"{sec_idx}s" + (" !" if flags else "")
                thumbs.append((label, small))
                per_sec.append({
                    "sec": sec_idx,
                    "sat_mean": round(mean_s, 1),
                    "val_mean": round(mean_v, 1),
                    "diff_prev": None if sec_idx == 0 else round(diff, 2),
                    "flags": flags,
                })
                sec_idx += 1
            frame_idx += 1
    finally:
        cap.release()

    if not thumbs:
        raise RuntimeError("Aucune frame décodée.")

    sheet_path = out_dir / f"{video.stem}_sheet.jpg"
    make_grid(thumbs, sheet_path, cols=args.cols)

    avg_v = float(np.mean([r["val_mean"] for r in per_sec]))
    avg_s = float(np.mean([r["sat_mean"] for r in per_sec]))
    audio = None if args.skip_audio else measure_audio_loudnorm(video)

    report = {
        "video": str(video),
        "width": width,
        "height": height,
        "fps": round(fps, 3),
        "frames": total_frames,
        "duration_s": round(duration, 2),
        "samples_1fps": len(thumbs),
        "mean_brightness_v": round(avg_v, 1),
        "mean_saturation_s": round(avg_s, 1),
        "dark_seconds": dark_secs,
        "static_seconds": static_secs,
        "audio": audio,
        "sheet_path": str(sheet_path),
        "per_second": per_sec,
    }
    report_path = out_dir / f"{video.stem}_review.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Résumé lisible dans PowerShell
    print(f"Video    : {width}x{height} | {fps:g} fps | {duration:.2f}s ({total_frames} frames)")
    print(f"Couleur  : V={avg_v:.1f} (cible 130-170) | S={avg_s:.1f} (cible 95-130)")
    print(f"Sombres  : {'PASS (0s)' if not dark_secs else f'WARN {dark_secs}'}")
    print(f"Figes    : {'PASS (0s)' if not static_secs else f'WARN {static_secs}'}")
    if audio:
        a_status = "PASS" if (audio["lufs_ok"] and audio["tp_ok"]) else "WARN"
        print(f"Audio    : {a_status} | {audio['lufs_i']} LUFS-I (cible -14.0) | {audio['true_peak_dbtp']} dBTP (<= -1.0) | LRA {audio['lra_lu']}")
    elif not args.skip_audio:
        print("Audio    : SKIP (aucun flux audio détecté ou ffmpeg absent)")
    print(f"Sheet    : {sheet_path}")
    print(f"Rapport  : {report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
