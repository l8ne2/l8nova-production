"""Mix voiceover + optional background music with speech ducking and measured YouTube Shorts loudness (-14.0 LUFS, LRA 2.3, TP -2.0).

Usage:
  python scripts/audio-mix.py --voice voice.wav --out mix.wav [--music bgm.mp3] [--music-db -16] [--target-lufs -14] [--target-lra 2.3] [--target-tp -2.0]
"""
import argparse
import subprocess


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--music", default=None)
    ap.add_argument("--music-db", type=float, default=-16.0)
    ap.add_argument("--target-lufs", type=float, default=-14.0)
    ap.add_argument("--target-lra", type=float, default=2.3)
    ap.add_argument("--target-tp", type=float, default=-2.0)
    args = ap.parse_args()

    loud = f"loudnorm=I={args.target_lufs}:TP={args.target_tp}:LRA={args.target_lra}"
    if args.music:
        flt = (
            f"[1:a]volume={args.music_db}dB[bg];"
            f"[bg][0:a]sidechaincompress=threshold=0.025:ratio=5:attack=20:release=260[ducked];"
            f"[0:a][ducked]amix=inputs=2:duration=first:normalize=0,"
            f"acompressor=threshold=-20dB:ratio=2.5:attack=10:release=140,"
            f"{loud}[out]"
        )
        cmd = [
            "ffmpeg", "-y", "-i", args.voice, "-stream_loop", "-1", "-i", args.music,
            "-filter_complex", flt, "-map", "[out]", "-ar", "48000", "-ac", "2", args.out,
        ]
    else:
        cmd = [
            "ffmpeg", "-y", "-i", args.voice,
            "-af", f"acompressor=threshold=-20dB:ratio=2.5:attack=10:release=140,{loud}",
            "-ar", "48000", "-ac", "2", args.out,
        ]

    subprocess.run(cmd, check=True)
    print(f"Mixed audio ({args.target_lufs} LUFS | LRA {args.target_lra} | TP {args.target_tp}) -> {args.out}")


if __name__ == "__main__":
    main()
