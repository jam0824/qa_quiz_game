import { describe, it, expect } from 'vitest';
import { MUSIC, SOUNDS, screenMusic, battleMusic, parseAudioPrefs, toggleAudio, audioPrefsForQuery, musicLevel, cardSound, arenaMusic, type MusicId } from './audio';

// public/assets/audio にあるファイル（読み込みはせず、名前だけ見る）
const present = new Set(Object.keys(import.meta.glob('../public/assets/audio/**/*.{mp3,wav}')).map(k => k.replace('../public/assets/', '')));

describe('音の一覧', () => {
  it('曲と効果音のファイルが、すべて public/assets/audio にある', () => {
    expect(present.size).toBeGreaterThan(0);
    for (const m of Object.values(MUSIC)) expect(present.has(m.file), m.file).toBe(true);
    for (const s of Object.values(SOUNDS)) expect(present.has(s.file), s.file).toBe(true);
  });

  it('どの音にも、出典（作者・ライセンス・元のページ）が書いてある', () => {
    for (const a of [...Object.values(MUSIC), ...Object.values(SOUNDS)]) {
      expect(a.author, a.file).not.toBe('');
      if (a.license === 'CC0') expect(a.page, a.file).toMatch(/^https:\/\/opengameart\.org\/content\//);
      else if (a.license === '効果音ラボの利用規約') expect(a.page, a.file).toMatch(/^https:\/\/soundeffect-lab\.info\//);
      // このゲームのために書いた曲は、書き出しに使った音色（FluidR3_GM）の出どころを書く
      else expect(a.page, a.file).toMatch(/^https:\/\/packages\.debian\.org\/.*fluid-soundfont-gm/);
    }
  });

  it('正解の音は効果音ラボの decision16 を、加工しない mp3 のまま使う（加工した音の配布は規約で禁止）', () => {
    expect(SOUNDS.correct.file).toBe('audio/se/decision16.mp3');
    expect(SOUNDS.correct.author).toBe('効果音ラボ');
    expect(SOUNDS.correct.license).toBe('効果音ラボの利用規約');
  });

  it('攻撃が当たった音は効果音ラボの「剣で斬る1」、クリティカルは「大剣で斬る」を、加工しない mp3 のまま使う', () => {
    expect(SOUNDS.hit.file).toBe('audio/se/剣で斬る1.mp3');
    expect(SOUNDS.critical.file).toBe('audio/se/大剣で斬る.mp3');
    for (const s of [SOUNDS.hit, SOUNDS.critical]) expect(s.license).toBe('効果音ラボの利用規約');
  });

  it('敵の攻撃・反撃を食らう音は効果音ラボの「軽いキック2」を、加工しない mp3 のまま使う', () => {
    expect(SOUNDS.damage.file).toBe('audio/se/軽いキック2.mp3');
    expect(SOUNDS.damage.license).toBe('効果音ラボの利用規約');
  });

  it('ボスが起き上がる・カードを手に入れる・賞金を受け取る・倒れる音は、効果音ラボの音を加工しない mp3 のまま使う', () => {
    expect(SOUNDS.revive.file).toBe('audio/se/ライオンの鳴き声2.mp3');
    expect(SOUNDS.card.file).toBe('audio/se/宝箱を開ける.mp3');
    expect(SOUNDS.coin.file).toBe('audio/se/アイテムを入手1.mp3');
    expect(SOUNDS.lose.file).toBe('audio/se/ガラスが割れる1.mp3');
    for (const s of [SOUNDS.revive, SOUNDS.card, SOUNDS.coin, SOUNDS.lose]) expect(s.license, s.file).toBe('効果音ラボの利用規約');
  });

  it('回復・防いだ・難問・遺物・敵が出る・買う・カードをめくる・試合開始・歓声の音は、効果音ラボの音を加工しない mp3 のまま使う', () => {
    const want = {
      heal: '回復魔法2', guard: '金属タイトル表示2', hard: '重力魔法1', relic: 'キラッ2', appear: '敵ユニット出現',
      buy: 'レジスターで精算', flip: 'カードをめくる', gong: '試合開始のゴング', cheer: 'スタジアムの歓声1',
    } as const;
    for (const [id, name] of Object.entries(want)) {
      const s = SOUNDS[id as keyof typeof want];
      expect(s.file, id).toBe(`audio/se/${name}.mp3`);
      expect(s.license, id).toBe('効果音ラボの利用規約');
    }
  });

  it('敵を倒した音は効果音ラボの「聖魔法」を、加工しない mp3 のまま使う', () => {
    expect(SOUNDS.defeat.file).toBe('audio/se/聖魔法.mp3');
    expect(SOUNDS.defeat.license).toBe('効果音ラボの利用規約');
  });

  it('言い負かしたときは、効果音ラボの「必殺技ヒット」と、倒れるときの「K.O.」を、加工しない mp3 のまま使う', () => {
    expect(SOUNDS.retortHit.file).toBe('audio/se/必殺技ヒット.mp3');
    expect(SOUNDS.knockout.file).toBe('audio/se/K.O..mp3');
    for (const s of [SOUNDS.retortHit, SOUNDS.knockout]) {
      expect(s.license).toBe('効果音ラボの利用規約');
      expect(s.page).toBe('https://soundeffect-lab.info/sound/battle/');
    }
  });

  it('コレクションブックを開く音は効果音ラボの「カードを扇状に開く」を、加工しない mp3 のまま使う', () => {
    expect(SOUNDS.book.file).toBe('audio/se/カードを扇状に開く.mp3');
    expect(SOUNDS.book.license).toBe('効果音ラボの利用規約');
  });

  it('オープニングで白い空間へ行くときの音は、効果音ラボの「オーラ2」を加工しない mp3 のまま使う', () => {
    expect(SOUNDS.aura.file).toBe('audio/se/オーラ2.mp3');
    expect(SOUNDS.aura.license).toBe('効果音ラボの利用規約');
  });

  it('ランクアップ・昇格試験を受けられる・ルートコーズ撃破・レアカードの音は、このゲームのために書いた曲（オーケストラの音色 FluidR3_GM で書き出した mp3）', () => {
    for (const id of ['rankup', 'examReady', 'bossDown', 'rareCard'] as const) {
      expect(SOUNDS[id].license, id).toBe('オリジナル（音色は FluidR3_GM・MIT）');
      expect(SOUNDS[id].file, id).toMatch(/^audio\/se\/.+\.mp3$/);
    }
  });

  it('ファンファーレ（ランクアップ・昇格試験を受けられる・ルートコーズ撃破）のあいだは曲を小さくする。ほかの効果音では小さくしない', () => {
    const ducking = Object.entries(SOUNDS).filter(([, s]) => 'duck' in s && s.duck).map(([id]) => id).sort();
    expect(ducking).toEqual(['bossDown', 'examReady', 'rankup']);
  });

  it('曲を小さくしているあいだは元の15%の音量、終わったら元の音量（ファンファーレと曲の調がぶつからないように）', () => {
    expect(musicLevel(0.6, 1000, 2000)).toBeCloseTo(0.09);
    expect(musicLevel(0.6, 2000, 2000)).toBe(0.6);
    expect(musicLevel(0.6, 3000, 0)).toBe(0.6);
  });

  it('★4・★5のカードを手に入れたときは、レアカードのきらめきを鳴らす（★3まで・失わずにすんだときは、いつものカードの音）', () => {
    expect(cardSound(5, 'got')).toBe('rareCard');
    expect(cardSound(4, 'got')).toBe('rareCard');
    expect(cardSound(3, 'got')).toBe('card');
    expect(cardSound(5, 'kept')).toBe('card');
  });

  it('勝ったときの曲だけは、くり返さない', () => {
    expect(MUSIC.victory.loop).toBe(false);
    for (const [id, m] of Object.entries(MUSIC)) if (id !== 'victory') expect(m.loop, id).toBe(true);
  });
});

describe('場面ごとの曲', () => {
  it('タイトルまわりはタイトルの曲、ギルドの中の画面はギルドの曲', () => {
    expect(screenMusic('title')).toBe('title');
    expect(screenMusic('register')).toBe('title');
    for (const id of ['guild', 'shop', 'items', 'book', 'card', 'roster', 'wanted', 'exam', 'license', 'rankup']) expect(screenMusic(id), id).toBe('guild');
  });

  it('地図と地域の道のりは地図の曲、地下迷宮の合間は迷宮の曲、ボスの前はボスの曲', () => {
    expect(screenMusic('map')).toBe('map');
    expect(screenMusic('quests')).toBe('map');
    expect(screenMusic('delve')).toBe('dungeon');
    expect(screenMusic('boss')).toBe('boss');
  });

  it('エンディングはエンディングの曲（スタッフロールも）。ただしギルドの場面はギルドの曲', () => {
    expect(screenMusic('ending:ev_end_hill')).toBe('ending');
    expect(screenMusic('ending:bg_world_center.webp')).toBe('ending');
    expect(screenMusic('ending:credits')).toBe('ending');
    expect(screenMusic('ending:fin')).toBe('ending');
    expect(screenMusic('ending:bg_guild.png')).toBe('guild');
  });

  it('闘技場は闘技場だけの曲：入口・説明・記録はロビーの曲、入場と予選の結果は予選の曲（ほかの場面の曲を借りない）', () => {
    for (const id of ['arena', 'arena-talk', 'arena-records', 'arena-ranking']) expect(screenMusic(id), id).toBe('arenaLobby');
    for (const id of ['arena-entrance', 'arena-prelim']) expect(screenMusic(id), id).toBe('arenaPrelim');
    const others = Object.entries(MUSIC).filter(([id]) => !id.startsWith('arena')).map(([, m]) => m.file);
    for (const id of ['arenaLobby', 'arenaPrelim', 'arenaFinal'] as const) expect(others, id).not.toContain(MUSIC[id].file);
  });

  it('闘技場の戦いの曲：予選は予選の曲、決勝は決勝の曲', () => {
    expect(arenaMusic('prelim')).toBe('arenaPrelim');
    expect(arenaMusic('final')).toBe('arenaFinal');
    expect(battleMusic('arena')).toBe('arenaPrelim');
  });

  it('講座や結果のように、前の曲を続ける画面では何も返さない', () => {
    expect(screenMusic('lesson')).toBeUndefined();
    expect(screenMusic('result')).toBeUndefined();
  });

  it('戦闘の曲：ボスはボスの曲、最後のルートコーズは専用の曲、試験と適性検査は試験の曲、地下迷宮のふつうの階は迷宮の戦闘の曲（探索の曲とも地域の戦闘とも違う）、ほかは戦闘の曲', () => {
    const cases: [Parameters<typeof battleMusic>[0], MusicId][] = [
      ['quest', 'battle'], ['wanted', 'battle'], ['boss', 'boss'], ['final', 'finalBoss'], ['exam', 'exam'], ['check', 'exam'],
    ];
    for (const [kind, music] of cases) expect(battleMusic(kind), kind).toBe(music);
    expect(battleMusic('quest', true)).toBe('dungeonBattle');
    expect(MUSIC.dungeonBattle.file).not.toBe(MUSIC.dungeon.file);
    expect(MUSIC.dungeonBattle.file).not.toBe(MUSIC.battle.file);
    expect(battleMusic('boss', true)).toBe('boss');
  });
});

describe('最後のルートコーズの曲', () => {
  it('第1形態と第2形態は、地域のボスとも互いとも違う曲（どれもループする）', () => {
    const files = [MUSIC.boss.file, MUSIC.finalBoss.file, MUSIC.finalBoss2.file];
    expect(new Set(files).size).toBe(3);
    expect(MUSIC.finalBoss.loop && MUSIC.finalBoss2.loop).toBe(true);
  });
});

describe('音のオン・オフ', () => {
  it('保存が無い・壊れているときは、音楽も効果音もオン', () => {
    expect(parseAudioPrefs(null)).toEqual({ bgm: true, se: true });
    expect(parseAudioPrefs('{壊れた')).toEqual({ bgm: true, se: true });
  });

  it('保存した設定を読み戻せる', () => {
    expect(parseAudioPrefs(JSON.stringify({ bgm: false, se: true }))).toEqual({ bgm: false, se: true });
  });

  it('プレイテスト用の ?fx=off で開いたときは、音楽も効果音もオフにする', () => {
    expect(audioPrefsForQuery('?fx=off', { bgm: true, se: true })).toEqual({ bgm: false, se: false });
    expect(audioPrefsForQuery('?seed&fx=off', { bgm: true, se: false })).toEqual({ bgm: false, se: false });
  });

  it('?fx=off が無いときは、保存してある設定のまま', () => {
    expect(audioPrefsForQuery('', { bgm: true, se: false })).toEqual({ bgm: true, se: false });
    expect(audioPrefsForQuery('?fx=on', { bgm: false, se: false })).toEqual({ bgm: false, se: false });
  });

  it('切り替えは、両方オン → 両方オフ → 両方オン の順', () => {
    expect(toggleAudio({ bgm: true, se: true })).toEqual({ bgm: false, se: false });
    expect(toggleAudio({ bgm: false, se: false })).toEqual({ bgm: true, se: true });
    // 片方だけオフのときは、まず両方オンに戻す
    expect(toggleAudio({ bgm: false, se: true })).toEqual({ bgm: true, se: true });
  });
});
