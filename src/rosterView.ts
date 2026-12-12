// ギルド名簿の画面と、名簿・石碑に並べる行（自分とほかの転生者）
import { esc } from './html';
import { collectionRate } from './cards';
import { OTHERS, rosterRows, rosterTop, type Member, type RosterTab } from './roster';
import { boardOthers, defaultNet, meState, refreshBoard, setShare } from './online';
import { ABYSS_FLOORS, abyssOpen } from './dungeon';
import { HIDDEN_NAME } from './shared/record';
import { save } from './app';
import { render, currentScreen } from './screen';
import { playerName, nameOf, rankBadge, dimBg, backBtn } from './parts';
import { guild } from './guildView';

/** 自分の踏破の記録（名簿・石碑の行）。踏破していなければ dungeon は無い。奈落は1階でも倒していれば abyss がある */
const meWithDungeon = (): Member => {
  const { owned } = collectionRate(save);
  const t = save.tally;
  return { name: playerName(), rank: save.rank, points: save.points, cards: owned, me: true, ...(t.abyssBest > 0 ? { abyss: { best: t.abyssBest, at: t.abyssAt } } : {}), ...(t.dungeonLordQ > 0 ? { dungeon: { vows: t.dungeonVows, lordQ: t.dungeonLordQ } } : {}) };
};
export const dungeonRecord = (m: Member) => (m.dungeon ? `${m.dungeon.vows ? `誓約${m.dungeon.vows}つ` : '誓約なし'}・主を${m.dungeon.lordQ}問` : '');

/**
 * 名簿と石碑に並べるほかの転生者：決まった顔ぶれ（NPC）に、置き場から取った本物の転生者を混ぜる。
 * NPC は消さない（遊ぶ人が少ないうちに名簿がほぼ空になり、自分がすぐ1位になるため。docs/backend.md）
 */
const others = (): Member[] => [...OTHERS, ...boardOthers()];
/** 石碑の並び：踏破した転生者と自分（誓約が多いほど上、同じなら迷宮の主を早く倒したほど上） */
export const stoneRows = () => rosterRows('dungeon', others(), meWithDungeon(), collectionRate(save).total).map((member, i) => ({ no: i + 1, member }));
/** 奈落の石碑の並び：潜った転生者と自分（深いほど上、同じ階なら先に着いた人が上）。mine を渡すと、自分をその記録にして並べる（前の順位を出すため） */
export const abyssStoneRows = (mine?: Member['abyss']) => {
  const me = meWithDungeon();
  return rosterRows('abyss', others(), mine ? { ...me, abyss: mine } : me, collectionRate(save).total).map((member, i) => ({ no: i + 1, member }));
};
/** 奈落の記録の書き方（50階まで倒していれば踏破） */
export const abyssRecord = (m: Member) => (!m.abyss ? '' : m.abyss.best >= ABYSS_FLOORS ? '踏破' : `地下${m.abyss.best}階`);

// ===== 16 ギルド名簿 =====
// 貢献度・収集率・殿堂入りのタブで切り替える。並べ方は roster.ts
const ROSTER_TABS: [RosterTab, string][] = [['points', '貢献度'], ['cards', '収集率'], ['fame', '殿堂入り'], ['dungeon', '迷宮'], ['abyss', '奈落']];
/** 名簿に出すのは上位10人まで。自分がその外なら、区切りの下に自分の行を本当の順位で足す */
const ROSTER_LIMIT = 10;
/** いま開いている名簿のタブ（一覧を取り直して描き直すとき、押したタブに戻さないように） */
let rosterTab: RosterTab = 'points';
export function roster(tab: RosterTab = 'points') {
  rosterTab = tab;
  const { owned, total } = collectionRate(save);
  const me: Member = meWithDungeon();
  const rows = rosterRows(tab, others(), me, total);
  const view = rosterTop(rows, ROSTER_LIMIT);
  const nameCell = (x: Member) => (x.me ? `${nameOf()}（あなた）` : esc(x.name));
  const table = (valueHead: string, value: (x: Member) => string) => {
    const row = ({ no, member: x }: { no: number; member: Member }) =>
      `<div class="m-roster-row${x.me ? ' me' : ''}"><span>${no}</span><span>${nameCell(x)}</span><span>${rankBadge(x.rank, 'sm')}</span><span>${value(x)}</span><span>${x.cards}</span></div>`;
    return `
      <div class="m-roster-head"><span>#</span><span>名前</span><span>ランク</span><span>${valueHead}</span><span>カード</span></div>
      ${view.top.map(row).join('')}
      ${view.me ? `${view.gap ? '<div class="m-roster-gap" aria-hidden="true">⋮</div>' : ''}${row(view.me)}` : ''}`;
  };
  // 殿堂入りは、まだ誰もいないときも表の形のまま、空いていることと載る条件を出す
  const fameEmpty = `<div class="m-roster-empty">カードを ${total} 枚すべて集めると載る（いま ${owned} / ${total} 枚）</div>`;
  // 迷宮：踏破した人だけ。自分がまだなら、載る条件を下に出す
  const dungeonNote = me.dungeon ? '' : '<div class="m-roster-empty">地下迷宮を踏破すると載る。誓約が多いほど、迷宮の主を早く倒すほど上</div>';
  // 列が狭いので、誓約の数と迷宮の主を倒した問題数を「4／5問」と短く出す（石碑では長く書く）
  const abyssNote = me.abyss ? '' : '<div class="m-roster-empty">奈落の大迷宮で1階でも突破すると載る。深く降りるほど上</div>';
  const body = tab === 'dungeon' ? table('誓約／主', x => (x.dungeon ? `${x.dungeon.vows}／${x.dungeon.lordQ}問` : '')) + dungeonNote
    : tab === 'abyss' ? table('最深', abyssRecord) + abyssNote
    : tab === 'fame' ? table('貢献度', x => x.points.toLocaleString()) + (rows.length ? '' : fameEmpty)
    : tab === 'cards' ? table('収集率', x => `${Math.floor((x.cards / total) * 100)}%`)
    : table('貢献度', x => x.points.toLocaleString());
  render('roster', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">ギルド名簿</div></div>
    <div class="window m-list m-roster">
      <div class="m-roster-tabs" role="tablist">${ROSTER_TABS.filter(([t]) => t !== 'abyss' || abyssOpen(save)).map(([t, label]) => `<button role="tab" data-act="tab" data-tab="${t}" aria-selected="${t === tab}"${t === tab ? ' class="on"' : ''}>${label}</button>`).join('')}</div>
      <div class="m-roster-body">${body}</div>
      ${shareRow()}
    </div>`, {
    back: () => guild(), tab: el => roster(el.dataset.tab as RosterTab),
    share: () => {
      const on = !meState(localStorage).share;
      // 置き場とのやりとりを待たずに、スイッチだけ先に動かす（押した手応え）
      const row = document.querySelector<HTMLElement>('[data-act="share"]');
      row?.setAttribute('aria-checked', String(on));
      const state = row?.querySelector('.m-switch-state');
      if (state) state.textContent = on ? '見せる' : '見せない';
      void setShare(on).then(() => currentScreen === 'roster' && roster(rosterTab));
    },
  });
  // 一覧が古ければ取り直し、変わったら描き直す（取れなければ、残っている一覧のまま）
  void refreshBoard().then(changed => changed && currentScreen === 'roster' && roster(rosterTab));
}

/** 名簿の下に置く「ほかの転生者に記録を見せる」の切りかえ（置き場が無い版では出さない） */
function shareRow(): string {
  if (!defaultNet().api) return '';
  const me = meState(localStorage);
  const hidden = me.share && !me.nameShown ? `<p>名前は「${HIDDEN_NAME}」で出ているよ</p>` : '';
  // スイッチの形にする（「記録を見せる：見せる」と同じ言葉が並び、どちらが今の状態か分かりにくかった）。言葉ごと行全体を押せる
  return `<div class="m-roster-share">${hidden}<button type="button" class="m-switch-row" data-act="share" role="switch" aria-checked="${me.share}">`
    + '<span class="m-switch-label">ほかの転生者に記録を見せる</span><span class="m-switch" aria-hidden="true"><span class="m-switch-knob"></span></span>'
    + `<b class="m-switch-state">${me.share ? '見せる' : '見せない'}</b></button></div>`;
}
