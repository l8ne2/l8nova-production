"""Align a French (or multilingual) voiceover to word-level timestamps and generate 1-word ASS subtitles at 70% height.

Usage:
  python scripts/audio-align.py <voiceover.wav|mp3> <out_dir> [--lang fr] [--model small] [--max-words 1]
"""
import argparse
import json
import os


def fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = sec % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def write_ass(words, out_ass: str, max_words_per_line: int = 1, margin_v: int = 576):
    # 70% down from top on 1080x1920 => 30% up from bottom => MarginV = 576
    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: L8nova,Arial Black,84,&H00FFFFFF,&H0000D7FF,&H00121018,&H80000000,-1,0,0,0,100,100,1,0,1,7,2,2,80,80,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = []
    for i in range(0, len(words), max_words_per_line):
        chunk = words[i : i + max_words_per_line]
        t0 = chunk[0]["start"]
        t1 = chunk[-1]["end"]
        # Hard swap right up to next word if gap is tiny
        if i + max_words_per_line < len(words):
            nxt = words[i + max_words_per_line]["start"]
            if 0 < nxt - t1 < 0.12:
                t1 = nxt
        text = " ".join(w["word"].strip() for w in chunk).replace("{", "(").replace("}", ")")
        if not text:
            continue
        lines.append(f"Dialogue: 0,{fmt_ass_time(t0)},{fmt_ass_time(t1)},L8nova,,0,0,0,,{text}")
    with open(out_ass, "w", encoding="utf-8") as f:
        f.write(header + "\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("out_dir")
    ap.add_argument("--lang", default="fr")
    ap.add_argument("--model", default="small")
    ap.add_argument("--max-words", type=int, default=1)
    ap.add_argument("--margin-v", type=int, default=576)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    from faster_whisper import WhisperModel

    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, info = model.transcribe(args.audio, language=args.lang, word_timestamps=True)
    words = []
    for seg in segments:
        for w in seg.words or []:
            txt = w.word.strip()
            if txt:
                words.append({"word": txt, "start": round(w.start, 3), "end": round(w.end, 3)})

    out_json = os.path.join(args.out_dir, "words.json")
    out_ass = os.path.join(args.out_dir, "subtitles.ass")
    dur = float(info.duration)
    wps = round(len(words) / dur, 2) if dur > 0 else 0.0
    speech_start = words[0]["start"] if words else 0.0
    speech_end_gap = round(dur - words[-1]["end"], 2) if words else dur

    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(
            {
                "language": info.language,
                "duration": round(dur, 3),
                "word_count": len(words),
                "wps": wps,
                "speech_start": speech_start,
                "speech_end_gap": speech_end_gap,
                "words": words,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    write_ass(words, out_ass, max_words_per_line=args.max_words, margin_v=args.margin_v)
    print(
        f"Aligned {len(words)} words ({wps} w/s | start={speech_start:.2f}s | tail={speech_end_gap:.2f}s) "
        f"-> {out_json} & {out_ass}"
    )


if __name__ == "__main__":
    main()
