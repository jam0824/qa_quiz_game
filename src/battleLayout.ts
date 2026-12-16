// 戦闘の画面を、出したあとに測って収める処理：図の置き場所・入りきらない文のぶん戦場を縮める・選択肢の字を縮める・組み合わせの文を折る・吹き出しの位置。
// どれも画面の要素だけを見る（戦闘の状態は読まない）。いつ測り直すかは battleView.ts が決める
import { breakUnits, breaksMidWord, canSegment } from './wordBreak';
import { esc } from './html';
import { figureEl, field, sheet, enemyPlate, timerBox, comboEl, game, messageEl, answersEl, hintEl, intentEl } from './battleDom';

/** 図のまわりにあけておく間 */
const FIGURE_GAP = 6;
/**
 * 図を、時計・敵のHPの棒・COMBO・左上の札（技・予告など）にかからない所に置く。ふだんはまん中。
 * かかるなら札の右に寄せ、そこに入らなければ札の下に置く。札の下でも図が切れるとき（縦持ちの狭い戦場）は、
 * 札をいったん引っこめて、時計の下に図を全部出す（図は答えるのに要る。札は作戦を選ぶときに読んであり、そのあいだ図は出ていない）。
 * それでも入らないぶんは図の中を流す。縦持ちでは、まん中の図が第2形態の技の札や予告を隠していた（35回目のプレイテスト）
 */
export function placeFigure() {
  if (figureEl.hidden) clearFigureRoom();
  const inner = figureEl.firstElementChild as HTMLElement | null;
  if (inner) Object.assign(inner.style, { fontSize: '', paddingBlock: '', lineHeight: '' });
  arrangeFigure();
  if (inner && !figureEl.hidden) shrinkFigure(inner);
}
/** 図の字を小さくする下限（元の大きさの8割、ただし 10.4px より小さくしない。これより小さいと読めない。入りきらなければ図の中を流す） */
const FIGURE_MIN_SCALE = 0.8;
const FIGURE_MIN_PX = 10.4;
/**
 * 置き方を工夫しても図が切れるときは、字を少しずつ小さくして収める
 * （317×625 で手札の列が出ると戦場が低くなり、答えを決めるのに要る表の最後の行が切れて、図の中を流さないと見えなかった。57回目のプレイテスト）
 */
function shrinkFigure(inner: HTMLElement) {
  // 先に上下の余白を詰める（字を縮めずに済むことがある。317×625 で、表の凡例の行の下の余白が4px 切れていた。60回目のプレイテスト）
  if (inner.scrollHeight > inner.clientHeight + 1) inner.style.paddingBlock = '.2em';
  // 次に行の間を詰める（字を縮めるより読みやすい。縦持ちの「2つ選ぶ」で、コード7行のうち5行しか見えなかった。61回目のプレイテスト）
  if (inner.scrollHeight > inner.clientHeight + 1) inner.style.lineHeight = '1.25';
  // 元の字の大きさ（CSS の .q-figure）から縮める。em で付けると親（図の枠）の字が基準になり、PC では縮めるつもりで大きくなっていた
  // （15px の表が 15.9px になり、闘技場で最後の行が切れたまま。61回目のプレイテスト）
  const base = parseFloat(getComputedStyle(inner).fontSize);
  for (let s = 0.95; inner.scrollHeight > inner.clientHeight + 1 && s >= FIGURE_MIN_SCALE - 0.001 && base * s >= FIGURE_MIN_PX; s -= 0.05) inner.style.fontSize = `${(base * s).toFixed(1)}px`;
}
function arrangeFigure() {
  fitTags();
  Object.assign(figureEl.style, { left: '', top: '', maxWidth: '' });
  field.classList.remove('figure-first', 'figure-wide');
  const inner = figureEl.firstElementChild;
  if (figureEl.hidden || !inner) return;
  // 闘技場の大会は、席の段の下（縦持ちは問題の札の右）に図の場所を arena.css で決めてある。
  // そこで切れるなら、答えるあいだは席の段を引っこめて、戦場の上から出す（arena.css の .figure-first。解説では席に戻す）。
  // 縦持ちの「2つ選ぶ」で戦場が低くなり、コード7行のうち2〜3行しか見えなかった（60回目のプレイテスト）
  if (field.querySelector(':scope > .a-seats')) {
    // 横に広い表が札の右に入らないときは、答えるあいだだけ札も引っこめ、時計の下から横いっぱいに出す（arena.css の .figure-wide）。
    // 縦持ちで4列の表が札の右の枠からはみ出し、右の列が画面の外で切れ、左は「第N問」の札に重なった（61回目のプレイテスト）
    const wide = inner.getBoundingClientRect().width > figureEl.getBoundingClientRect().width + 1;
    if (wide && portrait() && !answersEl.classList.contains('feedback') && !timerBox.hidden) {
      field.classList.add('figure-first', 'figure-wide');
      // 闘技場の縦持ちでは、時計の下に音のボタンがある
      const above = [timerBox, document.getElementById('soundCorner')].filter(el => el && el.getClientRects().length > 0).map(el => el!.getBoundingClientRect().bottom);
      figureEl.style.top = `${Math.max(...above) - field.getBoundingClientRect().top + FIGURE_GAP}px`;
    } else if (inner.scrollHeight > inner.clientHeight) field.classList.add('figure-first');
    return;
  }
  const f = field.getBoundingClientRect();
  const rects = (els: Element[]) => els.filter(el => !(el as HTMLElement).hidden && el.getClientRects().length > 0).map(el => el.getBoundingClientRect());
  // 札：左上の技・予告などと、昇格試験・適性検査の「第N問」の紙（どちらも図を出しているあいだは引っこめてよい）
  const tags = rects([...document.querySelectorAll('.battle-tags > *'), sheet]);
  const others = rects([enemyPlate, timerBox, comboEl]);
  const hits = (blocks: DOMRect[]) => {
    const r = inner.getBoundingClientRect();
    return blocks.some(b => r.left < b.right + FIGURE_GAP && b.left < r.right + FIGURE_GAP && r.top < b.bottom + FIGURE_GAP && b.top < r.bottom + FIGURE_GAP);
  };
  const cut = () => inner.scrollHeight > inner.clientHeight;
  // 図と横に重なるものの下に置く（PC の右の COMBO のように、図の横にあるものは見ない）
  const below = (blocks: DOMRect[]) => {
    const r = inner.getBoundingClientRect();
    const over = blocks.filter(b => r.left < b.right + FIGURE_GAP && b.left < r.right + FIGURE_GAP);
    figureEl.style.top = over.length ? `${Math.max(...over.map(b => b.bottom)) - f.top + FIGURE_GAP}px` : '';
  };
  if (!hits([...tags, ...others])) return;
  if (tags.length) {
    // 札の右に入るか
    const tagsRight = Math.max(...tags.map(b => b.right)) - f.left + FIGURE_GAP * 2;
    const room = f.width - tagsRight - FIGURE_GAP * 2;
    if (inner.scrollWidth <= room) {
      Object.assign(figureEl.style, { left: `${tagsRight + room / 2}px`, maxWidth: `${room}px` });
      if (!hits([...tags, ...others]) && !cut()) return;
      Object.assign(figureEl.style, { left: '', maxWidth: '' });
    }
    // 札の下に、切れずに入るか
    below([...tags, ...others]);
    if (!cut()) return;
  }
  below(others);
  if (!cut()) return;
  // それでも切れるときは、答えるあいだだけ札・敵の HP の棒・COMBO を引っこめ、時計の高さから図を出す（style.css の .figure-first）。
  // 時計は残す。HP の棒の下に置くと、縦持ちの「2つ選ぶ」で図の上に約30px の空きができていた（61回目のプレイテスト）
  field.classList.add('figure-first');
  // 解説のあいだは HP の棒を見せる（ダメージが減っていくのを見る）ので、HP の棒の下に置いたまま、図の中を流す
  if (!answersEl.classList.contains('feedback')) below(rects([timerBox]));
}
/**
 * 左上の札（技・予告など）のうち、縮んだ戦場の下にはみ出すものを引っこめる（半分だけ見えると崩れて見える）。
 * 札は作戦を選ぶとき（戦場が広い）に読める。答えの欄が広い問題（2つ選べ・組み合わせ・長い問題文）で戦場が縮んだときに引っこむ
 */
function fitTags() {
  const tags = [...document.querySelectorAll<HTMLElement>('.battle-tags > *')];
  for (const el of tags) el.classList.remove('cut');
  const bottom = field.getBoundingClientRect().bottom;
  for (const el of tags) if (!el.hidden && el.getBoundingClientRect().bottom > bottom - 2) el.classList.add('cut');
}

/**
 * 問題文や解説が窓に入りきらないときは、足りない高さだけ戦場を縮めて窓に回す（モンスターの絵より文を読むほうが大事）。
 * 折り返しは画面の大きさで変わるので、文字数では決めず、出してから測る。縮める限度は style.css の --battle-min
 */
export function makeRoomForText() {
  // 選択肢の字を縮めたあとに測ると「文は入っている」と数え、戦場を縮めずに字だけ小さいままになる
  // （手札のフィーチャートグルの段が出て測り直すと、縦持ちの4択が高さ20px・字11px に潰れた。48回目のプレイテスト）。
  // 元の大きさに戻して測り、戦場を縮めてから、まだ入らなければ字を縮め直す
  const shrunk = choiceButtons().some(b => b.style.fontSize);
  if (shrunk) choiceButtons().forEach(b => { b.style.fontSize = ''; b.style.lineHeight = ''; });
  game.style.setProperty('--room', '0px');
  clearFigureRoom();
  const lack = Math.max(0, messageEl.scrollHeight - messageEl.clientHeight) + answersLack();
  if (lack > 0) game.style.setProperty('--room', `${lack + 2}px`);
  if (shrunk) fitChoices(answersEl);
  makeRoomForFigure();
}

/**
 * 図のある問題で、図が戦場に入りきらないときは、答えのボタンと問題文が入るぶんまで戦場を高くして図に回す
 * （答えるのに要る図は、ボタンの余った高さより大事）。高くしても入らないぶんは、placeFigure が図の字を縮める。
 * それでも入らなければ、選択肢の字を縮めて（2行に折れた選択肢が1行になり、ボタンが低くなる）、もう一度高くする。
 * ふつうの戦いの「2つ選ぶ」で、縦持ちの戦場が 74〜87px に縮み、コード7行の図が 4〜5px しか見えなかった。
 * 4択でも、317・390 幅で表の最後の行（答えに要る行）が切れていた（61回目のプレイテスト）。
 * 闘技場は戦場に席の段があるので、席の段を引っこめて図を出す（arrangeFigure）
 */
function makeRoomForFigure() {
  const inner = figureEl.firstElementChild as HTMLElement | null;
  if (figureEl.hidden || !inner || field.querySelector(':scope > .a-seats')) return;
  if (!answersEl.querySelector('button') || answersEl.classList.contains('feedback') || answersEl.classList.contains('tactics')) return;
  const cut = () => inner.scrollHeight > inner.clientHeight + 1;
  /** 戦場を h にして図を置き直す。shrink なら、図の字も縮めてみる */
  const tryHeight = (h: number, shrink = false) => {
    game.style.setProperty('--figure-floor', `${h}px`);
    Object.assign(inner.style, { fontSize: '', paddingBlock: '', lineHeight: '' });
    arrangeFigure();
    if (shrink) shrinkFigure(inner);
  };
  clearFigureRoom();
  Object.assign(inner.style, { fontSize: '', paddingBlock: '', lineHeight: '' });
  arrangeFigure();
  if (!cut()) return;
  const base = Math.ceil(field.getBoundingClientRect().height);
  // 答えのボタンと問題文が、いまより入らなくならない（いまでも入りきらない分は --room が戦場から取ってある）
  const textLack = () => Math.max(0, messageEl.scrollHeight - messageEl.clientHeight);
  const answers0 = answersLack();
  const text0 = textLack();
  /** 答えと問題文が入る、いちばん高い戦場 */
  const highest = () => {
    let lo = base;
    let hi = base + Math.ceil((inner.scrollHeight - inner.clientHeight) * 1.5) + 8;
    const fits = (h: number) => {
      tryHeight(h);
      return answersLack() <= answers0 && textLack() <= text0;
    };
    if (fits(hi)) return hi;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  let high = highest();
  // 図の字を縮めても切れるなら、選択肢の字を 12px まで縮めて、もう一度いちばん高い戦場を探す
  // （ボタンごとの字ではなく欄の印で縮める。答えの欄の大きさが変わるたびに fitChoices がボタンの字を元に戻して測り直すため）
  const font = parseFloat(getComputedStyle(choiceButtons()[0] ?? answersEl).fontSize);
  for (let step = 1; step <= 4; step++) {
    tryHeight(high, true);
    if (!cut() || font * (1 - (step - 1) * 0.05) <= MIN_FIGURE_CHOICE_PX) break;
    answersEl.classList.add('figure-squeeze');
    answersEl.style.setProperty('--figure-choice-font', `${Math.max(MIN_FIGURE_CHOICE_PX, font * (1 - step * 0.05)).toFixed(1)}px`);
    high = Math.max(high, highest());
  }
  // 図が元の字の大きさで入るなら、そこまでのいちばん低い戦場（モンスターを少しでも見せる）
  tryHeight(high);
  let h = high;
  if (!cut()) {
    let low = base;
    while (h - low > 1) {
      const mid = Math.floor((low + h) / 2);
      tryHeight(mid);
      if (cut()) low = mid;
      else h = mid;
    }
  }
  if (h <= base) game.style.removeProperty('--figure-floor');
  else game.style.setProperty('--figure-floor', `${h}px`);
  // 戦場の高さが変わらなかったときは置き直しが呼ばれないので、ここで置き直して図の字を縮める
  placeFigure();
}
/** 図のために高くした戦場と、縮めた選択肢の字を元に戻す */
function clearFigureRoom() {
  game.style.removeProperty('--figure-floor');
  answersEl.classList.remove('figure-squeeze');
  answersEl.style.removeProperty('--figure-choice-font');
}
/** 図を入れるために選択肢の字を縮める下限（スマホで 12px より小さいと、選択肢が読みにくい。39回目のプレイテスト） */
const MIN_FIGURE_CHOICE_PX = 12;

/** 縦持ちの4択のボタンの、指で押せる高さ（docs/game_uiux.md の 44px） */
const TAP_PX = 44;
const portrait = () => matchMedia('(max-aspect-ratio: 4/5)').matches;

/** 答えのボタンの文（.choice の最後の子）と、それを入れるのに要るボタンの中の高さ */
const choiceButtons = () => [...answersEl.querySelectorAll<HTMLElement>('.choice:not(.ox):not(.decide)')].filter(b => b.lastElementChild);
const textFits = (btn: HTMLElement) => {
  const cs = getComputedStyle(btn);
  // 枠の飾り（::after）がはみ出しているので、ボタンの scrollHeight ではなく、文の高さを中身の高さと比べる
  return (btn.lastElementChild as HTMLElement).offsetHeight <= btn.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + 1;
};

/**
 * 答えのボタンの文が入りきらない高さ。ボタンは同じ高さの行に並ぶので、いちばん足りないボタンの不足 × ボタンの数。
 * 長い選択肢がボタンからはみ出して隣と重なり、読めなかったため（21回目のプレイテスト）。
 * 組み合わせは2列に同じ高さの行で並ぶので、いちばん足りない項目の不足 × 行の数
 */
function answersLack(): number {
  if (answersEl.classList.contains('tactics')) return tacticsLack();
  if (answersEl.classList.contains('feedback')) return 0;
  const match = answersEl.classList.contains('match');
  const btns = match ? [...answersEl.querySelectorAll<HTMLElement>('.match-item')] : choiceButtons();
  const rows = match ? Math.max(0, ...[...answersEl.querySelectorAll('.match-col')].map(c => c.querySelectorAll('.match-item').length)) : btns.length;
  // 縦持ちの4択（1列に4つ並ぶ）は、文が入るだけでなく、指で押せる高さも要る。2つ選べ（5つと「決める」）は、入る高さに合わせて縮める決まりのまま。
  // 図のある問題は、ボタンを中身の高さ（指で押せる 44px 以上）まで詰める並べ方なので（style.css の .has-figure）、ボタンは縮まず、はみ出しを下で数える
  const figure = field.classList.contains('has-figure');
  const tap = !match && portrait() && !figure && !answersEl.classList.contains('multi') && !answersEl.classList.contains('order') ? TAP_PX : 0;
  let worst = 0;
  for (const btn of btns) {
    const cs = getComputedStyle(btn);
    const need = Math.max(tap, (btn.lastElementChild as HTMLElement).offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom));
    worst = Math.max(worst, need - btn.clientHeight);
  }
  // ボタンを中身の高さより縮めない並べ方（図のある問題）では、ボタンは縮まずに欄の下からはみ出すので、はみ出した高さも数える
  return Math.max(worst > 1 ? Math.ceil(worst * rows) : 0, answersOverflow());
}
/** 答えの欄の中身が、欄の下の縁からはみ出している高さ（ボタンの枠の飾りは数えない） */
function answersOverflow(): number {
  const last = answersEl.lastElementChild;
  if (!last) return 0;
  const cs = getComputedStyle(answersEl);
  const over = last.getBoundingClientRect().bottom - (answersEl.getBoundingClientRect().bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth));
  return over > 1 ? Math.ceil(over) : 0;
}
/**
 * 作戦の欄が入りきらない高さ（見出し・敵の予告の説明・3つのボタンの、縮める前の高さの合計と比べる）。
 * 予告の説明を作戦の欄に移したので、狭い画面で「攻める」が欄の外へ押し出されないよう、足りない分は戦場を縮めて回す
 */
function tacticsLack(): number {
  const cs = getComputedStyle(answersEl);
  const kids = [...answersEl.children] as HTMLElement[];
  const gap = parseFloat(cs.rowGap) || 0;
  // 作戦のボタンは、押しやすい高さ（2.6行ぶん）を下回らないように数える
  const minButton = parseFloat(cs.fontSize) * 2.6;
  const need = kids.reduce((n, k) => n + (k.classList.contains('tactic') ? Math.max(k.scrollHeight, minButton) : k.scrollHeight), 0)
    + gap * Math.max(0, kids.length - 1) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  return Math.max(0, Math.ceil(need - answersEl.clientHeight));
}

/** ゲーム画面の中での、要素の中心の座標 */
export function centerOf(el: HTMLElement) {
  const g = game.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2, width: r.width, height: r.height, left: r.left - g.left, top: r.top - g.top };
}

/**
 * 吹き出しを、いまの戦場の下端（問題文と答えの窓のすぐ上）に置く。
 * 戦場の高さは問題の長さや答え方（組み合わせ・並べ替えは答えの欄を広げる）で変わるので、決まった割合では置かず、出すたびに測る。
 * 決まった割合のときは、初めての組み合わせ・並べ替えで問題文の1行目を隠していた（17・19・20回目のプレイテスト）
 */
export function placeHint() {
  if (hintEl.hidden) return;
  const g = game.getBoundingClientRect();
  const f = field.getBoundingClientRect();
  let bottom = g.bottom - f.bottom + 10;
  hintEl.style.bottom = `${Math.round(bottom)}px`;
  // 狭い画面で敵の予告の帯（2行になることがある）にかかるなら、問題文の窓の上（HP の段）まで下げられる分だけ下げる
  const h = hintEl.getBoundingClientRect();
  const intent = intentEl.hidden ? null : intentEl.getBoundingClientRect();
  const message = messageEl.closest('.window')?.getBoundingClientRect();
  if (intent && message && h.top < intent.bottom + 4) {
    const room = message.top - 4 - h.bottom;
    bottom -= Math.max(0, Math.min(intent.bottom + 4 - h.top, room));
    hintEl.style.bottom = `${Math.round(bottom)}px`;
  }
}
/** 選択肢の字のいちばん小さい大きさ（docs/game_uiux.md の、スマホの補助の字の下限） */
const MIN_CHOICE_PX = 11;
export function fitChoices(root: HTMLElement) {
  const btns = [...root.querySelectorAll<HTMLElement>('.choice:not(.ox)')].filter(b => b.lastElementChild);
  // 測り直すときは、前に縮めた大きさを外してから測る
  btns.forEach(b => {
    b.style.fontSize = '';
    b.style.lineHeight = '';
  });
  // 組み合わせの項目は元から字が小さい（.86em・.74em）ので、em ではなく今の大きさから縮める
  const bases = btns.map(b => parseFloat(getComputedStyle(b).fontSize));
  // 入りきらないボタンがあれば、全部のボタンを同じ割合で縮める（1つずつ縮めると、同じ問題で選択肢ごとに字の大きさが変わるため）。
  // 11px より小さくはしない（スマホの組み合わせの字が約10px になり読みにくかった。30回目のプレイテスト）
  let shrunk = false;
  for (let step = 1; step <= 5 && !btns.every(textFits); step++) {
    shrunk = true;
    btns.forEach((b, i) => {
      b.style.fontSize = `${Math.max(MIN_CHOICE_PX, bases[i] * (1 - step * 0.06))}px`;
      // 組み合わせの項目は CSS で行を詰めてあるので、そのままにする（広げると、かえって入らなくなる）
      if (!b.classList.contains('match-item')) b.style.lineHeight = '1.12';
    });
  }
  // 字を縮めると折れる位置が変わり、「活用できていな／い人材」のように語の途中で折れることがあるので、折り直す（39回目のプレイテストのあと）
  if (shrunk) rebreakMatchText();
}

/**
 * 組み合わせの項目の文を、列の幅に合わせて折る。列の幅は画面で変わるので、文字数では決めず、出してから測る。
 * 1. 列の幅は、その列でいちばん長い「折れない単位」（複合語の中の1語・文節の頭の語）が入るだけは取る。
 *    左右の合計が欄に入らないときは、比で縮める（そのときは、入りきらない1語を字の途中で折るしかない）
 * 2. ブラウザは、文節（word-break: auto-phrase）が行に入りきらないと「テストモニタリ／ングと」のように
 *    字の途中で折る。そう折れた項目だけ、単位の切れ目に <wbr> を入れ、そこでだけ折る（.words）。
 *    折れなかった項目は文節のまま（切れ目を足すと「テスト／技法」のように複合語の中で折れやすくなるため）
 */
export function fitMatchText() {
  const box = answersEl.querySelector<HTMLElement>('.match');
  // 隠れているあいだ（幅が0）は測れないので、次に出すときに任せる
  if (!box?.offsetWidth || !canSegment) return;
  // 前に決めた列の幅を外してから測る。欄の列は 1fr（最小は中身の幅）なので、前の幅が残っていると欄ごと広がったまま測り、
  // 横持ちで決めた広い幅が、縦持ちに戻しても縮まなかった（右の列が画面の外へはみ出した。41回目のプレイテスト）
  for (const i of [0, 1]) {
    box.style.removeProperty(`--col-min-${i}`);
    box.style.removeProperty(`--col-fr-${i}`);
  }
  const items = (col: Element) => [...col.querySelectorAll<HTMLElement>('.match-item')];
  // 字の幅は小数まで測る（scrollWidth などは整数に丸められ、1px 足りないだけの語を見逃す）
  const width = (el: Element) => el.getBoundingClientRect().width;
  // 列ごとに、いちばん長い単位の幅（need）と、いちばん長い項目を1行に並べたときの幅（line）
  const cols = [...box.querySelectorAll('.match-col')].map(col => {
    const sizes = items(col).map(btn => {
      const label = btn.lastElementChild as HTMLElement;
      label.innerHTML = breakUnits(btn.dataset.value!).map(u => `<span class="keep">${esc(u)}</span>`).join('');
      // 文の外に要る幅：番号・すき間・左の余白と枠（文の左端まで）と、右の余白と枠
      const cs = getComputedStyle(btn);
      const around = label.getBoundingClientRect().left - btn.getBoundingClientRect().left + parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth);
      const units = [...label.children].map(width);
      return { need: Math.max(...units) + around, line: units.reduce((a, b) => a + b, 0) + around };
    });
    return { need: Math.max(0, ...sizes.map(s => s.need)), line: Math.max(1, ...sizes.map(s => s.line)) };
  });
  const room = width(box) - parseFloat(getComputedStyle(box).columnGap);
  const scale = Math.min(1, room / (cols[0].need + cols[1].need));
  cols.forEach(({ need, line }, i) => {
    box.style.setProperty(`--col-min-${i}`, `${scale < 1 ? Math.floor(need * scale) : Math.ceil(need)}px`);
    // 残りの幅は、文の長さの比で分ける（左が短い語ばかりの問題で、右の長い文に幅を回す。決まった比だと6組の問題が縦にはみ出す）
    box.style.setProperty(`--col-fr-${i}`, `${line.toFixed(1)}fr`);
  });
  rebreakMatchText();
}

/** 組み合わせの項目のうち、字の途中で折れたものだけ、単位の切れ目（<wbr>）でだけ折るようにする */
function rebreakMatchText() {
  if (!canSegment) return;
  answersEl.querySelectorAll<HTMLElement>('.match-item').forEach(btn => {
    const label = btn.lastElementChild as HTMLElement;
    const text = btn.dataset.value!;
    label.textContent = text;
    label.classList.remove('words');
    if (!breaksMidWord(text, lineStarts(label))) return;
    label.innerHTML = breakUnits(text).map(esc).join('<wbr>');
    label.classList.add('words');
  });
}

/** 文が折り返された位置（2行目以降の頭が何字目か）。1字ずつの位置を測り、上へずれた所を行の頭とみなす */
function lineStarts(el: HTMLElement): number[] {
  const node = el.firstChild;
  if (!(node instanceof Text)) return [];
  const range = document.createRange();
  const starts: number[] = [];
  let top: number | undefined;
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    if (top !== undefined && rect.top > top + rect.height / 2) starts.push(i);
    top = rect.top;
  }
  return starts;
}
