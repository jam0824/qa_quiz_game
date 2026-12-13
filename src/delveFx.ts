// 地下迷宮の画面（階のあいだ・部屋・ごほうび・行商人）で、HP・預かりの賞金・次の階の効き目が変わったら、その場で知らせる。
// 休憩所・回帰テストスイート・主の手前の休憩・イベントなど、どこで変わっても拾えるように、前に見せた値との差で出す
// （迷宮で回復しても、女神の一言と数字が変わるだけで気づきにくかった。2026-12-13、ユーザー）
import { delveChanges, type Delve } from './dungeon';
import { playSe } from './audio';
import { setText, shake } from './effects';
import { game } from './app';

/** 前に見せた潜り（読み込み直した直後は無い。そのときは何も出さない） */
let seen: Delve | null = null;
/** 戦いのあとなど、画面の外で変わったときの「前に見せた値」を決める */
export const markDelveSeen = (d: Delve | null) => {
  seen = d;
};

/** 画面の中の、ある見出しの行（HP・預かりの賞金） */
const rowOf = (label: string) => [...document.querySelectorAll<HTMLElement>('#screen .m-stat, #screen .m-dshop-purse')].find(el => el.textContent?.includes(label));

/** 数字を、その行（無ければ画面の上）から浮かせて消す */
function floatAt(row: HTMLElement | undefined, cls: string, fill: (el: HTMLElement) => void) {
  const g = game.getBoundingClientRect();
  const r = row?.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `m-delve-pop ${cls}`;
  fill(el);
  el.style.left = `${r ? r.right - g.left - 8 : g.width / 2}px`;
  el.style.top = `${r ? r.top - g.top + r.height / 2 : g.height * 0.18}px`;
  game.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  if (row) {
    row.classList.remove('m-stat-flash', 'up', 'down');
    void row.offsetWidth;
    row.classList.add('m-stat-flash', cls.includes('down') ? 'down' : 'up');
  }
}

/** 画面を出したあとに呼ぶ：前に見せた値との差を知らせ、いまの値を覚える */
export function delveFx(d: Delve) {
  const prev = seen;
  seen = d;
  if (!prev) return;
  const c = delveChanges(prev, d);
  if (c.hp) {
    playSe(c.hp > 0 ? 'heal' : 'damage');
    floatAt(rowOf('HP'), `hp ${c.hp > 0 ? 'up' : 'down'}`, el => {
      el.innerHTML = '<small>HP</small><span></span>';
      setText(el.querySelector('span')!, `${c.hp > 0 ? '+' : ''}${c.hp}`, c.hp > 0 ? 'heal-pop' : 'player-damage');
    });
    if (c.hp < 0) shake(game, 8, 300);
  }
  if (c.money) {
    if (c.money > 0 && !c.hp) playSe('coin');
    floatAt(rowOf('預かり'), `money ${c.money > 0 ? 'up' : 'down'}`, el => (el.textContent = `${c.money > 0 ? '+' : '−'}${Math.abs(c.money)}G`));
  }
  c.added.forEach((name, i) => {
    window.setTimeout(() => {
      playSe('relic');
      floatAt(undefined, 'next', el => (el.innerHTML = `<small>次の階</small>${name}`));
    }, 250 + i * 450);
  });
}
