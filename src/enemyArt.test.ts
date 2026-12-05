import { describe, it, expect } from 'vitest';
import { REGIONS, FINAL_BOSS } from './content';
import { ENEMY_IDS, enemyArt, wantedArtId } from './enemyArt';

describe('敵の絵', () => {
  it('敵は49種類：地域（言の葉の書庫を含む）ごとにクエストの敵4体とボス、最後のルートコーズ、特別依頼2体、迷宮の主', () => {
    expect(ENEMY_IDS).toHaveLength(49);
    expect(new Set(ENEMY_IDS).size).toBe(49);
    for (const r of REGIONS) for (const q of [...r.quests, r.boss]) expect(ENEMY_IDS).toContain(q.id);
    expect(ENEMY_IDS).toEqual(expect.arrayContaining([FINAL_BOSS.id, 'special-ticket', 'special-crystal', 'dungeon-lord']));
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
