import { describe, it, expect } from 'vitest';
import { MARKS, MENU_ICONS, UI_ART } from './uiArt';

describe('画面の飾りの絵', () => {
  it('タイトルのロゴ・適性検査の水晶・交換所の品の絵がある', () => {
    expect(UI_ART).toMatchObject({
      logo: 'title_logo.webp',
      crystal: 'crystal.webp',
      pack: 'shop_pack.webp',
      slots: 'shop_slots.webp',
      oldmap: 'shop_oldmap.webp',
    });
  });

  it('賞金の金貨・結果の見出しの帯（勝ち・負け）がある', () => {
    expect(UI_ART).toMatchObject({ coin: 'coin.webp', ribbonWin: 'ribbon_win.webp', ribbonLose: 'ribbon_lose.webp' });
  });

  it('ギルドのメニューは、行き先ごとに違う絵がつく', () => {
    expect(Object.keys(MENU_ICONS).sort()).toEqual(['book', 'card', 'exam', 'map', 'roster', 'shop', 'wanted', 'items'].sort());
    expect(new Set(Object.values(MENU_ICONS)).size).toBe(Object.keys(MENU_ICONS).length);
  });

  it('文の横に置く記号（鍵・王冠・音・捨てる・栞・トロフィー）は絵にする（端末ごとに絵の違う絵文字を使わない）', () => {
    expect(Object.keys(MARKS).sort()).toEqual(['bookmark', 'crown', 'lock', 'soundOff', 'soundOn', 'trash', 'trophy']);
  });

  it('絵のファイルがそろっている', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/*.webp')).map(f => f.replace('../public/assets/', '')));
    const missing = [...Object.values(UI_ART), ...Object.values(MENU_ICONS), ...Object.values(MARKS)].filter(path => !files.has(path));
    expect(missing).toEqual([]);
  });
});
