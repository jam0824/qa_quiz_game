"""ゲームのファンファーレ4つ（ランクアップ・昇格試験を受けられる・ルートコーズ撃破・レアカード）の楽譜と書き出し。

旋律と和音はこのファイルで書いたオリジナル。鳴らす音色はオーケストラの SoundFont「FluidR3_GM」（MIT）。
音色ファイル（約148MB）はリポジトリに入れていない。Debian の fluid-soundfont-gm（https://packages.debian.org/sid/fluid-soundfont-gm）
の .deb から FluidR3_GM.sf2 を取り出して使う。

使い方:
  pip install tinysoundfont numpy soundfile
  python scripts/jingles.py <FluidR3_GM.sf2> <出力フォルダ>
  ffmpeg -i <出力フォルダ>/rankup.wav -codec:a libmp3lame -b:a 160k public/assets/audio/se/rankup.mp3（4つとも同じ）
出力: rankup.wav・exam_ready.wav・boss_down.wav・rare_card.wav（44.1kHz ステレオ、残響つき、ピーク -1dBFS）
ゲームでの音量は src/audio.ts の volume で合わせる。
"""
import sys
import numpy as np
import soundfile as sf
import tinysoundfont as tsf

SR = 44100
SF2, OUT = sys.argv[1], sys.argv[2]

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def n(name: str) -> int:
    """'C#5' → MIDI の番号（C4 = 60）"""
    base = NOTE[name[0]]
    rest = name[1:]
    if rest.startswith('#'):
        base += 1
        rest = rest[1:]
    elif rest.startswith('b'):
        base -= 1
        rest = rest[1:]
    return 12 * (int(rest) + 1) + base


def ns(names: str) -> list[int]:
    return [n(x) for x in names.split()]


# 楽器（GM の番号は 0 から）。ch9 は打楽器（Orchestra Kit）
TRUMPET, TROMBONE, TUBA, HORNS, BRASS, TIMPANI = 56, 57, 58, 60, 61, 47
STRINGS, SLOW_STRINGS, CHOIR, HARP, GLOCK, CELESTA, ORCH_HIT = 48, 49, 52, 46, 9, 8, 55
SNARE, BASS_DRUM, CRASH1, CRASH2, TRIANGLE = 38, 36, 49, 57, 81


class Score:
    def __init__(self, bpm: float):
        self.bpm = bpm
        self.ev: list[tuple[float, int, str, tuple]] = []
        self.progs: list[tuple] = []

    def t(self, beat: float) -> float:
        return beat * 60.0 / self.bpm

    def inst(self, ch: int, preset: int, vol: int = 100, pan: int = 64, bank: int = 0, drums: bool = False):
        self.progs.append((ch, bank, preset, drums))
        self.cc(0, ch, 7, vol)
        self.cc(0, ch, 10, pan)
        self.cc(0, ch, 11, 127)

    def cc(self, beat: float, ch: int, num: int, val: float):
        self.ev.append((self.t(beat), 0, 'cc', (ch, num, int(max(0, min(127, val))))))

    def ramp(self, beat: float, dur: float, ch: int, num: int, v0: float, v1: float, steps: int = 24):
        for i in range(steps + 1):
            self.cc(beat + dur * i / steps, ch, num, v0 + (v1 - v0) * i / steps)

    def note(self, beat: float, dur: float, ch: int, keys, vel: float):
        keys = [keys] if isinstance(keys, int) else keys
        for k in keys:
            self.ev.append((self.t(beat), 2, 'on', (ch, k, int(max(1, min(127, vel))))))
            self.ev.append((self.t(beat + dur), 1, 'off', (ch, k)))

    def seq(self, ch: int, items, vel: float, gate: float = 0.9):
        """(拍, 長さ, 音名) の並びを鳴らす。gate：音の長さのうち鳴らす割合（短いほど歯切れよく）"""
        for beat, dur, name, *v in items:
            self.note(beat, dur * gate, ch, ns(name), v[0] if v else vel)

    def roll(self, beat: float, dur: float, ch: int, key: int, v0: float, v1: float, per_beat: int):
        """トレモロ（ロール）：同じ音を細かく打ち、強さを v0 から v1 へ変える"""
        count = max(1, int(dur * per_beat))
        for i in range(count):
            b = beat + i / per_beat
            self.note(b, 1.0 / per_beat, ch, [key], v0 + (v1 - v0) * i / max(1, count - 1))

    def gliss(self, beat: float, dur: float, ch: int, names: str, vel: float, hold: float):
        keys = ns(names)
        for i, k in enumerate(keys):
            self.note(beat + dur * i / len(keys), hold, ch, [k], vel)

    def render(self, seconds: float) -> np.ndarray:
        synth = tsf.Synth(samplerate=SR, gain=-6)
        sfid = synth.sfload(SF2, max_voices=512)
        for ch, bank, preset, drums in self.progs:
            synth.program_select(ch, sfid, bank, preset, is_drums=drums)
        out = []
        now = 0
        for at, _, kind, args in sorted(self.ev, key=lambda e: (e[0], e[1])):
            target = int(at * SR)
            if target > now:
                out.append(np.frombuffer(synth.generate(target - now), dtype=np.float32).reshape(-1, 2).copy())
                now = target
            if kind == 'on':
                synth.noteon(*args)
            elif kind == 'off':
                synth.noteoff(*args)
            else:
                synth.control_change(*args)
        end = int(seconds * SR)
        if end > now:
            out.append(np.frombuffer(synth.generate(end - now), dtype=np.float32).reshape(-1, 2).copy())
        return np.concatenate(out)


def reverb(x: np.ndarray, rt60: float, wet: float) -> np.ndarray:
    """ホールの残響：減衰する雑音（高い音ほど早く消える）を畳み込む"""
    rng = np.random.default_rng(11)
    length = int(SR * rt60)
    t = np.arange(length) / SR
    ir = rng.standard_normal((length, 2))
    spec = np.fft.rfft(ir, axis=0)
    f = np.fft.rfftfreq(length, 1 / SR)
    ir = np.fft.irfft(spec / (1 + (f / 4500) ** 2)[:, None], n=length, axis=0)
    ir *= np.exp(-6.91 * t / rt60)[:, None]
    ir[: int(SR * 0.018)] = 0  # 直接音のあとに少し遅れて響きはじめる
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    size = 1 << int(np.ceil(np.log2(len(x) + length)))
    wet_sig = np.fft.irfft(np.fft.rfft(x, size, axis=0) * np.fft.rfft(ir, size, axis=0), size, axis=0)[: len(x) + length]
    y = np.zeros_like(wet_sig)
    y[: len(x)] = x
    return y + wet * wet_sig


def finish(x: np.ndarray, rt60: float, wet: float, seconds: float, name: str):
    y = reverb(x, rt60, wet)[: int(seconds * SR)]
    fade = int(0.35 * SR)
    y[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    y *= 10 ** (-1 / 20) / np.abs(y).max()
    sf.write(f'{OUT}/{name}.wav', y.astype(np.float32), SR, subtype='FLOAT')
    rms = np.sqrt((y ** 2).mean())
    print(f'{name}: {len(y) / SR:.2f}s  peak -1.0dB  rms {20 * np.log10(rms):.1f}dB')


def band(s: Score):
    """オーケストラの並び（左右の位置と大きさ）"""
    s.inst(0, TRUMPET, 124, 52)
    s.inst(1, TRUMPET, 96, 76)
    s.inst(2, BRASS, 78, 64)
    s.inst(3, HORNS, 78, 40)
    s.inst(4, TROMBONE, 96, 84)
    s.inst(13, TUBA, 92, 70)
    s.inst(5, TIMPANI, 116, 56)
    s.inst(6, STRINGS, 84, 64)
    s.inst(7, CHOIR, 72, 64)
    s.inst(8, HARP, 92, 92)
    s.inst(10, GLOCK, 104, 96)
    s.inst(11, CELESTA, 96, 36)
    s.inst(12, ORCH_HIT, 92, 64)
    s.inst(9, 48, 100, 64, bank=128, drums=True)


def rankup():
    """ランクアップ：小太鼓とティンパニのロールから、トランペットが上っていき、最後はオーケストラ全部で D の和音を長く鳴らす（約6秒）"""
    s = Score(132)
    band(s)
    # 0〜1拍：ロールで盛り上げる
    s.roll(0, 1, 5, n('A2'), 30, 100, 6)
    s.roll(0, 1, 9, SNARE, 20, 95, 8)
    # 旋律（D: D D G A7 | D/F# G A7 | D）
    s.seq(0, [(1, .5, 'D5', 112), (1.5, .5, 'F#5', 112), (2, 1, 'A5', 124), (3, .5, 'B5'), (3.5, .5, 'A5'), (4, .5, 'G5'), (4.5, .5, 'E5'),
              (5, 1, 'F#5', 118), (6, .5, 'G5'), (6.5, .5, 'A5'), (7, .5, 'B5', 116), (7.5, .5, 'C#6', 120)], 108, gate=.85)
    s.note(8, 2.7, 0, [n('D6')], 127)
    s.seq(1, [(1, .5, 'A4'), (1.5, .5, 'D5'), (2, 1, 'F#5'), (3, .5, 'G5'), (3.5, .5, 'F#5'), (4, .5, 'E5'), (4.5, .5, 'C#5'),
              (5, 1, 'D5'), (6, .5, 'D5'), (6.5, .5, 'E5'), (7, .5, 'G5'), (7.5, .5, 'A5')], 100, gate=.85)
    s.note(8, 2.7, 1, [n('A5')], 118)
    chords = [(1, 2, 'D4 F#4 A4'), (3, 1, 'D4 G4 B4'), (4, 1, 'C#4 E4 G4'), (5, 1, 'D4 F#4 A4'), (6, 1, 'D4 G4 B4'), (7, 1, 'C#4 E4 G4 A4')]
    s.seq(2, chords, 92, gate=.95)
    s.note(8, 2.7, 2, ns('D4 F#4 A4 D5'), 118)
    s.seq(3, [(1, 2, 'A3 D4'), (3, 1, 'B3 D4'), (4, 1, 'A3 C#4'), (5, 1, 'A3 D4'), (6, 1, 'B3 D4'), (7, 1, 'A3 C#4 E4')], 92, gate=.95)
    s.note(8, 2.7, 3, ns('A3 D4 F#4'), 115)
    bass = [(1, 2, 'D3'), (3, 1, 'G2'), (4, 1, 'A2'), (5, 1, 'F#2'), (6, 1, 'G2'), (7, 1, 'A2')]
    s.seq(4, bass, 100, gate=.9)
    s.seq(13, [(b, d, x[:-1] + str(int(x[-1]) - 1)) for b, d, x in bass], 96, gate=.9)
    s.note(8, 2.7, 4, [n('D3')], 120)
    s.note(8, 2.7, 13, [n('D2')], 116)
    # ティンパニ・打楽器
    s.note(1, .9, 5, [n('D2')], 112)
    s.note(4, .9, 5, [n('A2')], 80)
    s.note(7, .9, 5, [n('A2')], 88)
    s.note(8, 1, 5, [n('D2')], 127)
    s.roll(8.5, 1.5, 5, n('D2'), 85, 35, 6)
    s.note(1, 2, 9, [CRASH2], 70)
    s.note(8, 3, 9, [CRASH1, CRASH2], 120)
    s.note(8, 1, 9, [BASS_DRUM], 112)
    # 弦は和音を支え、最後にふくらむ。合唱・ハープ・グロッケンで最後をきらめかせる
    s.seq(6, [(1, 2, 'D3 A3 D4 F#4'), (3, 1, 'G3 B3 D4 G4'), (4, 1, 'A3 C#4 E4 G4'), (5, 1, 'F#3 A3 D4 F#4'), (6, 1, 'G3 B3 D4 G4'), (7, 1, 'A3 C#4 E4 G4')], 62, gate=.98)
    s.note(8, 2.8, 6, ns('D3 A3 D4 F#4 A4 D5'), 100)
    s.ramp(8, 1.2, 6, 11, 80, 127)
    s.note(8, 2.8, 7, ns('D4 F#4 A4 D5'), 92)
    s.ramp(8, 1.2, 7, 11, 60, 127)
    s.gliss(8, .6, 8, 'D4 E4 F#4 G4 A4 B4 C#5 D5 E5 F#5 G5 A5 B5 C#6 D6', 88, 2.5)
    s.seq(10, [(8.25, 1.8, 'D6'), (8.5, 1.8, 'F#6'), (8.75, 1.8, 'A6'), (9, 1.8, 'D7')], 92, gate=1)
    finish(s.render(6.6), rt60=1.9, wet=.24, seconds=6.4, name='rankup')


def exam_ready():
    """昇格試験を受けられるようになった：明るい A の和音へ駆け上がる、短いファンファーレ（約2.6秒）"""
    s = Score(144)
    band(s)
    s.seq(0, [(0, .5, 'E5', 110), (.5, .5, 'A5', 114), (1, .5, 'C#6', 118), (1.5, .5, 'B5', 112)], 110, gate=.8)
    s.note(2, 1.9, 0, [n('E6')], 127)
    s.seq(1, [(0, .5, 'C#5'), (.5, .5, 'E5'), (1, .5, 'A5'), (1.5, .5, 'G#5')], 100, gate=.8)
    s.note(2, 1.9, 1, [n('C#6')], 116)
    s.seq(2, [(0, 1.5, 'A3 C#4 E4'), (1.5, .5, 'G#3 B3 E4')], 90, gate=.95)
    s.note(2, 1.9, 2, ns('A3 C#4 E4 A4'), 115)
    s.seq(3, [(0, 1.5, 'E3 A3'), (1.5, .5, 'E3 G#3')], 90, gate=.95)
    s.note(2, 1.9, 3, ns('E3 A3 C#4'), 112)
    s.seq(4, [(0, 1.5, 'A2'), (1.5, .5, 'E2'), (2, 1.9, 'A2', 118)], 100, gate=.95)
    s.seq(13, [(0, 1.5, 'A1'), (1.5, .5, 'E1'), (2, 1.9, 'A1', 112)], 96, gate=.95)
    s.note(0, .8, 5, [n('A2')], 92)
    s.note(2, .8, 5, [n('A2')], 118)
    s.roll(2.5, .8, 5, n('A2'), 70, 30, 6)
    s.note(2, 2, 9, [CRASH2], 92)
    s.note(2, 2, 6, ns('A3 E4 A4 C#5'), 88)
    s.ramp(2, .8, 6, 11, 80, 127)
    s.gliss(2, .4, 8, 'A4 C#5 E5 A5 C#6 E6', 84, 1.6)
    s.seq(10, [(2, 1.5, 'A6'), (2.25, 1.5, 'C#7'), (2.5, 1.5, 'E7'), (2.75, 1.5, 'A7')], 88, gate=1)
    finish(s.render(3.0), rt60=1.5, wet=.22, seconds=2.8, name='exam_ready')


def boss_down():
    """ルートコーズ撃破：D の短調で2回たたいて、属和音を駆け上がり、D の長調で勝ちほこる（約3.6秒）"""
    s = Score(120)
    band(s)
    for b in (0, .5):
        s.note(b, .3, 2, ns('D3 F3 A3 D4'), 124)
        s.note(b, .3, 3, ns('A3 D4 F4'), 118)
        s.note(b, .3, 4, [n('D2')], 124)
        s.note(b, .3, 13, [n('D1')], 120)
        s.note(b, .3, 6, ns('D3 A3 D4 F4'), 110)
        s.note(b, .5, 5, [n('D2')], 127)
    s.note(0, 1, 9, [CRASH1], 96)
    s.note(0, .5, 9, [BASS_DRUM], 120)
    # 属和音（A7）を駆け上がる
    s.seq(0, [(1, .5, 'A4', 104), (1.5, .5, 'C#5', 110), (2, .5, 'E5', 116), (2.5, .5, 'A5', 122)], 110, gate=.85)
    s.note(3, 2, 0, [n('D6')], 127)
    s.seq(1, [(1, .5, 'E4'), (1.5, .5, 'A4'), (2, .5, 'C#5'), (2.5, .5, 'E5')], 100, gate=.85)
    s.note(3, 2, 1, [n('A5')], 118)
    s.note(1, 2, 2, ns('G3 C#4 E4'), 84)
    s.ramp(1, 2, 2, 11, 70, 127)
    s.note(1, 2, 3, ns('A3 C#4'), 84)
    s.note(1, 2, 4, [n('A2')], 96)
    s.note(1, 2, 13, [n('A1')], 92)
    s.roll(1, 2, 5, n('A2'), 45, 112, 6)
    s.roll(2, 1, 9, SNARE, 25, 100, 8)
    s.note(1, 2, 6, ns('G3 C#4 E4 A4'), 70)
    s.ramp(1, 2, 6, 11, 60, 127)
    # D の長調で勝つ
    s.note(3, 2, 2, ns('D4 F#4 A4 D5'), 120)
    s.note(3, 2, 3, ns('A3 D4 F#4'), 116)
    s.note(3, 2, 4, [n('D3')], 122)
    s.note(3, 2, 13, [n('D2')], 118)
    s.note(3, 1, 5, [n('D2')], 127)
    s.roll(3.5, 1.2, 5, n('D2'), 85, 35, 6)
    s.note(3, 2.5, 9, [CRASH1, CRASH2], 124)
    s.note(3, 1, 9, [BASS_DRUM], 120)
    s.note(3, .6, 12, [n('D4')], 112)
    s.note(3, 2.2, 6, ns('D3 A3 D4 F#4 A4 D5'), 108)
    s.note(3, 2.2, 7, ns('D4 F#4 A4 D5'), 92)
    s.ramp(3, .8, 7, 11, 70, 127)
    s.gliss(3, .5, 8, 'D4 F#4 A4 D5 F#5 A5 D6', 86, 2)
    s.seq(10, [(3.25, 1.5, 'D6'), (3.5, 1.5, 'F#6'), (3.75, 1.5, 'A6'), (4, 1.5, 'D7')], 90, gate=1)
    finish(s.render(3.9), rt60=1.8, wet=.24, seconds=3.7, name='boss_down')


def rare_card():
    """レアカード：ハープが駆け上がり、チェレスタとグロッケンが高い所できらめく。弦と合唱がそっとふくらむ（約2.2秒）"""
    s = Score(150)
    band(s)
    s.inst(6, SLOW_STRINGS, 80, 64)
    s.gliss(0, .9, 8, 'D4 F#4 A4 D5 F#5 A5 D6', 82, 2.2)
    s.seq(11, [(1, 1.6, 'A6', 96), (1.25, 1.6, 'D7', 100), (1.5, 2, 'F#7', 104)], 100, gate=1)
    s.note(1.5, 2, 10, [n('D7')], 78)
    s.note(1.5, 1.5, 9, [TRIANGLE], 80)
    s.note(0, 3, 6, ns('D4 F#4 A4 D5'), 72)
    s.ramp(0, 1.6, 6, 11, 40, 110)
    s.note(.5, 2.6, 7, ns('A4 D5 F#5'), 58)
    s.ramp(.5, 1.4, 7, 11, 40, 100)
    finish(s.render(2.6), rt60=1.6, wet=.26, seconds=2.4, name='rare_card')


if __name__ == '__main__':
    rankup()
    exam_ready()
    boss_down()
    rare_card()
