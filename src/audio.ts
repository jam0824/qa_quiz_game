// 音楽と効果音。素材は OpenGameArt の CC0 と効果音ラボ（どの音がどちらかは下の一覧の license。作者・元のページは下の一覧と docs/audio.html）
// ランクアップ・昇格試験を受けられる・ルートコーズ撃破・レアカードの音は、このゲームのために書いた曲。オーケストラの音色 FluidR3_GM（MIT）で鳴らして書き出した
// 効果音ラボの規約：クレジットは任意。加工した音の配布と、音を自由に鳴らせる効果音集にすることは禁止。
// なので効果音ラボの音はダウンロードしたまま入れ、音量はここの volume で合わせる（docs/audio.html は手元で聴く用で、公開しない）
// 効果音は Web Audio で鳴らし（遅れが少ない）、曲は <audio> でくり返す。
// ブラウザは、人が画面を押すまで音を出させないので、最初の操作で鳴らし始める（unlockAudio）
import type { BattleKind } from './battleView';
import { asset } from './html';

type Credit = { name: string; author: string; license: 'CC0' | '効果音ラボの利用規約' | 'オリジナル（音色は FluidR3_GM・MIT）'; page: string };
type MusicDef = Credit & { file: string; use: string; volume: number; loop: boolean };
/** duck：鳴っているあいだ曲を小さくする（ファンファーレ。曲と調がぶつからないように） */
type SoundDef = Credit & { file: string; use: string; volume: number; duck?: boolean };

const OGA = 'https://opengameart.org/content/';
const RANDOM_MIND = 'RandomMind';
const KENNEY = 'Kenney';
const JUNKALA = 'Juhani Junkala（SubspaceAudio）';
const RUBBERDUCK = 'rubberduck';
const RPG80 = { author: RUBBERDUCK, license: 'CC0', page: `${OGA}80-cc0-rpg-sfx` } as const;
const RETRO512 = { author: JUNKALA, license: 'CC0', page: `${OGA}512-sound-effects-8-bit-style` } as const;
const KENNEY_RPG = { author: KENNEY, license: 'CC0', page: `${OGA}50-rpg-sound-effects` } as const;
const LAB = { author: '効果音ラボ', license: '効果音ラボの利用規約' } as const;
const LAB_BATTLE = { ...LAB, page: 'https://soundeffect-lab.info/sound/battle/' } as const;
const LAB_ANIME = { ...LAB, page: 'https://soundeffect-lab.info/sound/anime/' } as const;
const KENNEY_UI = { author: KENNEY, license: 'CC0', page: `${OGA}51-ui-sound-effects-buttons-switches-and-clicks` } as const;
/** このゲームのために書いた曲。元のページは、書き出しに使った音色（FluidR3_GM）の配布元 */
const ORIGINAL = { author: 'このゲームのオリジナル', license: 'オリジナル（音色は FluidR3_GM・MIT）', page: 'https://packages.debian.org/sid/fluid-soundfont-gm' } as const;

export const MUSIC = {
  title: { file: 'audio/bgm/title.mp3', use: 'タイトル・名前の登録', name: 'Happy Adventure (Loop)', author: 'TinyWorlds', license: 'CC0', page: `${OGA}happy-adventure-loop`, volume: 0.45, loop: true },
  guild: { file: 'audio/bgm/guild.mp3', use: 'ギルド（交換所・持ち物・コレクションブックなど）', name: 'Medieval: The Old Tower Inn', author: RANDOM_MIND, license: 'CC0', page: `${OGA}medieval-the-old-tower-inn`, volume: 0.45, loop: true },
  map: { file: 'audio/bgm/map.mp3', use: '世界地図・地域の道のり', name: 'Medieval: Exploration', author: RANDOM_MIND, license: 'CC0', page: `${OGA}medieval-exploration`, volume: 0.45, loop: true },
  battle: { file: 'audio/bgm/battle.mp3', use: 'ふつうの戦闘・手配書の討伐', name: 'Battle Theme A', author: 'cynicmusic', license: 'CC0', page: `${OGA}battle-theme-a`, volume: 0.4, loop: true },
  exam: { file: 'audio/bgm/exam.mp3', use: '昇格試験・適性検査', name: 'Battle Theme B for RPG', author: 'cynicmusic', license: 'CC0', page: `${OGA}battle-theme-b-for-rpg`, volume: 0.4, loop: true },
  // 最後のルートコーズは、地域のボスと分けた曲にする（2026-12-09。それまでは地域のボス・迷宮の主と同じ曲だった）。元の音が大きいので、音量を下げてそろえる
  finalBoss: { file: 'audio/bgm/final_boss.mp3', use: '最後のルートコーズ（戦う前の画面から・第1形態）', name: 'Boss Battle Theme', author: 'CleytonKauffman', license: 'CC0', page: `${OGA}boss-battle-theme`, volume: 0.17, loop: true },
  // 第2形態（本当の姿になってから）。元は終わりで音が消えていく91秒の曲なので、84秒までを使い、終わりの2秒を頭の2秒に重ねてループにした
  finalBoss2: { file: 'audio/bgm/final_boss2.mp3', use: '最後のルートコーズの第2形態（本当の姿になってから）', name: 'Epic Endgame Cinematic', author: 'cynicmusic', license: 'CC0', page: `${OGA}epic-endgame-cinematic`, volume: 0.17, loop: true },
  boss: { file: 'audio/bgm/boss.mp3', use: 'ボス（戦う前の画面から）', name: 'Epic Boss Battle [Seamlessly Looping]', author: JUNKALA, license: 'CC0', page: `${OGA}boss-battle-music`, volume: 0.4, loop: true },
  // 地下迷宮のふつうの階の戦闘。探索の曲（Dark Shrine Loop）のまま戦っていたので、地域の戦闘とも違う曲にする。終わりの無音を切り、96kbps にした
  dungeonBattle: { file: 'audio/bgm/dungeon_battle.mp3', use: '地下迷宮の戦闘（ふつうの階）', name: 'Battle Theme', author: 'Wolfgang_', license: 'CC0', page: `${OGA}battle-theme-0`, volume: 0.4, loop: true },
  dungeon: { file: 'audio/bgm/dungeon.mp3', use: '地下迷宮', name: 'Dark Shrine Loop', author: 'qubodup', license: 'CC0', page: `${OGA}dark-shrine-loop`, volume: 0.45, loop: true },
  ending: { file: 'audio/bgm/ending.mp3', use: 'エンディング・スタッフロール', name: 'Next to You', author: 'Joth', license: 'CC0', page: `${OGA}next-to-you`, volume: 0.45, loop: true },
  // 闘技場。入口・予選・決勝の曲は元の音が大きい（ほかの曲より7dBほど）ので、volume を下げてそろえる
  // 入口は、宴の曲（King's Feast）から戦いを前にした熱い曲にした（2026-12-12）。ver 2 を、終わりの残響を282.5秒までに縮めて（最後の1.5秒は小さくしていく）使う
  arenaLobby: { file: 'audio/bgm/arena_lobby.mp3', use: '闘技場の入口・説明・記録', name: 'War Theme（ver 2）', author: 'Spring Spring', license: 'CC0', page: `${OGA}war-theme`, volume: 0.18, loop: true },
  arenaPrelim: { file: 'audio/bgm/arena_prelim.mp3', use: '闘技場の入場・予選・予選の結果', name: "A Knight's Challenge", author: 'Umplix', license: 'CC0', page: `${OGA}a-knights-challenge`, volume: 0.2, loop: true },
  arenaFinal: { file: 'audio/bgm/arena_final.mp3', use: '闘技場の決勝', name: 'Determined Pursuit (epic orchestra loop)', author: 'Emma_MA', license: 'CC0', page: `${OGA}determined-pursuit-epic-orchestra-loop`, volume: 0.2, loop: true },
  victory: { file: 'audio/bgm/victory.mp3', use: '勝って結果を見るとき（1回だけ流す）', name: 'Medieval: Victory Theme', author: RANDOM_MIND, license: 'CC0', page: `${OGA}medieval-victory-theme`, volume: 0.45, loop: false },
} satisfies Record<string, MusicDef>;
export type MusicId = keyof typeof MUSIC;

export const SOUNDS = {
  select: { file: 'audio/se/select.wav', use: 'ボタンを押す', name: 'click1', ...KENNEY_UI, volume: 0.5 },
  tactic: { file: 'audio/se/tactic.wav', use: '作戦を選ぶ', name: 'drawKnife1', ...KENNEY_RPG, volume: 0.6 },
  correct: { file: 'audio/se/decision16.mp3', use: '正解', name: '決定ボタンを押す16', ...LAB, page: 'https://soundeffect-lab.info/sound/button/', volume: 0.6 },
  wrong: { file: 'audio/se/wrong.wav', use: 'まちがい', name: 'sfx_sounds_error1', ...RETRO512, volume: 0.45 },
  timeout: { file: 'audio/se/timeout.wav', use: '時間切れ', name: 'sfx_sounds_negative1', ...RETRO512, volume: 0.45 },
  tick: { file: 'audio/se/tick.wav', use: '残り5秒からの秒読み', name: 'sfx_menu_move1', ...RETRO512, volume: 0.3 },
  slash: { file: 'audio/se/slash.wav', use: 'こちらの攻撃（斬撃）', name: 'blade_01', ...RPG80, volume: 0.6 },
  hit: { file: 'audio/se/剣で斬る1.mp3', use: '攻撃が敵に当たる', name: '剣で斬る1', ...LAB_BATTLE, volume: 0.6 },
  critical: { file: 'audio/se/大剣で斬る.mp3', use: 'クリティカル', name: '大剣で斬る', ...LAB_BATTLE, volume: 0.6 },
  damage: { file: 'audio/se/軽いキック2.mp3', use: '敵の攻撃・反撃を食らう', name: '軽いキック2', ...LAB_BATTLE, volume: 0.6 },
  defeat: { file: 'audio/se/聖魔法.mp3', use: '敵を倒す', name: '聖魔法', ...LAB_BATTLE, volume: 0.8 },
  retortHit: { file: 'audio/se/必殺技ヒット.mp3', use: '言い負かす問題に正解して、指摘が突き刺さる', name: '必殺技ヒット', ...LAB_BATTLE, volume: 0.7 },
  knockout: { file: 'audio/se/K.O..mp3', use: '言い負かした敵が倒れる（「敵を倒す」の代わり）', name: 'K.O.', ...LAB_BATTLE, volume: 0.7 },
  revive: { file: 'audio/se/ライオンの鳴き声2.mp3', use: 'ボスが起き上がる', name: 'ライオンの鳴き声2', ...LAB, page: 'https://soundeffect-lab.info/sound/animal/', volume: 0.8 },
  item: { file: 'audio/se/item.wav', use: '道具のカードを使う', name: 'spell_01', ...RPG80, volume: 0.55 },
  card: { file: 'audio/se/宝箱を開ける.mp3', use: 'カードを手に入れる', name: '宝箱を開ける', ...LAB_ANIME, volume: 0.8 },
  coin: { file: 'audio/se/アイテムを入手1.mp3', use: '賞金を受け取る', name: 'アイテムを入手1', ...LAB_ANIME, volume: 0.7 },
  // 元の音が小さいので、1 より上げて前の音（bookOpen）と同じくらいの大きさにする
  book: { file: 'audio/se/カードを扇状に開く.mp3', use: 'コレクションブックを開く', name: 'カードを扇状に開く', ...LAB, page: 'https://soundeffect-lab.info/sound/various/various3.html', volume: 1.4 },
  rankup: { file: 'audio/se/rankup.mp3', use: '昇格試験の合格・ランクアップ', name: 'ランクアップのファンファーレ', ...ORIGINAL, volume: 0.55, duck: true },
  examReady: { file: 'audio/se/exam_ready.mp3', use: '昇格試験を受けられるようになった', name: '昇格試験のファンファーレ', ...ORIGINAL, volume: 0.45, duck: true },
  bossDown: { file: 'audio/se/boss_down.mp3', use: 'ルートコーズを倒す', name: 'ルートコーズ撃破のファンファーレ', ...ORIGINAL, volume: 0.5, duck: true },
  rareCard: { file: 'audio/se/rare_card.mp3', use: '★4・★5のカードを手に入れる', name: 'レアカードのきらめき', ...ORIGINAL, volume: 0.4 },
  aura: { file: 'audio/se/オーラ2.mp3', use: 'オープニングで白い空間へ行く（画面が白くなる）', name: 'オーラ2', ...LAB, page: 'https://soundeffect-lab.info/sound/battle/battle2.html', volume: 0.6 },
  lose: { file: 'audio/se/ガラスが割れる1.mp3', use: '倒れる・試験に落ちる', name: 'ガラスが割れる1', ...LAB_BATTLE, volume: 0.8 },
  heal: { file: 'audio/se/回復魔法2.mp3', use: 'HPが回復する・敵が自動で修復する', name: '回復魔法2', ...LAB_BATTLE, volume: 0.6 },
  guard: { file: 'audio/se/金属タイトル表示2.mp3', use: 'ダメージを防ぐ（リトライ・レビュー・踏みとどまる）・ボスに攻撃が効かない', name: '金属タイトル表示2', ...LAB_ANIME, volume: 0.6 },
  hard: { file: 'audio/se/重力魔法1.mp3', use: '連続正解で難問が来る', name: '重力魔法1', ...LAB_BATTLE, volume: 0.5 },
  relic: { file: 'audio/se/キラッ2.mp3', use: '遺物が効く', name: 'キラッ2', ...LAB_ANIME, volume: 0.7 },
  appear: { file: 'audio/se/敵ユニット出現.mp3', use: '戦闘で敵が現れる', name: '敵ユニット出現', ...LAB, page: 'https://soundeffect-lab.info/sound/battle/battle2.html', volume: 0.6 },
  buy: { file: 'audio/se/レジスターで精算.mp3', use: '交換所・行商人で買う・闘技場の挑戦料を払う', name: 'レジスターで精算', ...LAB, page: 'https://soundeffect-lab.info/sound/various/', volume: 0.6 },
  flip: { file: 'audio/se/カードをめくる.mp3', use: '束を開けてカードがめくれる', name: 'カードをめくる', ...LAB, page: 'https://soundeffect-lab.info/sound/various/various3.html', volume: 0.9 },
  gong: { file: 'audio/se/試合開始のゴング.mp3', use: '闘技場の予選・決勝が始まる', name: '試合開始のゴング', ...LAB_ANIME, volume: 0.6 },
  cheer: { file: 'audio/se/スタジアムの歓声1.mp3', use: '闘技場で逆転する・最速で答える', name: 'スタジアムの歓声1', ...LAB, page: 'https://soundeffect-lab.info/sound/voice/people.html', volume: 0.5 },
} satisfies Record<string, SoundDef>;
export type SoundId = keyof typeof SOUNDS;

/** ファンファーレを鳴らしているあいだ（duckUntil まで）は、曲を元の15%の音量にする */
export const musicLevel = (base: number, now: number, duckUntil: number) => (now < duckUntil ? base * 0.15 : base);

/** カードを手に入れた・守れたときの音。★4・★5を手に入れたときだけ、レアカードのきらめき */
export const cardSound = (rarity: number, mode: 'got' | 'kept'): SoundId => (mode === 'got' && rarity >= 4 ? 'rareCard' : 'card');

// ===== 場面ごとの曲 =====
const SCREEN_MUSIC: Record<string, MusicId> = {
  title: 'title', prologue: 'title', register: 'title', confirm: 'title', arrive: 'title',
  guild: 'guild', shop: 'guild', items: 'guild', book: 'guild', card: 'guild', roster: 'guild', wanted: 'guild',
  exam: 'guild', license: 'guild', rankup: 'guild', special: 'guild', pack: 'guild', basics: 'guild',
  map: 'map', quests: 'map', accept: 'map', resume: 'map',
  boss: 'boss', 'boss-final': 'finalBoss',
  delve: 'dungeon', void: 'dungeon',
  // 闘技場：入口・説明・記録はロビーの曲、入場と予選の結果は予選の曲を続ける（結果は勝てば勝利の曲）
  arena: 'arenaLobby', 'arena-talk': 'arenaLobby', 'arena-records': 'arenaLobby', 'arena-ranking': 'arenaLobby', 'arena-entrance': 'arenaPrelim', 'arena-prelim': 'arenaPrelim',
};

/** その画面で流す曲。講座や結果のように、前の曲を続ける画面では undefined */
export const screenMusic = (screen: string): MusicId | undefined =>
  // エンディングの場面（ending:絵の名前）はエンディングの曲。ギルドの場面だけギルドの曲
  screen.startsWith('ending:') ? (screen === 'ending:bg_guild.png' ? 'guild' : 'ending') : SCREEN_MUSIC[screen];

/** 闘技場の戦い（予選・決勝）で流す曲 */
export const arenaMusic = (kind: 'prelim' | 'final'): MusicId => (kind === 'final' ? 'arenaFinal' : 'arenaPrelim');

/** 戦闘で流す曲。dungeon は地下迷宮の階（主の階はボスの曲） */
export function battleMusic(kind: BattleKind, dungeon = false): MusicId {
  if (kind === 'final') return 'finalBoss';
  if (kind === 'boss') return 'boss';
  if (kind === 'arena') return arenaMusic('prelim');
  if (kind === 'exam' || kind === 'check') return 'exam';
  return dungeon ? 'dungeonBattle' : 'battle';
}

// ===== 音のオン・オフ（ページを閉じても覚えておく） =====
export type AudioPrefs = { bgm: boolean; se: boolean };
const PREFS_KEY = 'qa-isekai-quest/audio';
const ALL_ON: AudioPrefs = { bgm: true, se: true };

export function parseAudioPrefs(raw: string | null): AudioPrefs {
  if (!raw) return { ...ALL_ON };
  try {
    const p = JSON.parse(raw) as Partial<AudioPrefs>;
    return { bgm: p.bgm !== false, se: p.se !== false };
  } catch {
    return { ...ALL_ON };
  }
}

/** ボタン1つで切り替える：両方オンなら両方オフ、それ以外は両方オン */
export const toggleAudio = (p: AudioPrefs): AudioPrefs => (p.bgm && p.se ? { bgm: false, se: false } : { ...ALL_ON });

// ===== 鳴らす（ブラウザの中だけ。テストでは何もしない） =====
/** 保存した設定（はじめて使うときに読む。localStorage が無い・使えない所ではすべてオン） */
let saved: AudioPrefs | null = null;
function readPrefs(): AudioPrefs {
  try {
    return parseAudioPrefs(localStorage.getItem(PREFS_KEY));
  } catch {
    return { ...ALL_ON };
  }
}
const prefsNow = () => (saved ??= readPrefs());
let unlocked = false;
let ctx: AudioContext | null = null;
const buffers = new Map<SoundId, Promise<AudioBuffer | null>>();
/** 流したい曲（音を出せるようになる前に呼ばれたら、出せるようになったときに流す） */
let wanted: MusicId | null = null;
let playing: { id: MusicId; el: HTMLAudioElement } | null = null;
/** ファンファーレが鳴り終わる時刻（performance.now）。それまでは曲を小さくしておく */
let duckUntil = 0;
/** ゲームが見えていない（ほかのアプリ・タブへ切り替えた、画面を消した）あいだは音を止める */
let hidden = false;
/** 隠れたときに止めた曲（見えたら続きから鳴らす。流れ終わって止まっていた曲は入れない） */
let pausedByHide: HTMLAudioElement | null = null;
/** 小さくしながら止めている途中の曲（隠れたらその場で止める。裏では fade が進まず、鳴り続けた。58回目のプレイテスト） */
const fadingOut = new Set<HTMLAudioElement>();
/** こちらが止めた曲（ブラウザが止めた曲と見分ける。また鳴らすときに外す） */
const stoppedByUs = new WeakSet<HTMLAudioElement>();

// ===== 音の様子をテストプレイの記録へ（src/playlogView.ts がつなぐ） =====
/**
 * 音が鳴らなかった・止まったときの様子。iPad で、勝ったあとの結果の曲が鳴らないことがあり（2026-12-21、ユーザー）、
 * play() の失敗は捨てていて手がかりが残らなかったので、テストプレイの記録（?playlog）に残す。
 * blocked 曲の play() が断られた・played 曲が鳴り始めた（ms は play() から鳴り始めるまで）・cut 鳴り始める前にこちらが止めた（画面を移った・隠れた）・
 * paused こちらが止めていないのに曲が止まった（sec はどこまで流れていたか）・mediaError 曲を読めない・鳴らせない（code は MediaError の番号）・
 * ctx 効果音の AudioContext の状態が変わった（hidden はゲームが見えていないとき）・
 * seStopped 効果音を鳴らそうとしたとき AudioContext が動いていなかった（状態が変わるまで1回だけ）・seLoad 効果音を読めなかった。
 * act は、そのとき押した直後とみなされていたか（navigator.userActivation。無いブラウザでは付けない）
 */
export type AudioNote =
  | { what: 'blocked'; id: MusicId; err: string; act?: boolean }
  | { what: 'played'; id: MusicId; ms: number }
  | { what: 'cut'; id: MusicId; ms: number }
  | { what: 'paused'; id: MusicId; sec: number; act?: boolean }
  | { what: 'mediaError'; id: MusicId; code: number }
  | { what: 'ctx'; state: string; hidden?: true }
  | { what: 'seStopped'; id: SoundId; state: string }
  | { what: 'seLoad'; id: SoundId; err: string };

let noteTo: ((n: AudioNote) => void) | null = null;
/** 音の様子を受け取る先を決める（src/playlogView.ts から1回だけ呼ぶ） */
export function onAudioNote(fn: (n: AudioNote) => void) {
  noteTo = fn;
}
function note(n: AudioNote) {
  try {
    noteTo?.(n);
  } catch {
    // 記録のせいで音を止めない
  }
}
/** そのとき押した直後とみなされていたか（ブラウザが play() を断る・止めるかの分かれ目） */
function activation(): { act?: boolean } {
  const u = typeof navigator === 'undefined' ? undefined : navigator.userActivation;
  return u ? { act: u.isActive } : {};
}
const errName = (e: unknown) => String((e as { name?: unknown } | null)?.name || e).slice(0, 100);
/** 効果音を鳴らせなかったことを、AudioContext の状態が変わるまでに残したか */
let seStoppedNoted = false;

export const audioPrefs = () => prefsNow();
export const audioOn = () => prefsNow().bgm || prefsNow().se;

/**
 * URL で決まる音の設定。プレイテスト（エージェントが遊ぶ）は ?fx=off で開くので、そのときは音楽も効果音もオフにする。
 * それ以外は保存してある設定のまま（オフにしたあとは、ボタンでオンに戻せる）
 */
export function audioPrefsForQuery(search: string, current: AudioPrefs): AudioPrefs {
  return new URLSearchParams(search).get('fx') === 'off' ? { bgm: false, se: false } : current;
}

export function setAudioPrefs(p: AudioPrefs) {
  saved = p;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // 保存できなくても、このページを開いているあいだは切り替えが効く
  }
  if (!p.bgm) fadeOut();
  else startWanted();
}

function context(): AudioContext | null {
  if (!ctx && typeof AudioContext !== 'undefined') {
    const c = new AudioContext();
    c.onstatechange = () => {
      seStoppedNoted = false;
      note({ what: 'ctx', state: c.state, ...(hidden ? { hidden: true as const } : {}) });
    };
    ctx = c;
  }
  return ctx;
}

function load(id: SoundId): Promise<AudioBuffer | null> {
  let b = buffers.get(id);
  if (!b) {
    const c = context();
    b = c
      ? fetch(asset(SOUNDS[id].file)).then(r => r.arrayBuffer()).then(a => c.decodeAudioData(a)).catch((e: unknown) => {
          note({ what: 'seLoad', id, err: errName(e) });
          return null;
        })
      : Promise.resolve(null);
    buffers.set(id, b);
  }
  return b;
}

/** 最初の操作（押す・キー）で音を出せるようにする。効果音は前もって読んでおく */
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  const c = context();
  void c?.resume();
  for (const id of Object.keys(SOUNDS) as SoundId[]) void load(id);
  startWanted();
}

/** 最初の操作を待つ。main.ts から1回だけ呼ぶ */
export function installAudioUnlock(target: Window = window) {
  const go = () => {
    unlockAudio();
    target.removeEventListener('pointerdown', go);
    target.removeEventListener('keydown', go);
  };
  target.addEventListener('pointerdown', go);
  target.addEventListener('keydown', go);
}

export function playSe(id: SoundId) {
  if (!prefsNow().se || !unlocked || hidden) return;
  const c = context();
  if (!c) return;
  if (c.state !== 'running' && !seStoppedNoted) {
    seStoppedNoted = true;
    note({ what: 'seStopped', id, state: c.state });
  }
  void load(id).then(buf => {
    if (!buf) return;
    const src = c.createBufferSource();
    const gain = c.createGain();
    gain.gain.value = SOUNDS[id].volume;
    src.buffer = buf;
    src.connect(gain).connect(c.destination);
    src.start();
    if ('duck' in SOUNDS[id] && SOUNDS[id].duck) duckMusic(buf.duration * 1000);
  });
}

/** ファンファーレのあいだ曲を小さくし、鳴り終わったら元の大きさへゆっくり戻す */
function duckMusic(ms: number) {
  duckUntil = Math.max(duckUntil, performance.now() + ms);
  if (playing) fade(playing.el, musicLevel(MUSIC[playing.id].volume, performance.now(), duckUntil), 150);
  setTimeout(() => {
    if (performance.now() < duckUntil || !playing) return;
    fade(playing.el, MUSIC[playing.id].volume, 800);
  }, ms + 30);
}

/** 曲を流す。同じ曲が流れていればそのまま。undefined なら今の曲を続ける */
export function playMusic(id: MusicId | undefined) {
  if (!id) return;
  wanted = id;
  if (playing?.id === id && !playing.el.paused) return;
  startWanted();
}

/** 曲を止める（倒れたときなど） */
export function stopMusic() {
  wanted = null;
  fadeOut();
}

const FADE_MS = 500;

function fade(el: HTMLAudioElement, to: number, ms: number, done?: () => void) {
  const from = el.volume;
  const start = performance.now();
  const step = () => {
    const t = Math.min(1, (performance.now() - start) / ms);
    el.volume = from + (to - from) * t;
    if (t < 1) requestAnimationFrame(step);
    else done?.();
  };
  requestAnimationFrame(step);
}

function fadeOut() {
  const old = playing;
  playing = null;
  if (!old) return;
  fadingOut.add(old.el);
  fade(old.el, 0, FADE_MS, () => {
    fadingOut.delete(old.el);
    stop(old.el);
  });
}

/** 曲を止める（ブラウザが止めたのと見分けられるよう、こちらが止めたことを覚えておく） */
function stop(el: HTMLAudioElement) {
  stoppedByUs.add(el);
  el.pause();
}

/**
 * 曲を鳴らし、鳴り始めたら決めた大きさまで上げる（ファンファーレの最中なら小さいまま。鳴り終わったら duckMusic が元に戻す）。
 * 鳴り始める前に隠れて止まると play() は失敗するので、見えたときもこれで鳴らし直して大きさを上げる
 * （続きから鳴らすだけだと、音量0のまま流れた。58回目のプレイテスト）
 */
function playUp(el: HTMLAudioElement, id: MusicId) {
  stoppedByUs.delete(el);
  const from = performance.now();
  const act = activation();
  void el.play().then(
    () => {
      note({ what: 'played', id, ms: Math.round(performance.now() - from) });
      fade(el, musicLevel(MUSIC[id].volume, performance.now(), duckUntil), FADE_MS);
    },
    (e: unknown) => {
      const ms = Math.round(performance.now() - from);
      if (stoppedByUs.has(el)) note({ what: 'cut', id, ms });
      else note({ what: 'blocked', id, err: errName(e), ...act });
    },
  );
}

/**
 * 曲を鳴らし始める音量（ここから決めた大きさまで上げる）。0 にすると、WebKit は「音を出せない曲」として扱う（computeCanProduceAudio）。
 * iPad では、勝ったあとの結果の曲が鳴り始めたのに聞こえないままだった（2026-12-21、ユーザー。iPhone は音量を変えられず、
 * 最初から1で鳴るので鳴っていた）。聞き分けられないほど小さい音量から鳴らし始めて、iPhone と同じ「音を出せる曲」にする
 */
const START_VOLUME = 0.01;

function startWanted() {
  if (!unlocked || hidden || !prefsNow().bgm || !wanted || typeof Audio === 'undefined') return;
  if (playing?.id === wanted && !playing.el.paused) return;
  fadeOut();
  const id = wanted;
  const m = MUSIC[id];
  const el = new Audio(asset(m.file));
  el.loop = m.loop;
  el.volume = START_VOLUME;
  // こちらが止めていないのに止まった（流れ終わった1回だけの曲は除く）・読めない、を記録へ
  el.addEventListener('pause', () => {
    if (!el.ended && !stoppedByUs.has(el)) note({ what: 'paused', id, sec: Math.round(el.currentTime * 10) / 10, ...activation() });
  });
  el.addEventListener('error', () => note({ what: 'mediaError', id, code: el.error?.code ?? 0 }));
  playing = { id, el };
  playUp(el, id);
}

/**
 * ゲームが見えなくなった・また見えた（main.ts が visibilitychange で呼ぶ）。
 * 見えなくなったら曲と効果音をすぐ止める（ほかのアプリに切り替えても、曲が鳴り続けた。2026-12-14、ユーザー）。
 * 曲の音量を変える fade は requestAnimationFrame で動き、隠れているあいだは止まるので、ゆっくり消さずにその場で止める
 * （小さくしながら止めている途中の前の曲も止める）。
 * また見えたら、隠れたときに鳴っていた曲は続きから、隠れているあいだに替わった曲は始めから鳴らす。
 * 流れ終わって止まっていた1回だけの曲（勝ったときの曲）は鳴らし直さない。音楽を切っていれば鳴らさない
 */
export function setPageHidden(h: boolean) {
  if (hidden === h) return;
  hidden = h;
  if (h) {
    pausedByHide = playing && !playing.el.paused ? playing.el : null;
    if (playing) stop(playing.el);
    for (const el of fadingOut) stop(el);
    fadingOut.clear();
    void ctx?.suspend();
    return;
  }
  if (unlocked) void ctx?.resume();
  const resume = pausedByHide;
  pausedByHide = null;
  if (!prefsNow().bgm || !wanted) return;
  if (playing?.id !== wanted) startWanted();
  else if (resume && playing.el === resume) playUp(resume, playing.id);
}
