// エンディングの画面（src/ending.ts の台本を、押すたびに1つずつ進める）とスタッフロール
import { asset, esc } from './html';
import { CARDS } from './cards';
import { GODDESS_STANDS, UI_ART } from './uiArt';
import type { Mood } from './goddess';
import { abyssEvent, debugBosses, normalEnding, staffRoll, trueEnding, type EndingStep, type Picture, type Prevention } from './ending';
import { screen, save, persist, cardPops } from './app';
import { storeJourney, clearJourney } from './journey';
import { toSaved, type Pop } from './popStore';
import { type Handlers, render, holdClicks } from './screen';
import { dimBg, clerkStand, clerk, talk, center, backBtn, tapNext, btn, goddessStand, playerName, skipBtn, PORTRAIT } from './parts';
import { title } from './openingView';
import { guild } from './guildView';

const cgFile = (image: string, tall = matchMedia(PORTRAIT).matches) => `${image}_${tall ? 'tall' : 'wide'}.webp`;
/** エンディングの後ろの絵。イベント絵は横長と縦長の2枚あり、画面の形で選ぶ */
const endingPic = (p: Picture) => p.kind === 'cg'
  ? `<picture class="m-cg"><source media="${PORTRAIT}" srcset="${asset(cgFile(p.image, true))}"><img class="m-bg" src="${asset(cgFile(p.image, false))}" alt=""></picture>`
  : p.image === 'bg_guild.png' ? `${dimBg(p.image)}${clerkStand()}` : `<img class="m-bg" src="${asset(p.image)}" alt="">`;

/** 台詞の窓：地の文・女神（表情の顔）・受付・町の人 */
function endingWindow(s: Extract<EndingStep, { kind: 'say' }>) {
  const text = esc(s.text);
  if (s.who === 'narration') return `<div class="m-bottom"><div class="window m-narration"><p>${text}</p></div></div>`;
  if (s.who === 'clerk') return clerk(text);
  if (s.who === 'town') return `<div class="m-bottom"><div class="window m-talk"><div class="m-talk-body"><b class="m-town">町の人</b><p>${text}</p></div></div></div>`;
  return talk(text, s.mood);
}

/** 女神が書いた再発防止策の紙。behind：台詞の窓の後ろに出したまま（少し上に寄せ、左に立つ女神のぶん右へ寄せる） */
const preventionDoc = (lines: Prevention[], behind = false) => center(`<div class="window m-card m-ending m-prevention">
  <h2>再発防止策</h2>
  <ol>${lines.map(l => `<li>${l.struck ? `<s>${esc(l.struck)}</s> ` : ''}${esc(l.text)}${l.cause ? `<small>（${esc(l.cause)}）</small>` : ''}</li>`).join('')}</ol>
  <p class="m-sign">― 世界の開発者　女神（反省中）</p>
</div>`, behind ? 'm-doc-behind' : '');
/** 横に立たせる女神の立ち絵（紙を出しているときは左、ギルドで受付と並ぶときは右） */
const goddessSide = (mood: Mood, side: 'left' | 'right') => `<img class="m-goddess-side ${side}" src="${asset(GODDESS_STANDS[mood])}" alt="女神">`;

/** quit：見返しているときの「見るのをやめる」（左上。Esc でも押せる）。初めて見るときは出さない */
/** seen は、物語を見終えたとき（スタッフロールか「おわり」に入ったとき）に1回だけ呼ぶ */
/** at は、場面を出すたびにその番号を渡す（途中を残すため） */
type EndingRun = { steps: EndingStep[]; done: () => void; quit?: () => void; seen?: () => void; at?: (i: number) => void };
/** いま出しているエンディングの「見るのをやめる」（endingStep が台本の1つごとに入れる） */
let endingQuit: (() => void) | undefined;
/** エンディングの画面を描く。見返しているときは、左上に「見るのをやめる」を足す */
function endingRender(id: string, html: string, handlers: Handlers, onShown?: () => void) {
  const quit = endingQuit;
  if (!quit) return render(id, html, handlers, onShown);
  render(id, `${html}<div class="m-topbar m-ending-quit">${backBtn('quit', '見るのをやめる')}</div>`, { ...handlers, quit }, onShown);
}
/** エンディングを見終えて、ギルドに戻ったときの受付のひと言 */
export const AFTER_ENDING_LINE = 'これからも依頼は届きます。デグレ退治も、よろしくお願いしますね。';

/** 台本の i 番目を出す。standMood：前の画面で出していた女神の立ち絵の表情（表情が替わるとき重ねて切り替える） */
function endingStep(run: EndingRun, i = 0, standMood?: Mood) {
  const step = run.steps[i];
  const next = (mood?: Mood) => endingStep(run, i + 1, mood);
  endingQuit = run.quit;
  if (!step) return run.done();
  run.at?.(i);
  if (step.kind === 'credits' || step.kind === 'fin') {
    run.seen?.();
    run.seen = undefined;
  }
  if (step.kind === 'credits') return staffRollView(() => next());
  if (step.kind === 'fin') return endingFin(lastPic(run.steps, i), run.done);
  if (step.kind === 'doc') {
    endingRender(`ending:${step.pic.image}`, `${endingPic(step.pic)}${preventionDoc(step.lines)}${tapNext()}`, { next: () => next() });
    return;
  }
  if (step.kind === 'choice') {
    // 選ぶあいだは、直前の女神のお願いを会話の窓に出しておく
    const asked = run.steps.slice(0, i).reverse().find(s => s.kind === 'say');
    endingRender(`ending:${step.pic.image}`, `${endingPic(step.pic)}
      ${/* 選択肢には先にフォーカスを当てない（会話を送る Enter で「もちろん」に決まっていた。35回目のプレイテスト） */ ''}
      ${center(`<div class="m-ending-choices">${step.options.map((o, k) => btn(`c${k}`, esc(o.label), 'big-button')).join('')}</div>`, 'm-choice-wrap')}
      ${asked?.kind === 'say' ? endingWindow(asked) : ''}`,
    // 返事は同じ画面のまま描き直す（幕が無い）ので、二度目の押しが返事の ▼ に当たり、返事を読まずにスタッフロールへ進んだ（44回目のプレイテスト）
    Object.fromEntries(step.options.map((o, k) => [`c${k}`, () => {
      holdClicks();
      endingLine({ kind: 'say', who: 'goddess', text: o.reply[0], mood: o.reply[1], pic: step.pic }, undefined, () => next());
    }])));
    return;
  }
  const doc = step.doc ? run.steps.slice(0, i).reverse().find(s => s.kind === 'doc') : undefined;
  // 真ん中の立ち絵を出した台詞のあとだけ、次の台詞で表情を重ねて切り替える
  const centered = step.stand && !doc && step.pic.image !== 'bg_guild.png';
  endingLine(step, standMood, () => next(centered ? step.mood : undefined), doc?.kind === 'doc' ? doc.lines : undefined);
}

/**
 * 台詞1つの画面。イベント絵ではない場面では女神を全身の立ち絵で出す：ふだんは真ん中（表情が替わるときは重ねて切り替える）、
 * 再発防止策の紙を出しているときは左、ギルドでは受付と並んで右。doc：再発防止策の紙を後ろに出したまま
 */
function endingLine(s: Extract<EndingStep, { kind: 'say' }>, standMood: Mood | undefined, onNext: () => void, doc?: Prevention[]) {
  const stand = !s.stand || !s.mood ? ''
    : doc ? goddessSide(s.mood, 'left')
    : s.pic.image === 'bg_guild.png' ? goddessSide(s.mood, 'right')
    : goddessStand(s.mood, standMood, standMood ? '' : 'fade-in');
  endingRender(`ending:${s.pic.image}`, `${endingPic(s.pic)}
    ${stand}
    ${doc ? preventionDoc(doc, true) : ''}
    ${endingWindow(s)}
    ${tapNext()}`, { next: onNext });
}

/** i 番目より前で、最後に出していた絵 */
function lastPic(steps: EndingStep[], i: number): Picture {
  const s = steps.slice(0, i).reverse().find(x => 'pic' in x);
  return s && 'pic' in s ? s.pic : { kind: 'bg', image: 'bg_void.png' };
}

/** 「おわり」：最後の絵の上に出す。押すと終わる */
function endingFin(pic: Picture, done: () => void) {
  endingRender('ending:fin', `${endingPic(pic)}<div class="m-shade"></div><div class="m-fin">おわり</div>${tapNext()}`, { next: done });
}

/** スタッフロールが流れる速さ（1秒に何文字ぶんの高さか） */
const ROLL_EM_PER_SEC = 2.6;
/**
 * スタッフロール：白い空間で、名前を下から上へ流す。左右には集めたカードがゆっくり昇っていく（縦持ちでは出さない）。
 * 流れ終わるか、右上の「スキップ」を押すと、最後の「テスト」の欄（プレイヤーの名前）を大きく出して止める。そこで画面のどこかを押すと先へ。
 * 流れているあいだは、画面を押しても Enter でも飛ばない（前の会話を送る勢いで押して、流れ始めてすぐ飛んでいたため）
 */
function staffRollView(done: () => void) {
  const roll = staffRoll(playerName());
  const [test, thanks] = roll.slice(-2);
  const images = CARDS.flatMap(c => (c.image ? [c.image] : []));
  const column = (list: string[]) => `<div class="m-roll-cards"><div>${[...list, ...list].map(src => `<img src="${asset(src)}" alt="">`).join('')}</div></div>`;
  let anim: Animation | undefined;
  /** このロールの欄（途中でやめて画面が替わったら、もう画面に無い） */
  let box: HTMLElement | undefined;
  const showLast = () => {
    anim?.cancel();
    // 途中でやめたあと、流れ終わって呼ばれたときは何もしない（もう無い欄をさわって例外になり、すぐ見返し直した2本目のロールも途中で飛んだ。40回目のプレイテスト）
    if (box && !box.isConnected) return;
    screen.querySelector<HTMLElement>('.m-roll')!.hidden = true;
    screen.querySelector<HTMLElement>('.m-roll-last')!.hidden = false;
    screen.querySelector<HTMLElement>('.m-skip')!.hidden = true;
    const next = screen.querySelector<HTMLElement>('.m-tap-next')!;
    next.hidden = false;
    next.focus({ preventScroll: true });
  };
  endingRender('ending:credits', `
    <img class="m-bg" src="${asset('bg_void.png')}" alt="">
    <div class="m-roll-side left">${column(images.filter((_, k) => k % 2 === 0))}</div>
    <div class="m-roll-side right">${column(images.filter((_, k) => k % 2 === 1))}</div>
    <div class="m-roll"><div class="m-roll-body">
      <img class="m-roll-logo" src="${asset(UI_ART.logo)}" alt="クイズ異世界テスト無双">
      ${roll.slice(0, -2).map(sec => `<section>${sec.head ? `<h3>― ${esc(sec.head)} ―</h3>` : ''}${sec.lines.map(l => `<p>${esc(l)}</p>`).join('')}</section>`).join('')}
    </div></div>
    <div class="m-roll-last" hidden><h3>― ${esc(test.head ?? '')} ―</h3><p class="m-roll-name">${esc(test.lines[0])}</p><p class="m-roll-thanks">${esc(thanks.lines[0])}</p><span class="m-next-mark" aria-hidden="true">▼</span></div>
    <button class="m-tap-next" data-act="next" aria-label="次へ" hidden></button>${skipBtn()}`, {
    skip: showLast,
    next: done,
  }, () => {
    box = screen.querySelector<HTMLElement>('.m-roll')!;
    const body = box.querySelector<HTMLElement>('.m-roll-body')!;
    const em = parseFloat(getComputedStyle(body).fontSize);
    const distance = box.clientHeight + body.scrollHeight;
    anim = body.animate([{ transform: `translateY(${box.clientHeight}px)` }, { transform: `translateY(${-body.scrollHeight}px)` }], {
      duration: (distance / (em * ROLL_EM_PER_SEC)) * 1000, easing: 'linear', fill: 'forwards',
    });
    anim.onfinish = showLast;
  });
}

/** 台本に出てくるイベント絵を、いまの画面の形のぶんだけ先に読んでおく */
const preloadCgs = (steps: EndingStep[]) => {
  for (const s of steps) if ('pic' in s && s.pic.kind === 'cg') new Image().src = asset(cgFile(s.pic.image));
};

/**
 * エンディング「再発防止策」（最後のルートコーズを倒したあと）。終わるとギルドへ。
 * watch：記録を変えずに見る（?debug のボタンと、ギルドカードの「思い出」から。再発防止策は挑むのに要る6地域を倒したことにする）。
 * 見終えたら done へ（watch の既定はタイトル）
 */
export function showEnding(watch = false, done = watch ? title : () => guild(AFTER_ENDING_LINE, true), from = 0, at?: (i: number) => void) {
  const steps = normalEnding(playerName(), watch ? debugBosses(save.bosses) : save.bosses);
  preloadCgs(steps);
  endingStep({ steps, done, quit: watch ? done : undefined, at }, from);
}

/**
 * 初めて最後のルートコーズを倒したあとのエンディング。from 番目の場面から流し、場面を出すたびに途中を残す
 * （読み込み直すと、エンディングの残りと知らせが二度と出なかった。40回目のプレイテスト）。
 * 見終えたら、手に入れたカードの知らせ（pops。話の途中では出さない）を出してギルドへ
 */
export function firstEnding(pops: Pop[], from = 0) {
  const keep = (step: number) => storeJourney({ kind: 'ending', step, pops: pops.map(toSaved) });
  keep(from);
  showEnding(false, () => {
    clearJourney();
    cardPops.push(...pops);
    guild(AFTER_ENDING_LINE, true);
  }, from, keep);
}

/** 奈落の大迷宮の底のイベント（踏破の結果の「つづきを見る」から）。見終えたら done へ */
export function showAbyssEvent(done: () => void) {
  const steps = abyssEvent(playerName());
  preloadCgs(steps);
  endingStep({ steps, done });
}

/**
 * 真のエンディング「次の世界の設計書」（カードを全部そろえて、次にギルドへ戻ったとき）。見終えたら done（既定はタイトル）へ。
 * 見終えた記録は、物語を見終えてスタッフロールに入ったときに残す（最後の「おわり」を押したときだけ残していたので、
 * 「おわり」の画面で閉じると、次に開いたときに最初から見直しになった。43回目のプレイテスト）
 */
export function showTrueEnding(watch = false, done = title) {
  const steps = trueEnding(playerName());
  preloadCgs(steps);
  const seen = () => {
    if (!save.trueEnding) persist({ ...save, trueEnding: true });
  };
  endingStep({ steps, quit: watch ? done : undefined, seen: watch ? undefined : seen, done: () => {
    if (!watch) seen();
    done();
  } });
}
