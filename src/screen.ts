// 画面を出す土台：画面を描く（render）・戦闘の画面へ切り替える（fight）・画面の上に重ねる窓（overlay）・お知らせ
import { runBattle, type BattleOptions, type BattleOutcome } from './battleView';
import { battleMusic, playMusic, playSe, screenMusic } from './audio';
import { ALL_QUESTIONS } from './pool';
import { openToPlayer, unseenForms } from './forms';
import { recordAnswers, tallyBattle } from './progress';
import { createTransition, fadeFor } from './transition';
import { useItem } from './items';
import { settleClues } from './clues';
import { payBounties, type Hunt } from './wanted';
import { coachDue, coachLearn } from './coach';
import { game, FX, screen, cardPops, toasts, save, persist } from './app';
import { showCardPops, CARD_POP_DELAY_MS } from './pops';
import { HOLD_MS } from './tapGuard';
import { keepPops } from './popStore';

/**
 * 戦闘の画面を出す・下げる。下げているあいだは戦場と下の窓を inert にする（ギルドや闘技場の下に見えないまま残り、
 * Tab と Enter で前の問題の「まちがいを報告」や出典の PDF が開いた。33回目のプレイテスト）
 */
function setInBattle(on: boolean) {
  game.classList.toggle('in-battle', on);
  for (const id of ['field', 'hud']) document.getElementById(id)!.inert = !on;
}
/** 画面が変わるときは黒（白い空間・昇格・エンディングは白）の幕でフェードする */
export const transition = createTransition(document.getElementById('curtain')!, { enabled: () => FX });
/** いま出している画面の ID（戦闘の中は 'battle'） */
export let currentScreen: string | undefined;

export type Handlers = Record<string, (el: HTMLElement) => void>;

/**
 * 二度押し止め：held.until（performance.now()）までは、held.acts に当たるボタンを押しても何もしない。
 * 同じ画面の描き直しには幕が無く、描き直した同じ場所のボタン（次のカードの「売る」・次の値段の「広げる」・次の階の扉）を
 * 二度目の押しが押して、見ていないカードを売ったり、持ち枠が2段広がったり、扉を選んだりした（41・42回目のプレイテスト）
 */
let held: { until: number; acts: (act: string) => boolean } = { until: 0, acts: () => false };
export { HOLD_MS };
/**
 * お金やカードが動くボタンを押したあとに呼ぶ（描き直した画面で、すぐ次の押しを受け付けない）。
 * acts は止めるボタン（data-act）。カードを選ぶ押しまで止めると、選んだつもりのカードではなく前に選ばれていたカードを
 * 次の「売る」で売ってしまったので、止めるのは同じボタンだけにする（42回目のプレイテスト）。省くと全部のボタンを止める
 */
export const holdClicks = (acts: (act: string) => boolean = () => true) => {
  held = { until: performance.now() + HOLD_MS, acts };
};
const isHeld = (act: string) => performance.now() < held.until && held.acts(act);
/** 止めているあいだに画面が入れかわったら、入れかわったときから数え直す（幕のあいだに 0.5秒が減り、見えてから0.3秒ほどで押せた。44回目のプレイテスト） */
const restartHold = () => {
  if (performance.now() < held.until) held = { ...held, until: performance.now() + HOLD_MS };
};

/**
 * 画面を描き、data-act の付いた要素が押されたら handlers の同じ名前の関数を呼ぶ。
 * 描いたあとに画面の要素をさわる処理は onShown に渡す（フェードのあいだは、まだ前の画面が出ているため）
 */
export function render(id: string, html: string, handlers: Handlers = {}, onShown?: () => void) {
  // まだ出していない知らせを残す（出すのは画面を描いたあと。そのあいだに閉じても、次の「つづきから」で出す。src/popStore.ts）
  if (cardPops.length) keepPops(cardPops);
  const fade = fadeFor(currentScreen, id);
  currentScreen = id;
  playMusic(screenMusic(id));
  void transition.run(fade, () => {
    setInBattle(false);
    restartHold();
    screen.dataset.screen = id;
    screen.innerHTML = html;
    measureTalk();
    screen.querySelectorAll<HTMLElement>('[data-act]').forEach(el =>
      el.addEventListener('click', () => {
        const fn = handlers[el.dataset.act!];
        // 入れかわって消えた画面のボタンは何もしない（「地上へ帰る？」の「帰る」を続けて2回押すと、ギルドに入れかわったあとの2回目でも
        // 預かりの賞金を受け取り、所持金に2回入った。48回目のプレイテスト）
        if (fn && el.isConnected && !(el as HTMLButtonElement).disabled && !transition.busy && !isHeld(el.dataset.act!)) {
          playSe('select');
          fn(el);
        }
      }),
    );
    screen.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
    onShown?.();
    showToasts();
  }).then(() => {
    if (!cardPops.length) return;
    // 出すまでの間に、後ろの画面のボタンを押して先へ進めないようにする
    screen.inert = true;
    setTimeout(() => void showCardPops(), CARD_POP_DELAY_MS);
  });
}

/**
 * 下の会話の窓の高さを測って --talk-h に入れる。縦に長い窓（.m-tall）は、会話の窓の上までに収め、入りきらなければ中を流す。
 * 会話の窓の高さは台詞の行数で変わるので、画面を出すたびに測る
 */
function measureTalk() {
  const talk = screen.querySelector<HTMLElement>(':scope > .m-bottom');
  const h = talk ? screen.getBoundingClientRect().bottom - talk.getBoundingClientRect().top : 0;
  screen.style.setProperty('--talk-h', `${Math.ceil(h)}px`);
}
addEventListener('resize', measureTalk);

/** たまったお知らせを、画面の上に順に出して消す */
function showToasts() {
  if (!toasts.length) return;
  let box = document.querySelector<HTMLElement>('.m-toasts');
  if (!box) {
    box = document.createElement('div');
    box.className = 'm-toasts';
    document.body.append(box);
  }
  for (const [i, html] of toasts.splice(0).entries()) {
    const t = document.createElement('div');
    t.className = 'm-toast';
    t.style.animationDelay = `${i * 0.35}s, ${4 + i * 0.35}s`;
    t.innerHTML = html;
    box.append(t);
    setTimeout(() => t.remove(), 4800 + i * 350);
  }
}

/** 戦いの結果と、その戦いで討伐した手配書 */
/** hunted は討伐した手配書、nearly は正解して、あと1回で討伐になった自分の手配書（src/wanted.ts の payBounties） */
export type Fought = BattleOutcome & { hunted: Hunt[]; nearly: string[] };

/** いちばん最後に戦った場所の背景（結果画面の後ろに出す） */
export let lastBg = 'bg_field.png';

/**
 * 戦闘の画面へ切り替えて戦う（幕・曲・戦場）。記録には何も書かない。
 * more は、幕が閉じて戦場を出すときに呼び、戦闘に足して渡すもの（そのときの記録から作る）を返す
 */
export async function showBattle(o: BattleOptions, more: () => Partial<BattleOptions> = () => ({})): Promise<BattleOutcome> {
  let battle!: Promise<BattleOutcome>;
  const fade = fadeFor(currentScreen, 'battle');
  currentScreen = 'battle';
  playMusic(o.music ?? battleMusic(o.kind));
  await transition.run(fade, () => {
    screen.innerHTML = '';
    setInBattle(true);
    battle = runBattle({ ...o, fx: FX, formHints: unseenForms(save.seen, ALL_QUESTIONS), ...more() });
  });
  return battle;
}

export async function fight(o: BattleOptions): Promise<Fought> {
  lastBg = o.kind === 'exam' || o.kind === 'check' ? 'bg_guild.png' : o.bg ?? 'bg_field.png';
  // 持ち枠の道具のカードが手札になる（試験と適性検査では使えない）
  const hand = o.kind === 'exam' || o.kind === 'check' ? undefined : save.items;
  const out = await showBattle(o, () => {
    // まだ出せない答え方の問題（ほかの地域の「2つ選べ」、草原の1周目の計算）は、どの戦いにも出さない
    const open = o.kind === 'check' ? o.questions : o.questions.filter(q => openToPlayer(save, q));
    return {
      questions: open.length ? open : o.questions, hand,
      // その場の案内：講座の窓の代わりに、仕組みが初めて出た場面で女神が指して教える（docs/teach_in_place.md）
      coach: { due: scene => coachDue(save, scene), learn: ids => persist(coachLearn(save, ids)) },
      solved: id => !!save.seen[id]?.ok, missed: id => save.seen[id]?.ok === false, onUseItem: id => persist(useItem(save, id)),
    };
  });
  if (o.kind === 'check') return { ...out, hunted: [], nearly: [] };
  // 手配書の問題に正解していたら賞金を払う（前にまちがえたかを見るので、答えを記録する前に）
  const paid = payBounties(save, out.answers);
  // 答えた問題を覚えておき、次からはまだ答えていない問題を先に出す。条件つきのカードのために戦いの記録も足す
  // 手がかりの手配書の問題に答えていたら外す（正解なら正解したことに、まちがえたら、はがされる）
  const s = recordAnswers(settleClues(paid.save, out.answers), out.answers);
  persist(tallyBattle(s, {
    kind: o.kind, won: out.won, hpLeft: out.state.playerHp, maxCombo: out.state.maxCombo,
    perfect: out.state.correctCount === out.state.answeredCount,
    hunts: paid.hunted.length, guildHunts: paid.hunted.filter(h => h.kind === 'guild').length,
  }));
  return { ...out, hunted: paid.hunted, nearly: paid.nearly };
}

/** 開いている重ねる窓を閉じる（後ろの画面の inert を戻す）。窓を開いたまま次の窓を開くときにも使う */
export let closeOverlay: (() => void) | null = null;
/** いまの画面の上に重ねる窓を出す。外側を押すか Esc で閉じる。data-pop の付いたボタンを押すと、窓を閉じてから handlers の同じ名前の関数を呼ぶ */
/**
 * 重ねる窓を開いているあいだ、後ろの画面（#screen のほかの子）を押せず、Tab の焦点も入らないようにする。戻す関数を返す
 * （見直しの窓・コレクションブックのカードの窓はこれを通っておらず、Tab で後ろのギルドのボタンへ抜け、Enter で別の画面へ飛んだ。40・53回目のプレイテスト）
 */
export function inertBehind(): () => void {
  const behind = [...screen.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  for (const el of behind) el.inert = true;
  return () => {
    for (const el of behind) el.inert = false;
  };
}

export function overlay(html: string, cls: string, handlers: Record<string, () => void> = {}) {
  closeOverlay?.();
  screen.querySelector('.m-cardpop')?.remove();
  const pop = document.createElement('div');
  pop.className = `m-cardpop ${cls}`;
  pop.innerHTML = `<div class="m-cardpop-shade" data-pop="close"></div>${html}`;
  // 開いているあいだは、後ろの画面を押せず、Tab の焦点も入らないようにする
  // （交換所の招待状の窓を開いたまま、後ろの「束を買う」が押せ、Tab で焦点が窓の外へ出た。32回目のプレイテスト）
  const restore = inertBehind();
  screen.append(pop);
  const close = () => {
    pop.remove();
    restore();
    removeEventListener('keydown', onKey);
    if (closeOverlay === close) closeOverlay = null;
  };
  closeOverlay = close;
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  addEventListener('keydown', onKey);
  pop.querySelectorAll<HTMLElement>('[data-pop]').forEach(el => el.addEventListener('click', () => {
    close();
    handlers[el.dataset.pop!]?.();
  }));
  (pop.querySelector<HTMLElement>('[data-focus]:not(:disabled)') ?? pop.querySelector<HTMLElement>('button[data-pop]'))?.focus({ preventScroll: true });
}
