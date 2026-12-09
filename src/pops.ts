// 画面の上に1枚ずつ出すポップアップ：手に入れたカード・大きな知らせ・昇格試験・拾った道具と遺物・石碑の記録・回復
import { asset, esc } from './battleView';
import { cardSound, playSe } from './audio';
import { regionOf } from './content';
import { gotLine, gotMood, keptLine, lostLine } from './cards';
import { RELICS } from './dungeon';
import { ITEMS } from './items';
import { pickLine, qline } from './lines';
import * as QL from './questLines';
import { screen, cardPops, type CardPop, game, FX, type NewsPop, type ThingPop, type StonePop, type ExamPop } from './app';
import { TIMING_LABEL, rankEmblem, face, NO } from './parts';

// ===== カードのポップアップ =====
// 1枚ずつ、画面の上にキラーンと出す。女神がひとこと、なぜ手に入ったか（なくしたか）を話す。
// 出ているあいだは後ろの画面をさわれない（Enter で後ろのボタンが押されないように）
/** 画面が出てから、カードのポップアップを出すまでの間（先に結果を見せる） */
export const CARD_POP_DELAY_MS = 450;
let popping = false;

/** たまったカードのポップアップを、1枚ずつ順に出す */
export async function showCardPops() {
  if (popping) return;
  popping = true;
  const back = document.activeElement as HTMLElement | null;
  screen.inert = true;
  try {
    while (cardPops.length) {
      const p = cardPops.shift()!;
      const more = cardPops.length > 0;
      await ('news' in p ? newsPop(p, more) : 'exam' in p ? examPop(p, more) : 'got' in p ? thingPop(p, more) : 'stone' in p ? stonePop(p, more) : cardPop(p, more));
    }
  } finally {
    screen.inert = false;
    popping = false;
    (back && screen.contains(back) ? back : screen.querySelector<HTMLElement>('[data-focus]'))?.focus({ preventScroll: true });
  }
}

const POP_TITLE: Record<CardPop['mode'], (name: string) => string> = {
  got: name => `「${name}」を手に入れた！`,
  kept: name => `「${name}」は失わずにすんだ！`,
  lost: name => `「${name}」を失った…`,
};

const popSparkles = () => Array.from({ length: 6 }, (_, i) => `<i class="m-gotpop-spark s${i}">✦</i>`).join('');

/** ポップアップを開き、OK（つぎへ）を押したら閉じる */
function openPop(pop: HTMLElement): Promise<void> {
  return new Promise(done => {
    game.append(pop);
    const close = () => {
      pop.remove();
      done();
    };
    const ok = pop.querySelector<HTMLButtonElement>('[data-pop="ok"]')!;
    ok.addEventListener('click', () => {
      ok.disabled = true;
      if (!FX) return close();
      pop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(close);
    }, { once: true });
    ok.focus({ preventScroll: true });
  });
}

/** 大きな出来事のポップアップ：横長の絵と見出しだけ（女神の台詞は結果画面のほうで言う） */
function newsPop({ news, image }: NewsPop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop news${FX ? '' : ' still'}`;
  playSe('card');
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${esc(news)}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(image)}" alt=""></div>
        ${popSparkles()}
      </div>
      <h2>${esc(news)}</h2>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** 倒したあとに応急手当を使ったとき：回復したことを知らせる */
export function healPop(before: number, after: number): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop thing item heal${FX ? '' : ' still'}`;
  playSe('heal');
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="HPが回復した">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(ITEMS.firstaid.image)}" alt=""></div>
        ${popSparkles()}
      </div>
      <h2>HPが ${after - before} 回復した！</h2>
      <p class="m-gotpop-effect">HP ${before} → ${after}</p>
      <button class="big-button" data-pop="ok">OK</button>
    </div>`;
  return openPop(pop);
}

/** 地下迷宮で拾った道具のカード・手に入れた遺物：絵を光の中から出し、名前と効き目を書く */
function thingPop(p: ThingPop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop thing ${p.got}${FX ? '' : ' still'}`;
  playSe('card');
  const item = p.got === 'item' ? ITEMS[p.id] : null;
  const it = p.got === 'item' ? ITEMS[p.id] : RELICS[p.id];
  const kind = item ? `道具のカード・${TIMING_LABEL[item.timing]}` : '遺物・この潜りのあいだだけ効く';
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${esc(p.title)}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(it.image)}" alt=""></div>
        ${popSparkles()}
      </div>
      <div class="m-gotpop-no">${kind}</div>
      <h2>${esc(p.title)}</h2>
      <p class="m-gotpop-effect">${esc(it.effect)}</p>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** 踏破者の石碑の記録が塗りかわった：石碑の絵と、新しい順位・記録（踏破の画面に記録の更新が出ず、石碑を見に行くまで分からなかった） */
function stonePop({ stone, was, record }: StonePop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop stone${FX ? '' : ' still'}`;
  playSe('card');
  const title = was === undefined ? '踏破者の石碑に、名前が刻まれた！' : '石碑の記録が塗りかわった！';
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${title}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset('dungeon/stone_tablet.webp')}" alt=""></div>
        ${popSparkles()}
      </div>
      <div class="m-gotpop-no">${stone}位${was !== undefined && was !== stone ? `（${was}位から）` : ''}・${esc(record)}</div>
      <h2>${title}</h2>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** 昇格試験を受けられるようになったポップアップ。次のランクの紋章を光の中から大きく打ち出し、ファンファーレで祝う */
function examPop({ exam, points, bosses, final }: ExamPop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop exam${FX ? '' : ' still'}`;
  playSe('examReady');
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${exam}ランクの昇格試験を受けられるようになった！">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic">${rankEmblem(exam)}</div>
        ${popSparkles()}
      </div>
      <div class="m-gotpop-no">${final ? `貢献度 ${points.toLocaleString()}・最後のルートコーズの条件がそろった！` : bosses ? `貢献度 ${points.toLocaleString()}・ボス ${bosses}体の条件がそろった！` : `貢献度が ${points.toLocaleString()} に届いた！`}</div>
      <h2>${exam}ランクの昇格試験を<br>受けられるようになった！</h2>
      <div class="window m-talk">${face('joy')}<div class="m-talk-body"><b>女神</b><p>${pickLine('quest.examReady', QL.EXAM_READY)(exam)}</p></div></div>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** カード1枚のポップアップ。閉じたら終わる */
function cardPop({ card: c, mode, picked, say: said }: CardPop, more: boolean): Promise<void> {
  // つながった問題のカードは、どの分野でも同じ文だったので、何本かから選ぶ（28回目）
  const say = said ?? (mode === 'got' && c.kind === 'answer' ? qline('answerCard', QL.ANSWER_CARD)(regionOf(c.genre!).label, c.name) : undefined);
  const pop = document.createElement('div');
  pop.className = `m-gotpop ${mode} r${c.rarity}${FX ? '' : ' still'}`;
  if (mode !== 'lost') playSe(cardSound(c.rarity, mode));
  const line = say?.[0] ?? (mode === 'got' ? gotLine(c) : mode === 'kept' ? keptLine(c) : lostLine(c));
  const title = picked ? `「${c.name}」を拾った！` : POP_TITLE[mode](c.name);
  const sparkles = mode === 'lost' ? '' : popSparkles();
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${esc(title)}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(c.image!)}" alt=""></div>
        ${sparkles}
      </div>
      <div class="m-gotpop-no">${NO(c.no)} <span class="m-stars">${'★'.repeat(c.rarity)}</span></div>
      <h2>${esc(title)}</h2>
      <div class="window m-talk">${face(say?.[1] ?? (mode === 'got' ? gotMood(c) : mode === 'kept' ? 'smile' : 'worry'))}<div class="m-talk-body"><b>女神</b><p>${esc(line)}</p></div></div>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}
