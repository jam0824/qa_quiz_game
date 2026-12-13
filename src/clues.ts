// 情報屋：まだ持っていないカードの手がかりを、賞金で買う。強くはならないので、賞金が余ったあとの使い道にする
// 討伐のカード：どの地域の何体目の、どの敵が落とすかが分かる
// 正解のカード：まだ正解していない問題を、掲示板に「手がかりの手配書」として貼る。まちがえると、はがされる（また買える）。
//   まだ正解していない問題がどれも自分の手配書にある（まちがえたことがある）ときは売らず、ただで移す
// 条件つきのカードは、手がかりにゲームの中でやることがそのまま書いてあるので売らない
// ほかに、コレクションのカードを1枚だけ（No.090 渡り鴉の羽根ペン）、クロウが売っている。クリアのころの賞金でぎりぎり買える値段にする
import type { Save } from './progress';
import { CARDS, cardHint, ownedCards, type Card } from './cards';
import { REGIONS } from './content';
import { gold } from './gold';

/** 値段（仮）：討伐のカードは一律、正解のカードはレア度1つにつき */
export const CLUE_PRICE = { hunt: 60, answer: 70 };

const isBoss = (c: Card) => c.source!.endsWith('-boss') || !REGIONS.some(r => r.quests.some(q => q.id === c.source));

/** 手がかりの値段。売っていないカードは null */
export function cluePrice(c: Card): number | null {
  if (c.kind === 'hunt') return isBoss(c) ? null : CLUE_PRICE.hunt;
  if (c.kind === 'answer') return CLUE_PRICE.answer * c.rarity;
  return null;
}

/** 正解のカードの問題のうち、正解ずみの数 */
export const clueProgress = (s: Save, c: Card) => ({ ok: c.questions!.filter(id => s.seen[id]?.ok).length, total: c.questions!.length });

/** 正解のカードの、手がかりの手配書が掲示板に貼ってあるか */
export const cluePosted = (s: Save, c: Card) => c.kind === 'answer' && c.questions!.some(id => s.clueWanted.includes(id));

/** 正解のカードの問題のうち、まだ正解していないもの */
const unsolved = (s: Save, c: Card) => c.questions!.filter(id => !s.seen[id]?.ok);
/** まだ正解していない問題のうち、まちがえたことがある（自分の手配書に貼ってある）もの */
const missed = (s: Save, c: Card) => unsolved(s, c).filter(id => s.seen[id]);

/**
 * 正解のカードの、まだ正解していない問題が、どれも自分の手配書に貼ってあるか。
 * そのときは情報屋は売らず、ただで手がかりの手配書に移せる（postOwnClue）。自分で一度出会った問題の手がかりに賞金を払わせないため
 */
export function onOwnBoard(s: Save, c: Card): boolean {
  if (c.kind !== 'answer' || ownedCards(s).includes(c.no) || cluePosted(s, c)) return false;
  const left = unsolved(s, c);
  return left.length > 0 && left.every(id => s.seen[id]);
}

/** 正解のカードの問題を、掲示板に手がかりの手配書として貼る */
const post = (s: Save, c: Card, money: number): Save => ({
  ...s, money, clues: s.clues.includes(c.no) ? s.clues : [...s.clues, c.no], clueWanted: [...s.clueWanted, ...unsolved(s, c)],
});

/** 手がかりを買う。売っていない・持っている・もう分かっている（貼ってある）・どれも自分の手配書にある・賞金が足りないときは null */
export function buyClue(s: Save, c: Card): Save | null {
  const price = cluePrice(c);
  if (price === null || s.money < price || ownedCards(s).includes(c.no)) return null;
  if (c.kind === 'hunt') return s.clues.includes(c.no) ? null : { ...s, money: s.money - price, clues: [...s.clues, c.no] };
  if (cluePosted(s, c) || onOwnBoard(s, c)) return null;
  return post(s, c, s.money - price);
}

/** まだ正解していない問題がどれも自分の手配書にあるとき、ただで手がかりの手配書に移す。そうでなければ null */
export function postOwnClue(s: Save, c: Card): Save | null {
  return onOwnBoard(s, c) ? post(s, c, s.money) : null;
}

/** 討伐のカードを落とす敵：「はじまりの草原の3体目」（台詞で言う）・「はじまりの草原（テストの基礎）の3体目」（ブックの手がかり）と、敵の名前 */
function dropper(c: Card) {
  const r = REGIONS.find(x => x.quests.some(q => q.id === c.source))!;
  const i = r.quests.findIndex(q => q.id === c.source);
  return { where: `${r.place}の${i + 1}体目`, region: `${r.place}（${r.label}）の${i + 1}体目`, name: r.quests[i].name };
}

/** 持っていない枠の手がかり。討伐のカードは、手がかりを買っていれば落とす敵まで出す */
export function clueText(s: Save, c: Card): string {
  if (c.kind !== 'hunt' || !s.clues.includes(c.no) || isBoss(c)) return cardHint(c);
  const d = dropper(c);
  return `${d.region}、${d.name}が落とす（倒すと半分の確率で落ちる）。拾ってギルドへ持ち帰る`;
}

/** 手がかりを買ったあとに、情報屋が言うこと（buyClue のあとの記録で呼ぶ） */
export function clueLine(s: Save, c: Card): string {
  if (c.kind === 'hunt') {
    const d = dropper(c);
    return `そいつを持ってるのは、${d.where}……${d.name}だ。倒しても落とすのは2回に1回ってとこだな。`;
  }
  const n = c.questions!.filter(id => s.clueWanted.includes(id)).length;
  return `その知識に絡む問題を、掲示板に${n}枚貼っておいた。全部正解すりゃ、カードはあんたのもんだ。`;
}

/**
 * 手がかりの手配書を討伐したあとに、女神が言うこと（答えたあとの記録で呼ぶ）。
 * 勝ったら、そのカードの問題があと何問か（全部正解ならそう言う）。負けたら、問題は自分の手配書に移っていて、そこから取り返せる
 */
export function clueHuntLine(s: Save, id: string, won: boolean): string {
  if (!won) return '手がかりの手配書ははがされて、あしたから自分の手配書に貼られるよ。解説を読んで、取り返そう！';
  const c = CARDS.find(x => x.kind === 'answer' && x.questions!.includes(id));
  const left = c ? c.questions!.filter(q => !s.seen[q]?.ok).length : 0;
  return left ? `つかまえた！ 手がかりの問題は、あと${left}問だよ。` : 'つかまえた！ 手がかりの問題は、これで全部正解だよ。';
}

/** 戦いで答えた問題のうち、手がかりの手配書の問題を外す（正解なら正解したことになり、まちがえたら、はがされる） */
export function settleClues(s: Save, answers: { id: string; correct: boolean }[]): Save {
  const clueWanted = s.clueWanted.filter(id => !answers.some(a => a.id === id));
  return clueWanted.length === s.clueWanted.length ? s : { ...s, clueWanted };
}

// ===== クロウから買うカード =====
/** クロウが売っているカードと値段。値段はクリアのころの手持ち（3回目のプレイテストで、地図と持ち枠を買ったあと 765〜1000）から決めた */
export const CROW_CARD = { name: '渡り鴉の羽根ペン', price: 800 };
export const crowCard: Card = CARDS.find(c => c.name === CROW_CARD.name)!;

/** クロウからカードを買う。賞金が足りないか、もう持っていれば null */
export function buyCrowCard(s: Save): Save | null {
  if (s.money < CROW_CARD.price || ownedCards(s).includes(crowCard.no)) return null;
  return { ...s, money: s.money - CROW_CARD.price, cards: [...s.cards, crowCard.no] };
}

// ===== 情報屋との取引の画面 =====
/** 取引の画面に出すこと：値段、何が手に入るか、足りない賞金（足りていれば0）、クロウの台詞 */
export type Offer = { price: number; what: string; short: number; line: string };

/** 手がかりか、クロウが売っているカードの取引。売っていないカードは null */
export function offerOf(s: Save, c: Card): Offer | null {
  const crow = c.no === crowCard.no;
  const price = crow ? CROW_CARD.price : cluePrice(c);
  if (price === null) return null;
  const short = Math.max(0, price - s.money);
  const what = crow
    ? 'このカードが手に入る'
    : c.kind === 'hunt'
      ? 'どの敵が落とすかが分かる'
      : `まだ正解していない${unsolved(s, c).length}問が、掲示板に貼られる${missed(s, c).length ? `（うち${missed(s, c).length}問は、自分の手配書から移す）` : ''}`;
  const line = short
    ? '……賞金が足りないな。稼いでから出直してきな。'
    : crow
      ? `こいつは売り物だ。オレが帳面を書くのに使ってる羽根ペンでな……${gold(price)}なら譲ってやる。`
      : c.kind === 'hunt'
        ? `そのカードを落とす奴なら知ってるぜ。${gold(price)}で教えてやる。`
        : `その知識に絡む問題なら、掲示板に貼ってやれる。${gold(price)}でどうだ。`;
  return { price, what, short, line };
}
