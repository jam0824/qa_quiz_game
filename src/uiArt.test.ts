import { describe, it, expect } from 'vitest';
import { CLERK_FACES, CLERK_MOODS, CLERK_STANDS, FACE_ICONS, GODDESS_STANDS, MARKS, MENU_ICONS, RANK_EMBLEMS, STAT_ICONS, UI_ART } from './uiArt';
import { RANKS } from './progress';
import { MOODS } from './goddess';

describe('画面の飾りの絵', () => {
  it('タイトルのロゴ・適性検査の水晶・交換所の品の絵がある', () => {
    expect(UI_ART).toMatchObject({
      logo: 'title_logo.webp',
      crystal: 'crystal.webp',
      pack: 'shop_pack.webp',
      slots: 'shop_slots.webp',
      oldmap: 'shop_oldmap.webp',
      invite: 'shop_invite.webp',
    });
  });

  it('タイトル画面に女神の絵がある', () => {
    expect(UI_ART).toMatchObject({ titleGoddess: 'title_goddess.webp' });
  });

  it('世界地図のまわりに敷く、地図と同じ紙のテクスチャがある', () => {
    expect(UI_ART).toMatchObject({ mapPaper: 'map_paper.webp' });
  });

  it('賞金の金貨・結果の見出しの帯（勝ち・負け）がある', () => {
    expect(UI_ART).toMatchObject({ coin: 'coin.webp', ribbonWin: 'ribbon_win.webp', ribbonLose: 'ribbon_lose.webp' });
  });

  it('掲示板の区切りの見出しの木の板と、横に置く札（「挑戦は一度きり」）がある', () => {
    expect(UI_ART).toMatchObject({ plank: 'plank_heading.webp', labelOnce: 'label_once.webp' });
  });

  it('7つのランクそれぞれに紋章の絵がある（英字も絵の中に描いてある）', () => {
    expect(Object.keys(RANK_EMBLEMS)).toEqual([...RANKS]);
    for (const r of RANKS) expect(RANK_EMBLEMS[r]).toBe(`rank_${r}.webp`);
  });

  it('ギルドのメニューは、行き先ごとに違う絵がつく', () => {
    expect(Object.keys(MENU_ICONS).sort()).toEqual(['book', 'card', 'exam', 'map', 'review', 'roster', 'shop', 'wanted', 'items', 'arena', 'howto'].sort());
    expect(new Set(Object.values(MENU_ICONS)).size).toBe(Object.keys(MENU_ICONS).length);
  });

  it('文の横に置く記号（鍵・王冠・音・捨てる・栞・トロフィー）は絵にする（端末ごとに絵の違う絵文字を使わない）', () => {
    expect(Object.keys(MARKS).sort()).toEqual(['bookmark', 'crown', 'lock', 'soundOff', 'soundOn', 'trash', 'trophy']);
  });

  it('結果の表の行の頭に置く記号（正解・連続正解・貢献度・HP・カード・賞金）がある', () => {
    expect(STAT_ICONS).toEqual({
      check: 'mark_check.webp', flame: 'mark_flame.webp', merit: 'mark_merit.webp',
      heart: 'mark_heart.webp', cards: 'mark_cards.webp', coin: 'coin.webp',
    });
  });

  it('女神は表情ごとに、全身の立ち絵と、会話の窓に出す顔のアイコンがある（受付の顔のアイコンも）', () => {
    expect(Object.keys(GODDESS_STANDS)).toEqual([...MOODS]);
    for (const m of MOODS) {
      expect(GODDESS_STANDS[m]).toBe(`goddess_stand_${m}.webp`);
      expect(FACE_ICONS[m]).toBe(`face_goddess_${m}.webp`);
    }
    expect(FACE_ICONS.clerk).toBe('face_clerk.webp');
  });

  it('受付（ミーナ）は表情ごとに、全身の立ち絵と、会話の窓に出す顔のアイコンがある（笑顔は最初の絵）', () => {
    expect(Object.keys(CLERK_STANDS)).toEqual([...CLERK_MOODS]);
    expect(Object.keys(CLERK_FACES)).toEqual([...CLERK_MOODS]);
    expect(CLERK_STANDS.smile).toBe('receptionist_stand.webp');
    expect(CLERK_FACES.smile).toBe(FACE_ICONS.clerk);
    expect(new Set(Object.values(CLERK_STANDS)).size).toBe(CLERK_MOODS.length);
    expect(new Set(Object.values(CLERK_FACES)).size).toBe(CLERK_MOODS.length);
  });

  it('絵のファイルがそろっている', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/*.webp')).map(f => f.replace('../public/assets/', '')));
    const missing = [...Object.values(UI_ART), ...Object.values(MENU_ICONS), ...Object.values(MARKS), ...Object.values(STAT_ICONS), ...Object.values(FACE_ICONS), ...Object.values(GODDESS_STANDS), ...Object.values(RANK_EMBLEMS), ...Object.values(CLERK_STANDS), ...Object.values(CLERK_FACES)].filter(path => !files.has(path));
    expect(missing).toEqual([]);
  });
});
