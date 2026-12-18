"""Automated pre-publish video QA for L8nova v2 (thresholds from Cartoon_Shorts_Research.pdf & System.pdf).

Usage:
  python scripts/qa-check.py <video.mp4> <out_dir> [--words words.json]
"""
import argparse
import json
import os
import re
import subprocess
import numpy as np
from PIL import Image, ImageDraw


def check(label: str, ok: bool, detail: str) -> str:
    return f"[{'PASS' if ok else 'WARN'}] {label}: {detail}"


def rgb_to_hsv_means(frames: np.ndarray):
    # frames: (N, H, W, 3) uint8
    sample = frames[:: max(1, len(frames) // 60)].astype(np.float32) / 255.0
    cmax = sample.max(axis=-1)
    cmin = sample.min(axis=-1)
    delta = cmax - cmin
    sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)
    return float(cmax.mean() * 255.0), float(sat.mean() * 255.0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("out_dir")
    ap.add_argument("--words", default=None, help="Optional path to words.json from audio-align.py")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    run = lambda *a: subprocess.run(a, capture_output=True, text=True)
    R = []

    pr = json.loads(
        run(
            "ffprobe", "-v", "error",
            "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,sample_rate,channels:format=duration",
            "-of", "json", args.video,
        ).stdout
    )
    v = next(s for s in pr["streams"] if s["codec_type"] == "video")
    au = [s for s in pr["streams"] if s["codec_type"] == "audio"]
    dur = float(pr["format"]["duration"])
    R.append(
        f"SPECS {v['width']}x{v['height']} {v['r_frame_rate']} fps, {v.get('nb_frames')} frames, {dur:.3f} s; audio: "
        + (", ".join(f"{s['codec_name']} {s['sample_rate']} Hz {s['channels']}ch" for s in au) if au else "NONE")
    )
    R.append(check("DURATION (55-66 s)", 55.0 <= dur <= 66.0, f"{dur:.2f} s"))

    if au:
        e = run("ffmpeg", "-i", args.video, "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-").stderr
        tail = e[e.rfind("Summary:") :]
        m_i = re.search(r"I:\s*(-?[0-9.]+)\s*LUFS", tail)
        m_lra = re.search(r"LRA:\s*(-?[0-9.]+)\s*LU", tail)
        m_pk = re.search(r"Peak:\s*(-?[0-9.]+)\s*dBFS", tail)
        if m_i and m_lra and m_pk:
            lufs, lra, pk = float(m_i.group(1)), float(m_lra.group(1)), float(m_pk.group(1))
            R.append(check("LOUDNESS (-15 to -14 LUFS)", -15.0 <= lufs <= -14.0, f"{lufs:.1f} LUFS"))
            R.append(check("LRA (<= 3.0 LU)", lra <= 3.0, f"{lra:.1f} LU"))
            R.append(check("TRUE PEAK (<= -1.0 dBTP)", pk <= -1.0, f"{pk:.1f} dBTP"))
        else:
            R.append("LOUDNESS parse failed")

    # Decode low-res RGB for motion, framing changes, brightness/saturation & contact sheets
    W, H = 180, 320
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", args.video, "-vf", f"scale={W}:{H}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        capture_output=True,
    ).stdout
    F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    n = len(F)
    fps = 30.0
    if "/" in v["r_frame_rate"]:
        num, den = v["r_frame_rate"].split("/")
        fps = float(num) / max(1.0, float(den))

    f32 = F.astype(np.float32) / 255.0
    luma = f32 @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    L = luma.reshape(n, -1)
    diff = np.abs(np.diff(F.astype(np.int16), axis=0)).mean(axis=(1, 2, 3))
    med = np.array([np.median(diff[max(0, i - 8) : i + 9]) for i in range(len(diff))])
    pops = [i + 1 for i in range(len(diff)) if diff[i] > 3 * med[i] + 1.0]
    black = [i for i in range(n) if L[i].mean() < 0.04]
    white = [i for i in range(n) if L[i].mean() > 0.93]
    frozen, run_start = [], None
    for i in range(len(diff)):
        if diff[i] < 0.02:
            run_start = i if run_start is None else run_start
        else:
            if run_start is not None and i - run_start >= 12:
                frozen.append((run_start, i))
            run_start = None
    if run_start is not None and len(diff) - run_start >= 12:
        frozen.append((run_start, len(diff)))

    bright_mean, sat_mean = rgb_to_hsv_means(F)
    R.append(check("BRIGHTNESS HSV (130-170)", 130.0 <= bright_mean <= 170.0, f"{bright_mean:.1f}/255"))
    R.append(check("SATURATION HSV (95-130)", 95.0 <= sat_mean <= 130.0, f"{sat_mean:.1f}/255"))
    R.append(check("FROZEN (>=12f)", len(frozen) == 0, f"{frozen[:10]}"))

    # Estimate framing changes by comparing frames 0.2 s apart (same method as tools/cuts.py)
    step = max(1, int(round(fps * 0.2)))
    if n > step * 2:
        sdiff = np.abs(F[step:].astype(np.int16) - F[:-step].astype(np.int16)).mean(axis=(1, 2, 3))
        thr = max(14.0, float(np.median(sdiff) * 2.1))
        changes = []
        last = -step
        for idx, val in enumerate(sdiff):
            if val > thr and idx - last >= int(round(fps * 0.6)):
                changes.append(idx / fps)
                last = idx
        cuts_per_min = (len(changes) / max(dur, 1.0)) * 60.0
        gaps = np.diff([0.0] + changes + [dur])
        med_shot = float(np.median(gaps))
        max_shot = float(gaps.max())
        R.append(check("FRAMINGS/MIN (20-28)", 20.0 <= cuts_per_min <= 28.0, f"{cuts_per_min:.1f} ({len(changes)} changes)"))
        R.append(check("MEDIAN FRAMING (1.8-2.5 s)", 1.8 <= med_shot <= 2.5, f"{med_shot:.2f} s"))
        R.append(check("MAX FRAMING (<= 6.0 s)", max_shot <= 6.0, f"{max_shot:.2f} s"))

    if args.words and os.path.exists(args.words):
        wd = json.loads(open(args.words, encoding="utf-8").read())
        ws = wd.get("words", [])
        if ws:
            w_dur = float(wd.get("duration", dur))
            wps = len(ws) / max(w_dur, 0.1)
            start = float(ws[0]["start"])
            tail_gap = dur - float(ws[-1]["end"])
            R.append(check("SPEECH RATE (3.6-3.8 w/s)", 3.6 <= wps <= 3.8, f"{wps:.2f} w/s ({len(ws)} words)"))
            R.append(check("SPEECH START (<= 0.10 s)", start <= 0.10, f"{start:.2f} s"))
            R.append(check("END GAP (0.4-1.0 s)", 0.4 <= tail_gap <= 1.0, f"{tail_gap:.2f} s"))

    R.append(f"FRAMES {n}; black {black[:10]}; white {white[:10]}; pops {pops[:15]}")
    R.append(f"MOTION mean diff {diff.mean():.2f}; held (<0.3) {int((diff < 0.3).sum())}/{n}")

    # Contact sheets (60 frames each)
    cw, ch, cols = 108, 192, 10
    for k in range(0, n, 60):
        chunk = min(60, n - k)
        r_cnt = (chunk + cols - 1) // cols
        S = Image.new("RGB", (cw * cols, ch * r_cnt), "black")
        d = ImageDraw.Draw(S)
        for j in range(chunk):
            x, y = (j % cols) * cw, (j // cols) * ch
            S.paste(Image.fromarray(F[k + j]).resize((cw, ch)), (x, y))
            d.rectangle([x, y, x + 34, y + 12], fill="black")
            d.text((x + 2, y + 1), str(k + j), fill="yellow")
        S.save(os.path.join(args.out_dir, f"sheet_{k:04d}.jpg"), quality=88)

    report_path = os.path.join(args.out_dir, "qa_report.txt")
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("\n".join(R) + "\n")
    print("\n".join(R))


if __name__ == "__main__":
    main()
