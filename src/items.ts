// 道具のカード：賞金で束を買って手に入れ、持ち枠に入れておく。持ち枠のカードがそのまま連戦の手札になる
// コレクションのカードとは別のもの。使うとなくなる
import { SLOTS, SELL_PRICE, bankRun, type Run, type Save } from './progress';
import { newCards, type Card } from './cards';

export { SLOTS, SELL_PRICE };

export type ItemId = 'cut' | 'debugger' | 'retry' | 'laststand' | 'firstaid' | 'insurance' | 'snapshot';

/**
 * 使う場面：battle 戦闘中に問題が出ているとき、between 戦闘中と、連戦で敵を倒したあと（応急手当）、
 * home 連戦の途中でギルドへ帰るとき、passive 持っているだけで効く
 */
export type ItemTiming = 'battle' | 'between' | 'home' | 'passive';

export type Item = {
  name: string;
  /** 効き目（持ち物とショップに出す） */
  effect: string;
  timing: ItemTiming;
  /** 束から出やすさ（大きいほど出やすい） */
  weight: number;
  image: string;
};

// 応急手当 16→24・スナップショット 8→12（2026-12-16、ユーザー）。正答率7割の遊び手は上級の地域の連戦で HP が持たず、
// 立て直しの道具が束からほとんど出なかった（62・63回目のプレイテスト）。試算では上級の地域1つの出発が 8.5→7.3回。
// これより上げても、持ち枠とお金で持ちきれず、ほとんど変わらない
export const ITEMS: Record<ItemId, Item> = {
  cut: {
    name: '切り分け', timing: 'battle', weight: 24, image: 'items/cut.webp',
    effect: 'まちがいの選択肢を2つ消す（3択なら1つ）',
  },
  debugger: {
    name: 'デバッガ', timing: 'battle', weight: 22, image: 'items/debugger.webp',
    effect: 'いまの問題の制限時間を止める。止めた問題はクリティカルにならない',
  },
  retry: {
    name: 'リトライ', timing: 'battle', weight: 18, image: 'items/retry.webp',
    effect: '戦闘中に押して準備しておくと、そのあと最初にまちがえたとき1回だけ、ダメージを受けずに答え直せる',
  },
  laststand: {
    name: '背水', timing: 'battle', weight: 12, image: 'items/laststand.webp',
    effect: 'HPが3割以下のとき、作戦を選ぶ前に使う。その1問だけ、守ると倒れずにHP1で踏みとどまり、攻めると与えるダメージが3倍になる',
  },
  firstaid: {
    name: '応急手当', timing: 'between', weight: 24, image: 'items/firstaid.webp',
    effect: 'HPが30回復する',
  },
  insurance: {
    name: '保険', timing: 'passive', weight: 12, image: 'items/insurance.webp',
    effect: '連戦で倒れたとき、拾ったカードのうちレア度がいちばん高い1枚を守って持ち帰る',
  },
  snapshot: {
    name: 'スナップショット', timing: 'home', weight: 12, image: 'items/snapshot.webp',
    effect: '連戦の途中で帰っても、次の出発をその続きの敵から始められる',
  },
};

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

/** 応急手当を戦いの中で使える戦い：HP を持ち越す地域の連戦と迷宮（クエスト・ボス）と、最後のルートコーズ。手配書の1問勝負と闘技場では使わない */
const FIRST_AID_KINDS = ['quest', 'boss', 'final'];
/**
 * 戦いの中で手札として使えるか。戦闘中のカードと、応急手当（HP を持ち越す戦いだけ）。
 * 応急手当ははじめ最後のルートコーズだけだった（38回目のプレイテスト）。地域の連戦でも使えるようにした（2026-12-19、ユーザー）：
 * 手当を使いきれば「帰るか進むか」の迷いは戻り、持っていても「今使うか、もう1問耐えるか」で迷う。
 * 試算（7割、100回）では上級のボスの勝率が 4〜13 ポイント上がり、S までに答える数は変わらなかった
 */
export const usableInBattle = (id: ItemId, kind: string) => ITEMS[id].timing === 'battle' || (id === 'firstaid' && FIRST_AID_KINDS.includes(kind));
/**
 * 戦闘の手札の並び：使えるカードを、同じ種類は1つのボタンにまとめる（i は最初の1枚の位置、n は枚数）。
 * 1枚ずつ並べると、持ち枠6つで縦持ちの手札が2段になり、そのぶん戦場が低くなって、答えに要る図が切れた（60回目のプレイテスト）
 */
export function battleHand(hand: ItemId[], kind: string): { id: ItemId; i: number; n: number }[] {
  const groups: { id: ItemId; i: number; n: number }[] = [];
  hand.forEach((id, i) => {
    if (!usableInBattle(id, kind)) return;
    const g = groups.find(x => x.id === id);
    if (g) g.n++;
    else groups.push({ id, i, n: 1 });
  });
  return groups;
}

/** 応急手当で回復するHP */
export const FIRST_AID_HP = 30;
/** 束：1つの値段と、出てくる枚数 */
export const PACK = { price: 60, size: 3 };
const SLOT_PRICES = [200, 350, 500];

/** 持ち枠を1つ広げる値段。もう広げられなければ null */
export const slotPrice = (slots: number): number | null => (slots >= SLOTS.max ? null : SLOT_PRICES[slots - SLOTS.start] ?? null);

/** 束から1枚引く（出やすさの重みつき） */
export function drawItem(rng: () => number = Math.random): ItemId {
  const total = ITEM_IDS.reduce((n, id) => n + ITEMS[id].weight, 0);
  let r = rng() * total;
  for (const id of ITEM_IDS) {
    r -= ITEMS[id].weight;
    if (r < 0) return id;
  }
  return ITEM_IDS[ITEM_IDS.length - 1];
}

/**
 * 束を買う。出たカードはいったん全部持ち物に入る（枠を超えたら、そのあと sellItems で手放すカードを選ぶ）。
 * 賞金が足りなければ null
 */
export function buyPack(s: Save, rng: () => number = Math.random): { save: Save; drawn: ItemId[] } | null {
  if (s.money < PACK.price) return null;
  const drawn = Array.from({ length: PACK.size }, () => drawItem(rng));
  return { save: { ...s, money: s.money - PACK.price, items: [...s.items, ...drawn] }, drawn };
}

/** 持ち枠を1つ広げる。賞金が足りないか、もう広げられなければ null */
export function buySlot(s: Save): Save | null {
  const price = slotPrice(s.slots);
  if (price === null || s.money < price) return null;
  return { ...s, money: s.money - price, slots: s.slots + 1 };
}

/** 選んだカード（持ち物の中の位置）を手放して、1枚につき少しの賞金にする */
export function sellItems(s: Save, indexes: number[]): Save {
  const drop = new Set(indexes.filter(i => i >= 0 && i < s.items.length));
  return { ...s, items: s.items.filter((_, i) => !drop.has(i)), money: s.money + drop.size * SELL_PRICE };
}

/** その種類のカードを1枚使う。持っていなければ何も変えない */
export function useItem(s: Save, id: ItemId): Save {
  const i = s.items.indexOf(id);
  if (i < 0) return s;
  return { ...s, items: s.items.filter((_, k) => k !== i), tally: { ...s.tally, itemsUsed: s.tally.itemsUsed + 1 } };
}

/**
 * 連戦で倒れたとき：保険を持っていれば1枚使い、拾った新しいカードのうちレア度がいちばん高い1枚を持ち帰る
 * （同じレア度なら、あとで拾ったほう）。新しいカードを拾っていなければ、保険は使わない
 */
export function fallWithInsurance(s: Save, run: Run): { save: Save; kept?: Card } {
  if (!s.items.includes('insurance')) return { save: s };
  const pending = newCards(s, bankRun(s, run));
  if (!pending.length) return { save: s };
  const kept = pending.reduce((best, c) => (c.rarity >= best.rarity ? c : best));
  return { save: bankRun(useItem(s, 'insurance'), { ...run, loot: [kept.source!], money: 0, fromStart: false }), kept };
}

// ===== 束を開けたあと：出たカードを持ち枠か捨てる枠へ入れる =====
// 持ち枠（いまの持ち物）・置き場（束から出たカード）・捨てる枠の3か所のあいだで、カードをドラッグして動かす。
// いつでも決められる。持ち枠のカードが持ち物になり、捨てる枠と置き場に残ったカードは売る

export type Zone = 'slot' | 'tray' | 'trash';
export type Spot = { zone: Zone; index: number };
export type Arrange = {
  /** 持ち枠（枠の数だけ。空いた枠は null） */
  slots: (ItemId | null)[];
  /** 置き場（束から出たカード。動かしたあとの場所は null） */
  tray: (ItemId | null)[];
  /** 捨てる枠（何枚でも入る） */
  trash: ItemId[];
};

/** 束を開けた直後の並び。buyPack で持ち物の後ろに足された drawn 枚が置き場に出る */
export function startArrange(s: Save, drawn: number): Arrange {
  const old = s.items.slice(0, s.items.length - drawn);
  const slots: (ItemId | null)[] = Array.from({ length: s.slots }, (_, i) => old[i] ?? null);
  return { slots, tray: [...old.slice(s.slots), ...s.items.slice(s.items.length - drawn)], trash: [] };
}

/** 持ち枠・置き場の場所の名前から、並びの中の配列の名前へ */
const LIST = { slot: 'slots', tray: 'tray' } as const;
const cardAt = (a: Arrange, p: Spot): ItemId | null => (p.zone === 'trash' ? a.trash[p.index] : a[LIST[p.zone]][p.index]) ?? null;

/**
 * from のカードを to へ動かす。to にカードがあれば入れ替える（from が捨てる枠なら、入っていたカードは捨てる枠へ）。
 * 捨てる枠へは何枚でも入る
 */
export function moveCard(a: Arrange, from: Spot, to: Spot): Arrange {
  const card = cardAt(a, from);
  if (!card || (from.zone === to.zone && (from.index === to.index || to.zone === 'trash'))) return a;
  const next: Arrange = { slots: [...a.slots], tray: [...a.tray], trash: [...a.trash] };
  if (from.zone === 'trash') next.trash.splice(from.index, 1);
  if (to.zone === 'trash') {
    if (from.zone !== 'trash') next[LIST[from.zone]][from.index] = null;
    next.trash.push(card);
    return next;
  }
  const occupant = next[LIST[to.zone]][to.index];
  next[LIST[to.zone]][to.index] = card;
  if (from.zone === 'trash') {
    if (occupant) next.trash.push(occupant);
  } else next[LIST[from.zone]][from.index] = occupant;
  return next;
}

/** 空き枠に全部入れる：置き場のカードを、空いた枠へ左から順に入れる（入りきらなければ置き場に残る） */
export function fillEmpty(a: Arrange): Arrange {
  let next = a;
  a.tray.forEach((card, i) => {
    const empty = next.slots.indexOf(null);
    if (card && empty >= 0) next = moveCard(next, { zone: 'tray', index: i }, { zone: 'slot', index: empty });
  });
  return next;
}

/** 束を開けた直後：空き枠に置き場の全部が入るなら、はじめから入れて置き場をなくす（ドラッグしなくて済む）。入りきらなければそのまま */
export function autoArrange(a: Arrange): Arrange {
  const cards = a.tray.filter(Boolean).length;
  if (a.slots.filter(c => c === null).length < cards) return a;
  return { ...fillEmpty(a), tray: [] };
}

/** 置き場に残っているカード（決めると売る） */
export const leftInTray = (a: Arrange) => a.tray.filter((c): c is ItemId => c !== null);

/** 決めると売るカード：捨てる枠のカードと、置き場に残ったカード */
export const toSell = (a: Arrange) => [...a.trash, ...leftInTray(a)];

/** 並びを決める：持ち枠のカードが（並べた順に）持ち物になり、捨てる枠と置き場に残ったカードは1枚につき少しの賞金になる */
export function finishArrange(s: Save, a: Arrange): Save {
  return { ...s, items: a.slots.filter((c): c is ItemId => c !== null), money: s.money + toSell(a).length * SELL_PRICE };
}
