"""Render the two XM-015 original cabin pieces. Requires NumPy and FFmpeg."""

import argparse
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import urlopen

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "public/audio"
PIANO = ("https://raw.githubusercontent.com/sfzinstruments/SalamanderGrandPiano/"
         "3382bf9496bba2486f5ab0de55a264d1dfc38404")
GUITAR = ("https://raw.githubusercontent.com/facebookincubator/Meta-open-sound/"
          "514c926efecdb3c7812bf00eedf8e5c8d61dd681/systems/instruments/meta-steel-guitar/ogg")
NOTES = ("C", "Cs", "D", "Ds", "E", "F", "Fs", "G", "Gs", "A", "As", "B")
STRINGS = [(40, "LowE"), (45, "A"), (50, "D"), (55, "G"), (59, "B"), (64, "HighE")]

# Each melody row is one bar. Entries give onset in beats, MIDI note and gate in beats.
BOARDING = [
    [], [(1.48, 69, .50), (2.18, 71, .76)],
    [(0, 76, 1.38), (1.59, 74, .44), (2.16, 69, .74)],
    [(0, 71, 1.12), (1.32, 69, .62), (2.08, 66, .90)],
    [(0, 64, .83), (.97, 66, .41), (1.48, 69, 1.38)],
    [(0, 71, 1.03), (1.24, 76, 1.43)],
    [(0, 78, .76), (.96, 76, .46), (1.5, 74, 1.42)],
    [(0, 69, 1.50), (2.03, 66, .70)],
    [(0, 69, 2.45)], [(1.65, 69, .47), (2.20, 74, .75)],
    [(0, 81, 1.26), (1.61, 78, .48), (2.15, 76, .76)],
    [(0, 74, .79), (1, 76, .52), (1.64, 71, 1.10)],
    [(0, 69, 1.08), (1.30, 66, .65), (2.15, 64, .70)],
    [(0, 66, 2.64)],
    [(0, 67, 1.39), (1.64, 71, .54), (2.31, 74, .66)],
    [(0, 76, 1.19), (1.47, 78, 1.29)],
    [(0, 81, .78), (.98, 83, .67), (1.83, 81, .91)],
    [(0, 76, 1.80), (2.14, 74, .73)],
    [(0, 73, .66), (.79, 74, .50), (1.50, 76, 1.16)],
    [(0, 71, 1.74), (2.13, 69, .72)],
    [(0, 66, .98), (1.20, 69, .63), (2.10, 71, .86)],
    [(0, 74, 1.07), (1.37, 76, .52), (2, 78, .95)],
    [(0, 76, .80), (1.01, 71, .55), (1.77, 69, 1.10)],
    [(0, 66, 1.40), (1.75, 64, .97)],
    [(0, 66, 1.07), (1.23, 69, 1.52)],
    [(0, 71, 1.18), (1.55, 69, 1.21)],
    [(0, 66, .72), (.99, 64, .66), (1.97, 62, .83)],
    [(0, 62, 3.15)],
]
ARRIVAL = [
    [], [(1.47, 67, .46), (2.02, 69, .76), (3.04, 74, .87)],
    [(0, 76, 1.28), (1.50, 74, .45), (2.06, 71, 1.63)],
    [(0, 69, .88), (1.11, 67, .61), (2.06, 69, 1.42)],
    [(0, 71, .65), (.79, 76, 1.64), (2.91, 79, .84)],
    [(0, 81, .83), (.99, 79, .69), (1.89, 76, .91), (3.05, 74, .88)],
    [(0, 71, 1.76), (2.06, 67, 1.37)],
    [(0, 69, 2.47), (3.00, 71, .81)],
    [(0, 74, 1.05), (1.32, 76, .60), (2.13, 79, 1.67)],
    [(0, 81, .95), (1.13, 83, .67), (2.06, 81, 1.61)],
    [(0, 79, 1.3), (1.54, 76, .38), (2.03, 74, .92), (3.16, 71, .70)],
    [(0, 69, 2.04), (2.42, 67, .94)],
    [(0, 64, 1.37), (1.65, 67, .63), (2.45, 71, 1.40)],
    [(0, 74, .73), (.90, 72, .68), (1.85, 71, 1.68)],
    [(0, 69, 1.19), (1.48, 71, .60), (2.26, 76, 1.61)],
    [(0, 74, 2.44), (3.05, 69, .77)],
    [(0, 67, .78), (.99, 69, .50), (1.63, 74, 2.04)],
    [(0, 76, 1.34), (1.58, 74, .42), (2.17, 71, 1.53)],
    [(0, 69, 1.03), (1.24, 67, .63), (2.25, 64, 1.22)],
    [(0, 67, 1.90), (2.48, 71, 1.26)],
    [(0, 74, .75), (.99, 71, .54), (1.67, 69, 1.73)],
    [(0, 67, 1.55), (2.01, 64, 1.43)],
    [(0, 62, 1.15), (1.55, 64, .66), (2.46, 69, 1.29)],
    [(0, 67, 4.12)],
]
VOICES = {
    # Bass plus three open chord tones. Inversions keep the left hand close.
    "D": (38, 57, 62, 66), "A/C#": (49, 57, 61, 64), "Bm": (47, 54, 62, 66),
    "G": (43, 55, 59, 62), "Em": (40, 55, 59, 62), "A": (45, 57, 62, 64),
    "F#m": (42, 54, 57, 61), "D/F#": (42, 57, 62, 66), "Gmaj7": (43, 55, 59, 66),
    "G6": (43, 55, 59, 64), "D7/F#": (42, 57, 60, 62), "Em7": (40, 55, 59, 62),
    "C": (48, 55, 60, 64), "G/B": (47, 55, 62, 67), "Am7": (45, 55, 60, 64),
    "Bm7": (47, 57, 62, 66), "D7": (50, 57, 60, 66),
}
PIECES = {
    "xiamenair-boarding": (
        "鹭岛登机", 3, 78, BOARDING,
        "D D Bm D/F# G A D/F# Bm G A D A/C# Bm F#m Gmaj7 Em Bm Gmaj7 A A D Bm Gmaj7 D/F# Em A D D",
    ),
    "xiamenair-deplaning": (
        "海湾归航", 4, 85, ARRIVAL,
        "G6 G Em7 D7/F# C G/B Em7 D7 G D7/F# C Am7 Em7 C Am7 D7 G G/B Em7 C Am7 G/B D7 G6",
    ),
}


def score(piece):
    _, beats, tempo, melody, chord_names = piece
    time = .10
    for bar, (line, name) in enumerate(zip(melody, chord_names.split(), strict=True)):
        final = bar == len(melody) - 1
        bridge = 10 <= bar < 18
        step = 60 / (tempo + (1.7 if bridge else 0) + 1.8 * np.sin(bar * .7))
        step *= 1 + (.11 if bar == len(melody) - 2 else .21 if final else .024 * (bar % 4 == 3))
        bass, third, fifth, top = VOICES[name]
        expression = .95 + .10 * np.sin((bar % 8) * .63)
        for i, (start, note, hold) in enumerate(line):
            accent = 1.03 if i == 0 else .91 + .045 * (i % 3)
            yield "piano", time + .018 + start * step, note, hold * step, (.67 if bridge else .61) * accent * expression
        if final:
            for i, note in enumerate((bass, third, fifth, top)):
                yield "piano", time + .02 + i * .058, note, beats * step, (.49 - .035 * i)
        else:
            yield "piano", time, bass, (1.8 if beats == 3 else 2.31) * step, .46 * expression
            offsets = [(1.02, third, .97), (1.55, fifth, 1.11), (2.07, top, .82)] if beats == 3 else [
                (.81, third, 1.2), (1.57, fifth, 1.32), (2.16, top, 1.43), (3.03, fifth, .75)]
            for j, (start, note, hold) in enumerate(offsets):
                if (bar + 2 * j) % 7 != 5:
                    yield "piano", time + start * step, note, hold * step, (.36 - .031 * j) * expression
        if 2 <= bar < len(melody) - 1:
            # Guitar fills the ends of vocal-length phrases and accompanies the middle section.
            if bridge or bar % 4 in (0, 3):
                yield "guitar", time + .22 * step, third, 1.35 * step, .37
                yield "guitar", time + .69 * step, fifth, 1.52 * step, .40
            if len(line) <= 2 or bar % 4 == 3 or bridge:
                answer = top if bar % 2 else fifth
                yield "guitar", time + (beats - .84) * step, answer, 1.04 * step, .44
        time += beats * step


def sample_id(instrument, note, strength):
    if instrument == "piano":
        root = round(note / 3) * 3
        layer = 5 if strength < .39 else 7 if strength < .59 else 9
        return instrument, root, layer
    return instrument, note, 2 if strength < .4 else 3


def load_sample(cache, key):
    instrument, pitch, layer = key
    note = NOTES[pitch % 12] + str(pitch // 12 - 1)
    if instrument == "piano":
        name = f"{note.replace('s', '#')}v{layer}.flac"
        paths = [(f"{PIANO}/Samples/{quote(name)}", name)]
    else:
        strings = [name for open_pitch, name in STRINGS if 0 <= pitch - open_pitch <= 19]
        paths = [(f"{GUITAR}/{name}", name) for string in reversed(strings)
                 for velocity in dict.fromkeys((layer, 2))
                 for name in [f"INSGuitarSteel_String{string}_Vel{velocity:02}_{note}_01.ogg"]]
    for url, name in paths:
        path = cache / name
        if not path.exists():
            for _ in range(3):
                try:
                    with urlopen(url, timeout=12) as response:
                        path.write_bytes(response.read())
                    break
                except (URLError, TimeoutError):
                    continue
            if not path.exists():
                continue
        pcm = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path),
                                       "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-"])
        return key, np.frombuffer(pcm, "<f4").reshape(-1, 2)
    raise RuntimeError(f"No recorded sample for {key}; attempted {[name for _, name in paths]}")


def master(audio):
    pcm = audio.astype("<f4").tobytes()
    source = ["-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-"]
    stats = subprocess.run(["ffmpeg", "-hide_banner", *source, "-af",
                            "highpass=f=31,loudnorm=I=-20:TP=-2.2:LRA=9:print_format=json", "-f", "null", "-"],
                           input=pcm, capture_output=True, check=True).stderr.decode()
    stats = json.loads(re.search(r"\{[^{}]+\}", stats).group())
    db = min(-20 - float(stats["input_i"]), -2.2 - float(stats["input_tp"]))
    return source, pcm, db


def render(pieces, cache, out):
    events = {name: list(score(PIECES[name])) for name in pieces}
    required = {sample_id(inst, note, strength) for part in events.values()
                for inst, _, note, _, strength in part}
    cache.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(12) as pool:
        samples = dict(pool.map(lambda key: load_sample(cache, key), sorted(required)))
    for index, (name, part) in enumerate(events.items()):
        rng = np.random.default_rng(20261201 + index)
        duration = max(start + hold for _, start, _, hold, _ in part) + 3.05
        mix = np.zeros((round(duration * RATE), 2), np.float32)
        for instrument, start, note, hold, strength in part:
            key = sample_id(instrument, note, strength)
            sample = samples[key]
            is_piano = instrument == "piano"
            release = .24 if is_piano else .33
            time = np.arange(round((hold + release * 6) * RATE)) / RATE
            playhead = time * RATE * 2 ** ((note - key[1]) / 12)
            tone = np.stack([np.interp(playhead, np.arange(len(sample)), s, right=0)
                             for s in sample.T], axis=1)
            envelope = np.exp(-np.maximum(time - hold, 0) / release) * np.minimum(1, time / .005)
            if is_piano:
                gain = strength ** 1.22 * (.99 if key[2] == 9 else 1.21 if key[2] == 7 else 1.37)
                balance = [1.01, .94]
            else:
                gain = strength ** 1.37 * .85
                balance = [.68, 1.11]
            position = round((start + rng.uniform(-.011, .011)) * RATE)
            mix[position:position + len(time)] += tone * envelope[:, None] * gain * balance
        room = mix.copy()
        for delay, gain in ((.026, .10), (.049, .072), (.077, .061), (.118, .031),
                            (.175, .025), (.231, .014), (.309, .008)):
            offset = round(delay * RATE)
            room[offset:] += (mix[:-offset, ::-1] + mix[1:1-offset, ::-1]) * (.5 * gain)
        # Narrow the close-miked stereo piano for small cabin speakers.
        room = .80 * room + .20 * room.mean(axis=1, keepdims=True)
        room[-RATE:] *= np.cos(np.linspace(0, np.pi / 2, RATE))[:, None] ** 2
        source, pcm, db = master(room)
        subprocess.run(["ffmpeg", "-v", "error", "-y", *source, "-af",
                        f"highpass=f=31,volume={db:.4f}dB", "-c:a", "libmp3lame", "-q:a", "4",
                        "-metadata", f"title={PIECES[name][0]}", "-metadata", "artist=鹭岛飞行",
                        "-metadata", "comment=Original composition for game-xm. Piano: Alexander Holm, "
                        "Salamander Grand Piano CC BY 3.0; guitar: Meta Steel Guitar CC0.",
                        str(out / (name + ".mp3"))], input=pcm, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=OUT)
    parser.add_argument("--tracks", nargs="+", choices=list(PIECES), default=list(PIECES))
    args = parser.parse_args()
    render(args.tracks, args.cache, args.output)
