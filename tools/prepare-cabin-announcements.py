"""Render original cabin announcements using Kokoro on CPU.

Install kokoro==0.9.4, misaki[zh]==0.9.4, NumPy and the spaCy English model
en_core_web_sm 3.8.0. FFmpeg must be on PATH. The pretrained voice models
are downloaded by Kokoro. Nothing runs in the browser.
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
import torch
from kokoro import KPipeline

ROOT = Path(__file__).resolve().parents[1]
ZH_REPO = "hexgrad/Kokoro-82M-v1.1-zh"
EN_REPO = "hexgrad/Kokoro-82M"
ZH_VOICE = "zf_094"
EN_VOICE = "af_heart"
RATE = 24000

# Misaki's phoneme overrides preserve the two syllables in each place name.
XIAMEN = "[Xiamen](/ʃjˈɑmən/)"
GAOQI = "[Gaoqi](/ɡˈaʊtʃi/)"
XINGLIN = "[Xinglin](/ʃˈɪŋlɪn/)"
AIRPORT = f"{XIAMEN} {GAOQI} International Airport"

ANNOUNCEMENTS = {
    "pa-descent": (
        "下降准备",
        ("各位旅客，我们开始下降，准备在厦门高崎国际机场着陆。", "请您回到座位，扣好安全带。"),
        (f"We've started our descent into {AIRPORT}.", "Please return to your seat and fasten your seat belt."),
    ),
    "pa-city": (
        "杏林湾观景",
        ("各位旅客，我们正经过杏林湾。", "从左侧舷窗，可以看到海湾对面的厦门本岛。"),
        (f"We're passing {XINGLIN} Bay.", f"On your left, you can see {XIAMEN} Island across the bay."),
    ),
    "pa-landing": (
        "着陆准备",
        ("各位旅客，我们即将着陆。", "请扣好安全带，收起小桌板，将椅背恢复到直立位置。"),
        ("We'll be landing shortly.", "Please fasten your seat belt, stow your tray table, and return your seat back to its upright position."),
    ),
    "pa-landing-short": (
        "着陆准备",
        ("各位旅客，请扣好安全带。",),
        ("Please fasten your seat belt for landing.",),
    ),
    "pa-taxi": (
        "滑行安全提示",
        ("飞机仍在滑行。", "请保持就座，扣好安全带。"),
        ("We're still taxiing.", "Please remain seated with your seat belt fastened."),
    ),
    "pa-welcome": (
        "欢迎抵达厦门",
        ("各位旅客，欢迎抵达厦门高崎国际机场。", "感谢您乘坐厦门航空，祝您旅途愉快。"),
        (f"Welcome to {AIRPORT}.", f"Thank you for flying with {XIAMEN} Air."),
    ),
    "pa-welcome-neutral": (
        "欢迎抵达厦门",
        ("各位旅客，欢迎抵达厦门高崎国际机场。", "感谢您的乘坐，祝您旅途愉快。"),
        (f"Welcome to {AIRPORT}.", "Thank you for flying with us. Enjoy your stay."),
    ),
}


def silence(seconds):
    return np.zeros(round(seconds * RATE), dtype=np.float32)


def cabin_chime():
    audio = silence(1.09)
    for start, frequency in [(.06, 659.25), (.39, 523.25)]:
        t = np.arange(round(.57 * RATE)) / RATE
        tone = np.sin(2 * np.pi * frequency * t) + .11 * np.sin(4 * np.pi * frequency * t)
        envelope = (1 - np.exp(-t / .011)) * np.exp(-t / .115) * np.minimum(1, (.57 - t) / .04)
        first = round(start * RATE)
        audio[first:first + len(t)] += .094 * tone * envelope
    return audio


def read_sentences(pipeline, sentences, voice, speed):
    lines = []
    for index, sentence in enumerate(sentences):
        rate = speed if index == 0 else speed + .015
        result = list(pipeline(sentence, voice=voice, speed=rate))
        samples = np.concatenate([r.audio.numpy() for r in result])
        active = np.flatnonzero(np.abs(samples) > .005)
        if not len(active):
            raise ValueError(f"Empty speech: {sentence}")
        samples = samples[max(0, active[0] - RATE // 25):active[-1] + RATE // 12]
        voiced = samples[np.abs(samples) > .025]
        samples = samples * (.115 / np.sqrt(np.mean(voiced ** 2)))
        if index:
            lines.append(silence(.27))
        lines.append(samples)
        print(voice, ' '.join(r.phonemes for r in result), flush=True)
    return np.concatenate(lines)


def save(audio, path, title):
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
        "-af", "highpass=f=155,equalizer=f=1900:t=q:w=1.15:g=1.4,lowpass=f=5400,"
               "acompressor=threshold=0.11:ratio=2:attack=16:release=145:knee=2.2,"
               "loudnorm=I=-18:TP=-2:LRA=7",
        "-ar", "32000", "-c:a", "libmp3lame", "-b:a", "80k", "-metadata", f"title={title}", str(path),
    ], input=audio.astype("<f4").tobytes(), check=True)


def render(out, preview, manifest, zh_voice, en_voice):
    torch.set_num_threads(4)
    mandarin = KPipeline(lang_code="z", repo_id=ZH_REPO, device="cpu")
    english = KPipeline(lang_code="a", repo_id=EN_REPO, device="cpu")
    out.mkdir(parents=True, exist_ok=True)
    if preview:
        preview.mkdir(parents=True, exist_ok=True)
    durations = {}
    for key, (title, zh, en) in ANNOUNCEMENTS.items():
        zh_audio = read_sentences(mandarin, zh, zh_voice, .975 if key == "pa-landing-short" else .94)
        en_audio = read_sentences(english, en, en_voice, .99 if key == "pa-landing-short" else .955)
        chime, pause, tail = cabin_chime(), silence(.76), silence(.16)
        programme = np.concatenate([chime, zh_audio, pause, en_audio, tail])
        save(programme, out / f"{key}.mp3", title)
        durations[key] = round(len(programme) / RATE, 3)
        print(key, durations[key], 'ZH starts', len(chime)/RATE,
              'EN starts', (len(chime)+len(zh_audio)+len(pause))/RATE, flush=True)
        if preview and key in {"pa-landing-short", "pa-welcome"}:
            for lang, audio in (("zh", zh_audio), ("en", en_audio)):
                save(np.concatenate([silence(.075), audio, tail]), preview / f"{key}-{lang}.mp3", title)
    if manifest:
        manifest.write_text(json.dumps(durations, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "public/audio")
    parser.add_argument("--preview", type=Path)
    parser.add_argument("--manifest", type=Path, default=ROOT / "src/cabin-announcement-durations.json")
    parser.add_argument("--zh-voice", default=ZH_VOICE)
    parser.add_argument("--en-voice", default=EN_VOICE)
    args = parser.parse_args()
    render(args.out, args.preview, args.manifest, args.zh_voice, args.en_voice)
