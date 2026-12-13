// 地下迷宮の画面（階のあいだ・部屋・ごほうび・行商人）で、HP・預かりの賞金・次の階の効き目が変わったら、その場で知らせる。
// 休憩所・回帰テストスイート・主の手前の休憩・イベントなど、どこで変わっても拾えるように、前に見せた値との差で出す
// （迷宮で回復しても、女神の一言と数字が変わるだけで気づきにくかった。2026-12-13、ユーザー）
import { delveChanges, type Delve } from './dungeon';
import { playSe } from './audio';
import { setText, shake } from './effects';
import { game } from './app';
import { transition } from './screen';

/** 前に見せた潜り（無いときは何も出さない） */
let seen: Delve | null = null;
/**
 * 画面の外で見せた値を「前に見せた値」にする：戦いの結果の画面で見せた潜り（槌・回帰テストスイートの分を足したあと。
 * 戦いの終わりのHPにしていたころは、結果の画面で見せた増えた分を、次の画面でもう一度浮かべた。54回目のプレイテスト）・
 * 読み込み直して再開した潜り・新しい潜りの入口（null）
 */
export const markDelveSeen = (d: Delve | null) => {
  seen = d;
};

/** 画面の幕が開いて、新しい画面の中身が入るまで待つ（描き直しは幕のあとなので、すぐ測ると前の画面の行を測った。54回目のプレイテスト） */
function afterShown(fn: () => void) {
  let waited = 0;
  const tick = () => {
    if (transition.busy && waited < 3000) {
      waited += 40;
      window.setTimeout(tick, 40);
      return;
    }
    fn();
  };
  window.setTimeout(tick, 0);
}

/** 画面の中の、ある見出しの行（HP・預かりの賞金）と、その数字の所。窓を流して見えていない行は使わない */
function valueOf(label: string): { row: HTMLElement; at: DOMRect } | undefined {
  const row = [...document.querySelectorAll<HTMLElement>('#screen .m-stat, #screen .m-dshop-purse')].find(el => el.textContent?.includes(label));
  if (!row) return undefined;
  // 行は横いっぱいに広いので、数字の要素の右から浮かせる（行の右の端からだと、数字から離れて音のボタンに重なった。54回目）
  const value = row.querySelector<HTMLElement>('dd, b') ?? row;
  const at = value.getBoundingClientRect();
  const g = game.getBoundingClientRect();
  // 行商人で窓を流して売ると、預かりの行が画面の外にあり、「+20G」も画面の外に出た（54回目）。見えなければ画面の上に出す
  const visible = at.width > 0 && at.top >= g.top && at.bottom <= g.bottom;
  return visible ? { row, at } : undefined;
}

/** 数字を、その行の数字の右（無ければ画面の上）から浮かせて消し、行を光らせる */
function floatAt(label: string | undefined, cls: string, fill: (el: HTMLElement) => void) {
  const g = game.getBoundingClientRect();
  const found = label ? valueOf(label) : undefined;
  const el = document.createElement('div');
  el.className = `m-delve-pop ${cls}${found ? '' : ' top'}`;
  fill(el);
  el.style.left = `${found ? found.at.right - g.left : g.width / 2}px`;
  el.style.top = `${found ? found.at.top - g.top + found.at.height / 2 : g.height * 0.18}px`;
  game.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  if (found) {
    found.row.classList.remove('m-stat-flash', 'up', 'down');
    void found.row.offsetWidth;
    found.row.classList.add('m-stat-flash', cls.includes('down') ? 'down' : 'up');
  }
}

/** 画面を出したあとに呼ぶ：前に見せた値との差を（幕が開いてから）知らせ、いまの値を覚える */
export function delveFx(d: Delve) {
  const prev = seen;
  seen = d;
  if (!prev) return;
  const c = delveChanges(prev, d);
  if (!c.hp && !c.money && !c.added.length) return;
  afterShown(() => {
    if (c.hp) {
      playSe(c.hp > 0 ? 'heal' : 'damage');
      floatAt('HP', `hp ${c.hp > 0 ? 'up' : 'down'}`, el => {
        el.innerHTML = '<small>HP</small><span></span>';
        setText(el.querySelector('span')!, `${c.hp > 0 ? '+' : ''}${c.hp}`, c.hp > 0 ? 'heal-pop' : 'player-damage');
      });
      if (c.hp < 0) shake(game, 8, 300);
    }
    if (c.money) {
      if (c.money > 0 && !c.hp) playSe('coin');
      floatAt('預かり', `money ${c.money > 0 ? 'up' : 'down'}`, el => (el.textContent = `${c.money > 0 ? '+' : '−'}${Math.abs(c.money)}G`));
    }
    c.added.forEach((name, i) => {
      window.setTimeout(() => {
        playSe('relic');
        floatAt(undefined, 'next', el => (el.innerHTML = `<small>次の階</small>${name}`));
      }, 250 + i * 450);
    });
  });
}
