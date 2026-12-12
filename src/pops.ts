// 画面の上に1枚ずつ出すポップアップ：手に入れたカード・大きな知らせ・昇格試験・拾った道具と遺物・石碑の記録・回復
import { asset, esc } from './html';
import { cardSound, playSe } from './audio';
import { regionOf } from './content';
import { gotLine, gotMood, keptLine, lostLine } from './cards';
import { RELICS } from './dungeon';
import { ITEMS } from './items';
import { pickLine, qline } from './lines';
import * as QL from './questLines';
import { screen, cardPops, type CardPop, game, FX, type NewsPop, type ThingPop, type StonePop, type BadgePop, type ExamPop } from './app';
import { TIMING_LABEL, rankEmblem, face, NO, rarityMark } from './parts';
import { holdClicks, HOLD_MS } from './screen';
import { keepPops } from './popStore';
import { TITLES, plate } from './arenaTitles';
/** 演出ありで、知らせの OK が出始めるまで（screens.css の .m-gotpop .big-button の m-gotpop-up .4s .65s）。それより前は押せても見えていない */
const OK_SHOWN_MS = 750;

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
      // 出している知らせと残りを残す（閉じる前に読み込み直したら、この知らせから出し直す）
      keepPops(cardPops);
      const p = cardPops.shift()!;
      const more = cardPops.length > 0;
      await ('news' in p ? newsPop(p, more) : 'exam' in p ? examPop(p, more) : 'got' in p ? thingPop(p, more) : 'stone' in p ? stonePop(p, more) : 'badge' in p ? badgePop(p, more) : cardPop(p, more));
    }
  } finally {
    keepPops(cardPops);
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
    const shownAt = performance.now();
    const close = () => {
      pop.remove();
      done();
    };
    const ok = pop.querySelector<HTMLButtonElement>('[data-pop="ok"]')!;
    const onOk = () => {
      // 出てすぐの押しは受けない（知らせが続くとき、前の知らせの OK の二度目の押しが次の知らせの OK に当たり、読まないまま閉じた。44回目のプレイテスト）
      // 演出ありでは、OK が見えてくるまで受けない（見えない OK が押せて、知らせが読めないまま閉じた。45回目のプレイテスト）
      if (performance.now() - shownAt < (FX ? OK_SHOWN_MS : HOLD_MS)) return;
      ok.removeEventListener('click', onOk);
      ok.disabled = true;
      // 二度目の押しが、後ろの画面の同じ場所のボタン（「地上へ帰る」・扉など）に当たらないようにする（43回目のプレイテスト）。
      // 押したときから数える（消え終わってから数えると、演出ありでは押してから0.68秒も後ろが効かなかった。44回目のプレイテスト）
      holdClicks();
      if (!FX) return close();
      pop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(close);
    };
    ok.addEventListener('click', onOk);
    ok.focus({ preventScroll: true });
  });
}

/** ポップアップの中身。絵（光の中から出す）・見出しは必ず出し、ほかは、あるものだけ出す */
type PopParts = {
  /** m-gotpop に足すクラス（種類ごとの見た目） */
  cls: string;
  /** 読み上げる名前（aria-label） */
  label: string;
  /** 光の中に出す絵（HTML） */
  pic: string;
  /** まわりのきらめきを出すか（失ったカードでは出さない） */
  sparkles?: boolean;
  /** カードのレア度。絵の下の縁に字の札（C〜SS）を大きく出す */
  rarity?: number;
  /** 見出しの上の小さな字（カードの番号・種類・順位 など。HTML） */
  no?: string;
  /** 見出し（HTML） */
  title: string;
  /** 見出しの下（効き目の文・女神の台詞の窓。HTML） */
  below?: string;
  /** あとにまだポップアップが続くか（ボタンの字を「つぎへ」にする） */
  more: boolean;
};
/** ポップアップを1枚組み立てて開く。閉じたら終わる */
function gotPop(o: PopParts): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop ${o.cls}${FX ? '' : ' still'}`;
  const rows = [
    `<div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic">${o.pic}</div>
        ${o.rarity === undefined ? '' : rarityMark(o.rarity)}
        ${o.sparkles === false ? '' : popSparkles()}
      </div>`,
    ...(o.no === undefined ? [] : [`<div class="m-gotpop-no">${o.no}</div>`]),
    `<h2>${o.title}</h2>`,
    ...(o.below === undefined ? [] : [o.below]),
    `<button class="big-button" data-pop="ok">${o.more ? 'つぎへ' : 'OK'}</button>`,
  ];
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${o.label}">
      ${rows.join('\n      ')}
    </div>`;
  return openPop(pop);
}
const popImg = (file: string) => `<img src="${asset(file)}" alt="">`;
/** ポップアップの中の、女神のひとこと */
const popTalk = (mood: Parameters<typeof face>[0], html: string) =>
  `<div class="window m-talk">${face(mood)}<div class="m-talk-body"><b>女神</b><p>${html}</p></div></div>`;

/** 大きな出来事のポップアップ：横長の絵と見出しだけ（女神の台詞は結果画面のほうで言う） */
function newsPop({ news, image }: NewsPop, more: boolean): Promise<void> {
  playSe('card');
  return gotPop({ cls: 'news', label: esc(news), pic: popImg(image), title: esc(news), more });
}

/** 倒したあとに応急手当を使ったとき：回復したことを知らせる */
export async function healPop(before: number, after: number): Promise<void> {
  playSe('heal');
  // 出ているあいだは後ろの画面を押せないようにする（キーボードの Tab と Enter で、後ろの扉・「次へ進む」が押せた。45回目のプレイテスト）
  screen.inert = true;
  await gotPop({
    cls: 'thing item heal', label: 'HPが回復した', pic: popImg(ITEMS.firstaid.image),
    title: `HPが ${after - before} 回復した！`, below: `<p class="m-gotpop-effect">HP ${before} → ${after}</p>`, more: false,
  });
  screen.inert = false;
}

/** 地下迷宮で拾った道具のカード・手に入れた遺物：絵を光の中から出し、名前と効き目を書く */
function thingPop(p: ThingPop, more: boolean): Promise<void> {
  playSe('card');
  const item = p.got === 'item' ? ITEMS[p.id] : null;
  const it = p.got === 'item' ? ITEMS[p.id] : RELICS[p.id];
  // 呪いの遺物は、損の側も出す（得の側だけ出していて、持っているうちに呪いを忘れた。49回目のプレイテスト）
  const curse = p.got === 'relic' ? RELICS[p.id].curse : undefined;
  return gotPop({
    cls: `thing ${p.got}${curse ? ' cursed' : ''}`, label: esc(p.title), pic: popImg(it.image),
    no: item ? `道具のカード・${TIMING_LABEL[item.timing]}` : curse ? '呪いの遺物・この潜りのあいだだけ効く' : '遺物・この潜りのあいだだけ効く',
    title: esc(p.title), below: `<p class="m-gotpop-effect">${esc(it.effect)}</p>${curse ? `<p class="m-gotpop-effect curse">呪い：${esc(curse)}</p>` : ''}`, more,
  });
}

/** 踏破者の石碑の記録が塗りかわった：石碑の絵と、新しい順位・記録（踏破の画面に記録の更新が出ず、石碑を見に行くまで分からなかった） */
function stonePop({ stone, was, record, abyss }: StonePop, more: boolean): Promise<void> {
  playSe('card');
  const title = was === undefined ? `${abyss ? '奈落の石碑' : '踏破者の石碑'}に、名前が刻まれた！` : '石碑の記録が塗りかわった！';
  return gotPop({
    cls: 'stone', label: title, pic: popImg('dungeon/stone_tablet.webp'),
    no: `${stone}位${was !== undefined && was !== stone ? `（${was}位から）` : ''}・${esc(record)}`, title, more,
  });
}

/** 迷宮で闘技場の称号を手に入れたポップアップ。札の絵を光の中から出し、闘技場で名乗れることを言う */
function badgePop({ badge }: BadgePop, more: boolean): Promise<void> {
  playSe('examReady');
  const t = TITLES[badge];
  const title = `称号【${esc(t.name)}】を手に入れた！`;
  return gotPop({
    cls: 'badge', label: title, pic: plate(badge),
    no: esc(t.how), title, below: popTalk('joy', '闘技場で、この称号を名乗れるよ！'), more,
  });
}

/** 昇格試験を受けられるようになったポップアップ。次のランクの紋章を光の中から大きく打ち出し、ファンファーレで祝う */
function examPop({ exam, points, bosses, final, complete }: ExamPop, more: boolean): Promise<void> {
  playSe('examReady');
  return gotPop({
    cls: 'exam', label: `${exam}ランクの昇格試験を受けられるようになった！`, pic: rankEmblem(exam),
    no: complete ? 'この世界のすべてを見届けた者だけの試験' : final ? `貢献度 ${points.toLocaleString()}・最後のルートコーズの条件がそろった！` : bosses ? `貢献度 ${points.toLocaleString()}・ボス ${bosses}体の条件がそろった！` : `貢献度が ${points.toLocaleString()} に届いた！`,
    title: `${exam}ランクの昇格試験を<br>受けられるようになった！`,
    // 隠しの SS が開いたときは、女神も初めて知る
    below: complete ? popTalk('sly', 'Sの上があったなんて……！ ギルドの人たち、ワタシにも内緒にしてたな？') : popTalk('joy', pickLine('quest.examReady', QL.EXAM_READY)(exam)), more,
  });
}

/** カード1枚のポップアップ。女神がひとこと、なぜ手に入ったか（なくしたか）を話す */
function cardPop({ card: c, mode, picked, say: said }: CardPop, more: boolean): Promise<void> {
  // つながった問題のカードは、どの分野でも同じ文だったので、何本かから選ぶ（28回目）
  const say = said ?? (mode === 'got' && c.kind === 'answer' ? qline('answerCard', QL.ANSWER_CARD)(regionOf(c.genre!).label, c.name) : undefined);
  if (mode !== 'lost') playSe(cardSound(c.rarity, mode));
  const line = say?.[0] ?? (mode === 'got' ? gotLine(c) : mode === 'kept' ? keptLine(c) : lostLine(c));
  const title = picked ? `「${c.name}」を拾った！` : POP_TITLE[mode](c.name);
  return gotPop({
    cls: `${mode} r${c.rarity}`, label: esc(title), pic: popImg(c.image!), sparkles: mode !== 'lost',
    rarity: c.rarity, no: NO(c.no), title: esc(title),
    below: popTalk(say?.[1] ?? (mode === 'got' ? gotMood(c) : mode === 'kept' ? 'smile' : 'worry'), esc(line)), more,
  });
}
