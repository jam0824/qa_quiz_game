import { describe, it, expect } from 'vitest';
import { REGIONS, FINAL_BOSS, DUNGEON_BG, FINAL_BG, DUNGEON_PLACE_BG, ABYSS_BG, ABYSS_PLACE_BG } from './content';
import { ROOMS, ABYSS_LORDS } from './dungeon';
import { ENEMY_IDS, enemyArt, wantedArtId } from './enemyArt';

describe('敵の絵', () => {
  it('敵の絵は56種類：地域（言の葉の書庫を含む）ごとにクエストの敵4体とボス、最後のルートコーズ（第2形態も）、特別依頼2体、迷宮の主、迷宮の宝箱、奈落の主5体', () => {
    expect(ENEMY_IDS).toHaveLength(56);
    expect(new Set(ENEMY_IDS).size).toBe(56);
    expect(ENEMY_IDS).toEqual(expect.arrayContaining(ABYSS_LORDS.map(l => l.art)));
    for (const r of REGIONS) for (const q of [...r.quests, r.boss]) expect(ENEMY_IDS).toContain(q.id);
    expect(ENEMY_IDS).toEqual(expect.arrayContaining([FINAL_BOSS.id, 'final-boss2', 'special-ticket', 'special-crystal', 'dungeon-lord', 'dungeon-chest']));
  });

  it('ふだん・攻撃・やられの3枚の絵の場所', () => {
    expect(enemyArt('basic-1')).toBe('enemies/basic-1.webp');
    expect(enemyArt('basic-1', 'attack')).toBe('enemies/basic-1_attack.webp');
    expect(enemyArt('basic-1', 'hurt')).toBe('enemies/basic-1_hurt.webp');
  });

  it('どの敵にも3枚の絵がそろっている', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/enemies/*.webp')).map(f => f.replace('../public/assets/', '')));
    const missing = ENEMY_IDS.flatMap(id => (['idle', 'attack', 'hurt'] as const).map(p => enemyArt(id, p))).filter(path => !files.has(path));
    expect(missing).toEqual([]);
  });

  it('手配書のバグは、その問題の地域のクエストの敵から、問題ごとに決まった1体', () => {
    const quests = REGIONS.find(r => r.genre === 'ai')!.quests.map(q => q.id);
    const ids = ['ai-1', 'ai-2', 'cai-3', 'genai-4', 'ai-5'].map(id => wantedArtId(id, 'ai'));
    for (const id of ids) expect(quests).toContain(id);
    expect(wantedArtId('cai-3', 'ai')).toBe(wantedArtId('cai-3', 'ai'));
    expect(new Set(ids).size).toBeGreaterThan(1);
  });
});

describe('戦闘の背景', () => {
  it('地域・地下迷宮・世界の中心ごとに、ほかと違う背景の絵があり、その画像ファイルが public/assets にある', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/bg_*.{png,webp}')).map(f => f.replace('../public/assets/', '')));
    const bgs = [...REGIONS.map(r => r.bg), DUNGEON_BG, FINAL_BG];
    expect(new Set(bgs).size).toBe(bgs.length);
    for (const bg of bgs) expect(files.has(bg), bg).toBe(true);
  });

  it('次の部屋を選ぶカードの絵が、部屋の種類ごとに別々にあり、その画像ファイルが public/assets にある', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/dungeon/door_*.webp')).map(f => f.replace('../public/assets/', '')));
    const doors = Object.values(ROOMS).map(r => r.door);
    expect(new Set(doors).size).toBe(doors.length);
    for (const door of doors) expect(files.has(door), door).toBe(true);
  });

  it('地下迷宮の場所（入口・休憩所・行商人・宝箱・イベント・分野の扉・迷宮の主）ごとに、迷宮の通路とは違う背景の絵がある', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/bg_*.{png,webp}')).map(f => f.replace('../public/assets/', '')));
    const bgs = [DUNGEON_BG, ...Object.values(DUNGEON_PLACE_BG)];
    expect(new Set(bgs).size).toBe(bgs.length);
    for (const bg of bgs) expect(files.has(bg), bg).toBe(true);
  });

  it('奈落の大迷宮は、通路と場所ごとの背景を地下迷宮とは別に描いてある', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/bg_*.{png,webp}')).map(f => f.replace('../public/assets/', '')));
    const bgs = [ABYSS_BG, ...Object.values(ABYSS_PLACE_BG)];
    const dungeon = new Set([DUNGEON_BG, ...Object.values(DUNGEON_PLACE_BG)]);
    expect(new Set(bgs).size).toBe(bgs.length);
    for (const bg of bgs) expect(files.has(bg) && !dungeon.has(bg), bg).toBe(true);
  });

  it('奈落の大迷宮の扉のカードの絵が、部屋の種類ごとにある', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/abyss/door_*.webp')).map(f => f.replace('../public/assets/', '')));
    for (const r of Object.values(ROOMS)) expect(files.has(r.door.replace(/^dungeon\//, 'abyss/')), r.door).toBe(true);
  });
});
