/// <reference types="vite/client" />
// 画面モック：タイトルからエンディングまで、ボタンを押すと次の場面へ進む。中身の数字や名前は仮
// 流れを短く見せるため、戦闘は1問で決着し、昇格試験は最初のクエストで受けられるようにしてある
import { FL_QUESTIONS } from '../src/questions-fl';
import type { QuizQuestion } from '../src/questions';

const A = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;
const root = document.documentElement.style;
root.setProperty('--img-parchment', `url("${A('ui_parchment.png')}")`);
root.setProperty('--img-corner-tl', `url("${A('ui_corner.png')}")`);
root.setProperty('--img-corner-tr', `url("${A('ui_corner_tr.png')}")`);
root.setProperty('--img-corner-bl', `url("${A('ui_corner_bl.png')}")`);
root.setProperty('--img-corner-br', `url("${A('ui_corner_br.png')}")`);

// ===== その場面でのプレイヤーの状態 =====
// 階級はギルドのランク（F→S）。貢献度を貯めて昇格試験に受かると上がる。下がらない
const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
type State = {
  rank: string; points: number; nextPoints: number;
  /** ボスを倒した地域（REGIONS の添字） */
  cleared: number[];
  /** ボスが出ている地域 */
  bossOpen?: number;
};
const nextRank = (r: string) => RANKS[RANKS.indexOf(r) + 1] ?? r;
const examReady = (s: State) => s.points >= s.nextPoints;
const NAME = 'テスト太郎';
const ALL = [0, 1, 2, 3, 4, 5, 6, 7];

const ST = {
  start: { rank: 'F', points: 0, nextPoints: 100, cleared: [] },
  ready: { rank: 'F', points: 100, nextPoints: 100, cleared: [] },
  rankE: { rank: 'E', points: 100, nextPoints: 1000, cleared: [], bossOpen: 0 },
  boss1: { rank: 'E', points: 400, nextPoints: 1000, cleared: [0] },
  // 「残りのボスも倒したことにする」で飛んだ先（そのあいだにランクも上がっている想定）
  allBoss: { rank: 'B', points: 15200, nextPoints: 20000, cleared: ALL },
  clear: { rank: 'B', points: 16200, nextPoints: 20000, cleared: ALL },
} satisfies Record<string, State>;

const REGIONS = [
  { genre: 'テストの基礎', place: 'はじまりの草原', src: 'CTFL', x: 25, y: 19 },
  { genre: 'マネジメント', place: '王都の城塞', src: 'CTAL-TM ほか', x: 50, y: 10 },
  { genre: '分析・設計', place: '賢者の塔', src: 'CTAL-TA ほか', x: 73, y: 13 },
  { genre: '技術・非機能', place: '火の山の鍛冶場', src: 'CTAL-TTA ほか', x: 82, y: 38 },
  { genre: '自動化', place: '歯車の町', src: 'CTAL-TAE ほか', x: 76, y: 64 },
  { genre: 'アジャイル', place: '風車の村', src: 'CTFL-AT ほか', x: 50, y: 70 },
  { genre: 'AI', place: '水晶の森', src: 'CT-AI ほか', x: 20, y: 64 },
  { genre: '分野別', place: '港町', src: 'モバイル ほか', x: 15, y: 33 },
];
const QUESTS: [string, number][] = [
  ['言い張る「仕様です」', 1],
  ['消える「再現しません」', 1],
  ['増える「ついでに直しました」', 2],
  ['隠れる「手元では動きます」', 2],
];

// ===== 部品 =====
const go = (to: string, label: string, cls = 'big-button') => `<button class="${cls}" data-go="${to}">${label}</button>`;
const rankBadge = (r: string, size = '') => `<span class="m-rank r-${r} ${size}"><b>${r}</b>ランク</span>`;
const goddess = (face: 'smile' | 'panic' = 'smile') => `<img class="m-goddess" src="${A(`goddess_face_${face}.png`)}" alt="女神">`;
/** 女神：話の節目（転生・ボス・エンディング・戦いの感想） */
const talk = (text: string, face: 'smile' | 'panic' = 'smile') => `
  <div class="m-bottom"><div class="window m-talk">${goddess(face)}<div class="m-talk-body"><b>女神</b><p>${text}</p></div></div></div>`;
/** 受付嬢：ギルドの仕組み（登録・ランク・依頼・昇格試験） */
const clerk = (text: string) => `
  <div class="m-bottom"><div class="window m-talk"><img class="m-goddess" src="${A('receptionist_face_smile.png')}" alt="受付嬢"><div class="m-talk-body"><b class="m-clerk">受付嬢</b><p>${text}</p></div></div></div>`;
/** 語り（話し手なし） */
const narrate = (text: string, next: string, label = '次へ') => `
  <div class="m-bottom"><div class="window m-narration"><p>${text}</p>${go(next, `${label} ▶`, 'm-next-btn')}</div></div>`;
const backBtn = (to: string, label = 'ギルドへ戻る') => `<button class="m-back" data-go="${to}">◀ ${label}</button>`;
const stars = (n: number) => '★'.repeat(n) + '<span class="off">' + '★'.repeat(4 - n) + '</span>';
const dimBg = (img = 'bg_field.png') => `<img class="m-bg dim" src="${A(img)}" alt=""><div class="m-shade"></div>`;
const center = (html: string) => `<div class="m-center">${html}</div>`;

const playerPlate = (s: State) => {
  const next = nextRank(s.rank);
  return `
  <div class="window m-plate">
    <div class="m-plate-name">${NAME}</div>
    ${rankBadge(s.rank)}
    <div class="m-points">貢献度 <b>${s.points.toLocaleString()}</b></div>
    <div class="m-next"><div class="bar"><div class="bar-fill m-next-fill" style="width:${Math.min(s.points / s.nextPoints, 1) * 100}%"></div></div>
    <small>${examReady(s)
      ? `${next}ランクの昇格試験を受けられる！`
      : `${next}ランクの昇格試験まで あと ${(s.nextPoints - s.points).toLocaleString()}`}</small></div>
  </div>`;
};

// ===== 3 ギルド =====
const guild = (s: State, self: string, mapTo: string, line: string) => `
  <img class="m-bg" src="${A('bg_guild.png')}" alt="">
  <div class="m-guild">
    ${playerPlate(s)}
    <div class="m-menu">
      ${examReady(s) ? `<button class="m-menu-btn exam" data-go="exam"><span>${nextRank(s.rank)}ランク昇格試験</span><small>受けられるようになった！</small></button>` : ''}
      <button class="m-menu-btn main" data-go="${mapTo}"><span>クエストへ</span><small>世界地図で地域を選ぶ</small></button>
      <button class="m-menu-btn" data-go="roster" data-from="${self}"><span>ギルド名簿</span><small>ほかの転生者と比べる</small></button>
      <button class="m-menu-btn" data-go="card" data-from="${self}"><span>冒険者カード</span><small>自分の記録を見る</small></button>
    </div>
  </div>
  ${clerk(line)}`;

// ===== 4 世界地図 =====
/** next を空にすると、その地域へは進めない（モックでは草原だけ作ってある） */
type MapOpt = { s: State; back: string; selected: number | 'final'; next: string; shortcut?: string };
const worldMap = ({ s, back, selected, next, shortcut }: MapOpt) => {
  const bossState = (i: number) => (s.cleared.includes(i) ? 'cleared' : s.bossOpen === i ? 'open' : 'locked');
  const finalOpen = s.cleared.length === REGIONS.length;
  const r = selected === 'final' ? undefined : REGIONS[selected];
  const st = selected === 'final' ? '' : bossState(selected);
  const goBtn = (label: string) => (next ? go(next, label) : `<button class="big-button" disabled>${label}（モックは草原だけ）</button>`);
  return `
  <div class="m-mapscroll"><div class="m-map">
  <img class="m-bg" src="${A('map_world.png')}" alt="">
  ${REGIONS.map((g, i) => `
    <button class="m-pin ${bossState(i)}${i === selected ? ' selected' : ''}" style="left:${g.x}%;top:${g.y}%">
      <span class="m-pin-genre">${g.genre}</span>
      <span class="m-pin-state">${bossState(i) === 'cleared' ? '✔ ボス撃破' : bossState(i) === 'open' ? 'ボス出現中' : ''}</span>
    </button>`).join('')}
  <div class="m-pin final${finalOpen ? ' open' : ''}${selected === 'final' ? ' selected' : ''}" style="left:50%;top:30%"><span class="m-pin-genre">最後のルートコーズ</span><span class="m-pin-state">${finalOpen ? '挑める！' : '🔒 全地域のボスを倒すと開く'}</span></div>
  </div></div>
  <div class="m-topbar">${backBtn(back)}<div class="m-heading">世界地図</div><div class="m-progress">ボス撃破 ${s.cleared.length} / ${REGIONS.length}</div>
    ${shortcut ? `<button class="m-mockjump" data-go="${shortcut}">モック用：残り7地域のボスも倒したことにする ▶</button>` : ''}</div>
  <div class="window m-side">
    ${r ? `
    <div class="m-side-label">選んでいる地域</div>
    <h3>${r.genre}</h3>
    <div class="m-side-place">${r.place}</div>
    <dl class="m-dl"><dt>出題</dt><dd>${r.src}</dd><dt>クエスト</dt><dd>${st === 'locked' ? '0' : '4'} / 4 達成</dd><dt>ボス</dt><dd>${st === 'cleared' ? '撃破' : st === 'open' ? '出現中' : 'まだ'}</dd></dl>
    ${goBtn('この地域へ')}` : `
    <div class="m-side-label">世界の中心</div>
    <h3>最後のルートコーズ</h3>
    <div class="m-side-place">バグの大元</div>
    <dl class="m-dl"><dt>出題</dt><dd>全部のジャンル</dd></dl>
    ${goBtn('挑む')}`}
  </div>`;
};

// ===== 5 クエスト一覧 =====
const questList = (back: string, done: boolean, bossTo: string) => `
  ${dimBg()}
  <div class="m-topbar">${backBtn(back, '世界地図へ')}<div class="m-heading">テストの基礎 ― はじまりの草原</div></div>
  <div class="window m-list">
    ${QUESTS.map(([name, star], i) => `
      <button class="m-row ${done ? 'done' : ''}${!done && i === 0 ? ' selected' : ''}" data-go="accept">
        <span class="m-row-mark">${done ? '✔' : ''}</span>
        <span class="m-row-name">${name}</span>
        <span class="m-stars">${stars(star)}</span>
      </button>`).join('')}
    <button class="m-row boss${bossTo ? ' open selected' : ''}" ${bossTo ? `data-go="${bossTo}"` : 'disabled'}>
      <span class="m-row-mark">👑</span>
      <span class="m-row-name">ルートコーズの〇〇${bossTo ? '<small>出現中！</small>' : '<small>🔒 ほかの4つを達成すると開く</small>'}</span>
      <span class="m-stars">${stars(3)}</span>
    </button>
  </div>`;

// ===== 7 戦闘（ゲーム本体と同じ部品で、決まった場面を出す） =====
type Battle = {
  q: QuizQuestion; phase: 'ask' | 'ok' | 'ng';
  /** 答える前の自分のHPと敵のHP（%）。正解で敵が、まちがいで自分が0になる */
  hp: number; enemyHp: number; time: number;
  ok?: string; ng?: string; next?: string;
  kind?: 'quest' | 'boss' | 'final' | 'exam' | 'check';
  examInfo?: string;
  /** はじめての戦闘で出す、短い案内（読ませずに指し示す） */
  hint?: string;
};
const OX = ['ui_maru.png', 'ui_batsu.png'];
const battle = (b: Battle) => {
  if (b.q.type !== 'choice') throw new Error('モックは選ぶ問題だけ');
  const q = b.q;
  const ox = q.choices.length === 2;
  // 本体は選択肢を混ぜるので、正解が先頭に来ないよう並べ替えて見せる
  const order = ox ? [0, 1] : [2, 0, 3, 1];
  const label = (i: number) => (ox ? `<img class="ox-mark" src="${A(OX[i])}" alt="${q.choices[i]}">` : `<span>${q.choices[i]}</span>`);
  const shown = (i: number) => (ox ? `<img class="inline-mark" src="${A(OX[i])}" alt="${q.choices[i]}">` : q.choices[i]);
  const exam = b.kind === 'exam' || b.kind === 'check';
  const hp = b.phase === 'ng' && b.kind !== 'exam' && b.kind !== 'check' ? 0 : b.hp;
  const enemyHp = b.phase === 'ok' ? 0 : b.enemyHp;
  const enemyImg = b.phase === 'ok' ? 'enemy_shiyou_hurt.png' : b.phase === 'ng' ? 'enemy_shiyou_attack.png' : 'enemy_shiyou.png';
  const message = b.phase === 'ask'
    ? `<p>${q.text}</p>`
    : `<div class="answer-line">${b.phase === 'ok' ? '<span class="verdict good">正解！</span>' : '<span class="verdict bad">不正解…</span>'}
        <span>正解：${shown(q.answer)}</span>${b.phase === 'ng' ? `<span class="yours">あなたの答え：${shown(order.find(i => i !== q.answer)!)}</span>` : ''}</div>
       <div class="explain">${q.explain}</div>
       <div class="source">出典：${q.source}</div>`;
  const answers = b.phase === 'ask'
    ? order.map((idx, i) => `<button class="choice${ox ? ' ox' : ''}" data-go="${idx === q.answer ? b.ok : b.ng}"><span class="key">${i + 1}</span>${label(idx)}</button>`).join('')
    : `<button class="choice next" data-go="${b.next}">${b.kind === 'check' ? '次へ ▶' : '結果へ ▶'}</button>`;
  return `
  <section class="field">
    <img class="bg" src="${A(exam ? 'bg_guild.png' : 'bg_field.png')}" alt="">
    ${b.kind === 'boss' || b.kind === 'final' ? `<div class="m-boss-glitch ${b.kind}"></div>` : ''}
    ${b.kind === 'check'
      ? `<div class="m-crystal"><div class="m-crystal-gem"></div><span>適性検査</span></div>`
      : exam
      ? `<div class="m-exam-sheet"><small>Eランク昇格試験</small>${b.examInfo}</div>`
      : `<div class="enemy-wrap"><div class="enemy-shadow"></div><img class="enemy m-enemy-${b.kind ?? 'quest'}" src="${A(enemyImg)}" alt=""></div>
         <div class="enemy-plate"><div class="bar enemy-bar"><div class="bar-fill" style="width:${enemyHp}%"></div></div></div>`}
    ${b.phase === 'ask' ? `
    <div class="timer${b.time <= 5 ? ' danger' : ''}" role="timer" aria-label="のこり時間">
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="timer-track" cx="50" cy="50" r="42"></circle>
      <circle class="timer-fill" cx="50" cy="50" r="42" pathLength="100" style="stroke-dashoffset:${100 * (1 - b.time / 20)}"></circle></svg>
      <span class="timer-text">${b.time}</span>
    </div>` : ''}
  </section>
  <section class="hud">
    <div class="status"><div class="status-item"><div class="label"><span>HP</span><span id="hpText">${hp} / 100</span></div>
      <div class="bar hp-bar"><div class="bar-fill" style="width:${hp}%"></div></div></div></div>
    <div class="panel-row">
      <div class="window message"><div class="window-body">${message}</div></div>
      <div class="window answers${ox && b.phase === 'ask' ? ' ox' : ''}${b.phase === 'ask' ? '' : ' feedback'}">${answers}</div>
    </div>
  </section>
  ${b.hint ? `<div class="m-hint">${b.hint}</div>` : ''}`;
};

// ===== 8 結果 =====
type Result = { win: boolean; head: string; stats: [string, string][]; extra?: string; buttons: string; line: string; face?: 'smile' | 'panic' };
const result = (o: Result) => `
  ${dimBg()}
  ${center(`<div class="window m-card">
    <h2 class="${o.win ? '' : 'm-lose'}">${o.head}</h2>
    <div class="m-result">
      <dl class="m-dl big">${o.stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      ${o.extra ?? ''}
    </div>
    <div class="m-accept-buttons">${o.buttons}</div>
  </div>`)}
  ${talk(o.line, o.face)}`;
const lose = (retry: string, back: string, backLabel: string, line: string): Result => ({
  win: false, head: '討伐失敗……',
  stats: [['正解数', '3 / 7'], ['最大コンボ', '2'], ['獲得した貢献度', '+ 0']],
  buttons: go(retry, 'もう一度', 'big-button sub') + go(back, backLabel), line, face: 'panic',
});

// ===== 12 ボス登場 =====
const bossIntro = (final: boolean, name: string, line: string, fight: string) => `
  <img class="m-bg boss${final ? ' final' : ''}" src="${A('bg_field.png')}" alt="">
  <div class="m-boss-glitch${final ? ' final' : ''}"></div>
  <img class="m-boss${final ? ' final' : ''}" src="${A('enemy_shiyou_attack.png')}" alt="">
  <div class="m-boss-name"><small>ルートコーズ</small>${name}</div>
  <div class="m-boss-go">${go(fight, '戦う')}</div>
  ${talk(line, 'panic')}`;

// ===== 11 クエスト受注 =====
const acceptCard = (back: string, label: string) => `
  ${dimBg()}
  ${center(`<div class="window m-card m-accept">
    <div class="m-accept-head">討伐依頼</div>
    <div class="m-accept-body">
      <img class="m-accept-enemy" src="${A('enemy_shiyou.png')}" alt="">
      <div>
        <h2>言い張る「仕様です」</h2>
        <dl class="m-dl"><dt>ジャンル</dt><dd>テストの基礎</dd><dt>難しさ</dt><dd class="m-stars">${stars(1)}</dd><dt>問題数</dt><dd>6〜10問くらい</dd><dt>報酬</dt><dd>貢献度 最大 100</dd></dl>
        <p class="m-note">何を報告しても「仕様です」と言い張るバグ。仕様とテストの関係が分かれば倒せる。</p>
      </div>
    </div>
    <div class="m-accept-buttons">${go(back, 'やめる', 'big-button sub')}${go('battle', label)}</div>
  </div>`)}`;

// 名簿とカードは、来たギルドへ戻す
let fromGuild = 'guild-e';
const GUILD_STATE: Record<string, State> = { 'guild-start': ST.start, 'guild-ready': ST.ready, 'guild-e': ST.rankE, 'guild-clear': ST.clear };
const guildState = () => GUILD_STATE[fromGuild] ?? ST.rankE;

const q = (id: string) => FL_QUESTIONS.find(x => x.id === id)!;
const QUEST_Q = q('fl-8');
const EXAM_Q = q('fl-1');
const CHECK_Q = q('fl-12');
const BOSS_Q = q('fl-16');
const FINAL_Q = q('fl-15');

type Scene = { title: string; battle?: boolean; html: () => string };
const SCENES: Record<string, Scene> = {
  // ----- はじめて遊ぶ -----
  title: {
    title: '1 タイトル',
    html: () => `
      <img class="m-bg" src="${A('bg_field.png')}" alt="">
      <div class="m-title">
        <div class="m-logo">QA転生クエスト</div>
        <div class="m-sub">テストせずにリリースされた異世界で、バグを退治せよ</div>
        <div class="m-title-buttons">${go('prologue', 'はじめから')}${go('guild-e', 'つづきから', 'big-button sub')}</div>
      </div>`,
  },
  // ----- オープニング（異世界転生の定番：不幸な死 → 白い空間で女神が謝る → 転生特典 → 到着） -----
  prologue: {
    title: '2 プロローグ（リリース前夜）',
    html: () => `
      <img class="m-bg" src="${A('bg_office_night.png')}" alt="">
      ${narrate('リリース前夜、午前2時。テスト結果は真っ赤のまま。<br>……ちょっとだけ、目を閉じよう。', 'void')}`,
  },
  void: {
    title: '3 白い空間（女神が謝る）',
    html: () => `
      <img class="m-bg" src="${A('bg_void.png')}" alt="">
      <img class="m-goddess-big" src="${A('goddess_face_panic.png')}" alt="女神">
      ${talk('あっ、起きた？ ご、ごめんね！ ワタシの作った世界のバグがそっちにはみ出して、キミを巻き込んじゃったの……！', 'panic')}
      <div class="m-skip">${go('void-world', '次へ ▶', 'm-next-btn')}</div>`,
  },
  'void-world': {
    title: '3 白い空間（世界の説明と転生特典）',
    html: () => `
      <img class="m-bg" src="${A('bg_void.png')}" alt="">
      ${center(`<div class="window m-card m-world">
        <h2>女神の世界</h2>
        <ul>
          <li>ワタシが作った、まるごとシミュレーションの世界</li>
          <li>テストせずにリリースしたら、バグが魔物になって湧いちゃった</li>
          <li>おわびの特典：<b>キミのテストの知識</b>を、そのまま持っていける</li>
        </ul>
        ${go('arrive', '転生する')}
      </div>`)}
      ${talk('お願い、テストのプロさん。その知識で、ワタシの世界のバグを退治して！')}`,
  },
  arrive: {
    title: '4 始まりの町に着く',
    html: () => `
      <img class="m-bg" src="${A('bg_town.png')}" alt="">
      <div class="m-place">始まりの町</div>
      ${talk('着いた！ まずは冒険者ギルドで登録してね。登録しないと、依頼を受けられないの。')}
      <div class="m-skip">${go('register', 'ギルドへ入る ▶', 'm-next-btn')}</div>`,
  },
  // ----- チュートリアル（冒険者ギルドの定番：受付で登録 → 適性検査 → ギルドカード → 最初の依頼） -----
  register: {
    title: '5 ギルドに登録する（名前）',
    html: () => `
      ${dimBg('bg_guild.png')}
      ${center(`<div class="window m-card m-form">
        <div class="m-accept-head">冒険者 登録用紙</div>
        <label>お名前<input class="m-input" value="${NAME}" aria-label="名前"></label>
        <p class="m-note">ギルドの名簿に、この名前で載ります（あとで変えられます）</p>
        ${go('check', '登録する')}
      </div>`)}
      ${clerk('ようこそ、冒険者ギルドへ。新規のご登録ですね。こちらの用紙に、お名前をお願いします。')}`,
  },
  check: {
    title: '6 適性検査（はじめての1問）', battle: true,
    html: () => battle({ q: CHECK_Q, kind: 'check', phase: 'ask', hp: 100, enemyHp: 0, time: 15, ok: 'check-done', ng: 'check-done-ng', hint: '正しいと思うほうを押してね<br><small>左上の円が残り時間</small>' }),
  },
  'check-done': {
    title: '6 適性検査（答えると解説が出る）', battle: true,
    html: () => battle({ q: CHECK_Q, kind: 'check', phase: 'ok', hp: 100, enemyHp: 0, time: 0, next: 'license', hint: '答えたあとは、解説と出典が出るよ' }),
  },
  'check-done-ng': {
    title: '6 適性検査（まちがえても先へ進む）', battle: true,
    html: () => battle({ q: CHECK_Q, kind: 'check', phase: 'ng', hp: 100, enemyHp: 0, time: 0, next: 'license', hint: 'まちがえても大丈夫。解説で覚えよう' }),
  },
  license: {
    title: '7 ギルドカードをもらう',
    html: () => `
      ${dimBg('bg_guild.png')}
      ${center(`<div class="window m-card m-issue">
        <div class="m-license-label">GUILD LICENSE</div>
        <div class="m-plate-name">${NAME}</div>
        ${rankBadge('F')}
        <ol class="m-howto">
          <li>依頼をこなすと<b>貢献度</b>が貯まる</li>
          <li>貯まると<b>昇格試験</b>を受けられる</li>
          <li>合格すると<b>ランクが上がる</b>（F → S）</li>
        </ol>
        ${go('first-quest', '受け取る')}
      </div>`)}
      ${clerk('こちらがギルドカードです。最初はみなさん Fランクから。くわしい仕組みは、そのときどきにご案内しますね。')}`,
  },
  'first-quest': {
    title: '11 クエスト受注（最初の依頼をすすめられる）',
    html: () => acceptCard('license', '挑む') + clerk('さっそくですが、初心者向けの依頼があります。草原に出る小さなバグの退治です。'),
  },
  'guild-start': {
    title: '8 ギルド（最初の依頼に失敗して戻った）',
    html: () => guild(ST.start, 'guild-start', 'map-start', 'おかえりなさい。依頼は何度でも受け直せますから、気を落とさずに。'),
  },
  'map-start': {
    title: '9 世界地図（はじまりの草原を選ぶ）',
    html: () => worldMap({ s: ST.start, back: 'guild-start', selected: 0, next: 'quests-start' }),
  },
  'quests-start': {
    title: '10 クエスト一覧',
    html: () => questList('map-start', false, ''),
  },
  accept: {
    title: '11 クエスト受注',
    html: () => acceptCard('quests-start', '挑む'),
  },
  // ----- クエストの戦闘 -----
  battle: {
    title: '12 戦闘（問題）', battle: true,
    html: () => battle({ q: QUEST_Q, phase: 'ask', hp: 50, enemyHp: 18, time: 12, ok: 'battle-ok', ng: 'battle-ng', hint: '正解すると攻撃！<br><small>まちがえるか時間切れで反撃される</small>' }),
  },
  'battle-ok': {
    title: '12 戦闘（正解して倒した）', battle: true,
    html: () => battle({ q: QUEST_Q, phase: 'ok', hp: 50, enemyHp: 18, time: 0, next: 'result-win' }),
  },
  'battle-ng': {
    title: '12 戦闘（まちがえてHPがゼロ）', battle: true,
    html: () => battle({ q: QUEST_Q, phase: 'ng', hp: 50, enemyHp: 18, time: 0, next: 'result-lose' }),
  },
  'result-win': {
    title: '13 結果（勝ち・昇格試験が開く）',
    html: () => result({
      win: true, head: '討伐成功！',
      stats: [['正解数', '7 / 8'], ['最大コンボ', '5'], ['獲得した貢献度', '+ 100']],
      extra: `<div class="m-rankup">貢献度が 100 に届いた！<br>${rankBadge('E', 'sm')} 昇格試験を<br>受けられるようになった</div>`,
      buttons: go('accept', 'もう一度', 'big-button sub') + go('guild-ready', 'ギルドへ戻る'),
      line: 'さすがテストのプロ！ ……え、ワタシのコード？ 見なくていいよ!?',
    }),
  },
  'result-lose': {
    title: '13 結果（負け）',
    html: () => result(lose('battle', 'guild-start', 'ギルドへ戻る', 'ドンマイ！ 解説を読んだら、次はきっと勝てるよ。……バグが強いのはワタシのせいだけど。')),
  },
  // ----- 昇格試験 -----
  'guild-ready': {
    title: '8 ギルド（昇格試験を受けられる）',
    html: () => guild(ST.ready, 'guild-ready', 'map-start', '初依頼の達成、おつかれさまでした！ 貢献度が届いたので昇格試験を受けられます。ほかの依頼は「クエストへ」から地図で選べますよ。'),
  },
  exam: {
    title: '14 昇格試験（受ける前の確認）',
    html: () => `
      ${dimBg('bg_guild.png')}
      ${center(`<div class="window m-card m-accept">
        <div class="m-accept-head">昇格試験</div>
        <div class="m-accept-body">
          <div class="m-emblem r-E m-exam-emblem"><b>E</b><span>ランク</span></div>
          <div>
            <h2>Eランク昇格試験</h2>
            <dl class="m-dl"><dt>出題</dt><dd>これまでに行った地域から</dd><dt>問題数</dt><dd>10問</dd><dt>合格</dt><dd>7問以上 正解</dd><dt>落ちたら</dt><dd>何も失わない。また受けられる</dd></dl>
            <p class="m-note">受かるとEランクに上がる。戦闘と同じ画面で、1問ずつ答える。</p>
          </div>
        </div>
        <div class="m-accept-buttons">${go('guild-ready', 'あとで', 'big-button sub')}${go('exam-battle', '受ける')}</div>
      </div>`)}
      ${clerk('昇格試験は10問です。落ちても何も失いませんから、気楽にどうぞ。')}`,
  },
  'exam-battle': {
    title: '14 昇格試験（問題）', battle: true,
    html: () => battle({ q: EXAM_Q, kind: 'exam', phase: 'ask', hp: 100, enemyHp: 0, time: 8, ok: 'exam-ok', ng: 'exam-ng', examInfo: '<b>第10問</b>ここまで 6問正解 ― あと1問で合格' }),
  },
  'exam-ok': {
    title: '14 昇格試験（正解して合格）', battle: true,
    html: () => battle({ q: EXAM_Q, kind: 'exam', phase: 'ok', hp: 100, enemyHp: 0, time: 0, next: 'rankup', examInfo: '<b>第10問</b>7問正解 ― 合格ライン到達！' }),
  },
  'exam-ng': {
    title: '14 昇格試験（まちがえて不合格）', battle: true,
    html: () => battle({ q: EXAM_Q, kind: 'exam', phase: 'ng', hp: 100, enemyHp: 0, time: 0, next: 'exam-fail', examInfo: '<b>第10問</b>6問正解 ― 合格まで1問足りない' }),
  },
  'exam-fail': {
    title: '14 昇格試験（不合格）',
    html: () => result({
      win: false, head: '昇格試験 不合格……',
      stats: [['正解数', '6 / 10'], ['合格ライン', '7問'], ['失ったもの', 'なし']],
      extra: '<div class="m-rankup">いつでも<br>また受けられる</div>',
      buttons: go('exam', 'もう一度受ける', 'big-button sub') + go('guild-ready', 'ギルドへ戻る'),
      line: 'あと1問だったのに〜！ 解説を読んで、また挑もう！', face: 'panic',
    }),
  },
  rankup: {
    title: '15 昇格（試験に合格）',
    html: () => `
      ${dimBg('bg_guild.png')}
      <div class="m-rays"></div>
      ${center(`<div class="m-rankup-big">
        <div class="m-pass">昇格試験 合格！</div>
        <div class="m-rankup-label">ランクアップ</div>
        <div class="m-emblem r-E"><b>E</b><span>ランク</span></div>
        <div class="m-rank-steps">${RANKS.map((r, i) => `<span class="${i < 1 ? 'past' : i === 1 ? 'now' : ''}">${r}</span>`).join('<i>›</i>')}</div>
        ${go('guild-e', 'つづける')}
      </div>`)}`,
  },
  // ----- 地域のボス -----
  'guild-e': {
    title: '8 ギルド（Eランク・ボスが出た）',
    html: () => guild(ST.rankE, 'guild-e', 'map-boss', '緊急のお知らせです。はじまりの草原に、ルートコーズが現れました。草原の依頼をこなしたあなたなら……！'),
  },
  'map-boss': {
    title: '9 世界地図（草原にボスが出ている）',
    html: () => worldMap({ s: ST.rankE, back: 'guild-e', selected: 0, next: 'quests-boss' }),
  },
  'quests-boss': {
    title: '10 クエスト一覧（ボスが開いた）',
    html: () => questList('map-boss', true, 'boss'),
  },
  boss: {
    title: '18 ボス登場',
    html: () => bossIntro(false, 'ルートコーズの〇〇', 'あっ、それ……ワタシが最初に書いたコードから生まれた子かも……！', 'boss-battle'),
  },
  'boss-battle': {
    title: '12 戦闘（ボス・問題）', battle: true,
    html: () => battle({ q: BOSS_Q, kind: 'boss', phase: 'ask', hp: 40, enemyHp: 12, time: 6, ok: 'boss-ok', ng: 'boss-ng' }),
  },
  'boss-ok': {
    title: '12 戦闘（ボスを倒した）', battle: true,
    html: () => battle({ q: BOSS_Q, kind: 'boss', phase: 'ok', hp: 40, enemyHp: 12, time: 0, next: 'result-boss' }),
  },
  'boss-ng': {
    title: '12 戦闘（ボスに負けた）', battle: true,
    html: () => battle({ q: BOSS_Q, kind: 'boss', phase: 'ng', hp: 40, enemyHp: 12, time: 0, next: 'result-boss-lose' }),
  },
  'result-boss': {
    title: '13 結果（ボスに勝った）',
    html: () => result({
      win: true, head: 'ルートコーズ撃破！',
      stats: [['正解数', '9 / 10'], ['最大コンボ', '6'], ['獲得した貢献度', '+ 300']],
      extra: '<div class="m-rankup">はじまりの草原の<br>バグが止まった！</div>',
      buttons: go('map-cleared', '世界地図へ'),
      line: '草原、静かになったね……。ほかの地域にも、ワタシの「やらかし」が眠ってるの。',
    }),
  },
  'result-boss-lose': {
    title: '13 結果（ボスに負けた）',
    html: () => result(lose('boss', 'map-boss', '世界地図へ', 'ルートコーズは手強いね……。もう一回いこ！')),
  },
  // ----- 最後のルートコーズ -----
  'map-cleared': {
    title: '9 世界地図（草原のボスを倒した）',
    html: () => worldMap({ s: ST.boss1, back: 'guild-e', selected: 1, next: '', shortcut: 'map-final' }),
  },
  'map-final': {
    title: '9 世界地図（全地域のボスを倒した）',
    html: () => worldMap({ s: ST.allBoss, back: 'guild-clear', selected: 'final', next: 'boss-final' }),
  },
  'boss-final': {
    title: '18 ボス登場（最後のルートコーズ）',
    html: () => bossIntro(true, 'ルートコーズの〇〇〇〇', 'こ、これ……世界を作った初日の、ワタシの「テストはあとでいっか」……！', 'final-battle'),
  },
  'final-battle': {
    title: '12 戦闘（最後のルートコーズ・問題）', battle: true,
    html: () => battle({ q: FINAL_Q, kind: 'final', phase: 'ask', hp: 30, enemyHp: 8, time: 4, ok: 'final-ok', ng: 'final-ng' }),
  },
  'final-ok': {
    title: '12 戦闘（最後のルートコーズを倒した）', battle: true,
    html: () => battle({ q: FINAL_Q, kind: 'final', phase: 'ok', hp: 30, enemyHp: 8, time: 0, next: 'ending' }),
  },
  'final-ng': {
    title: '12 戦闘（最後のルートコーズに負けた）', battle: true,
    html: () => battle({ q: FINAL_Q, kind: 'final', phase: 'ng', hp: 30, enemyHp: 8, time: 0, next: 'result-final-lose' }),
  },
  'result-final-lose': {
    title: '13 結果（最後のルートコーズに負けた）',
    html: () => result(lose('boss-final', 'map-final', '世界地図へ', 'あとちょっとだったのに……！ ワタシも応援してるから！')),
  },
  ending: {
    title: '19 エンディング（再発防止策）',
    html: () => `
      ${dimBg()}
      ${center(`<div class="window m-card m-ending">
        <h2>再発防止策</h2>
        <ol>
          <li>リリースの前に、ちゃんとテストする</li>
          <li>レビューを「あとで見る」にしない</li>
          <li>「仕様です」で片づけず、根本原因を探す</li>
          <li>テストの専門家を、最初からチームに入れる</li>
        </ol>
        <p class="m-sign">― 世界の開発者　女神（反省中）</p>
        <div class="m-accept-buttons">${go('guild-clear', 'ギルドへ戻る')}</div>
      </div>`)}
      ${talk('ほんとにありがとう……！ 次の世界は、最初からキミと一緒に作りたいな。')}`,
  },
  'guild-clear': {
    title: '8 ギルド（クリアしたあと）',
    html: () => guild(ST.clear, 'guild-clear', 'map-final', 'おかえりなさい、英雄さん。……とはいえ小さなバグの依頼は、まだまだ届いていますよ？'),
  },
  // ----- ギルドから寄り道 -----
  roster: {
    title: '16 ギルド名簿',
    html: () => {
      const s = guildState();
      return `
      ${dimBg('bg_guild.png')}
      <div class="m-topbar">${backBtn(fromGuild)}<div class="m-heading">ギルド名簿</div></div>
      <div class="window m-list m-roster">
        <div class="m-roster-head"><span>#</span><span>名前</span><span>ランク</span><span>貢献度</span></div>
        ${[
          ['境界値マニア', 'S', 98210], ['デシジョン姫', 'A', 75400], ['探索の旅人', 'A', 61230],
          ['リグレ職人', 'B', 30120], ['ペアワイズ', 'B', 25800], ['名無しの転生者', 'C', 4100],
        ].map(([n, r, p], i) => `<div class="m-roster-row"><span>${i + 1}</span><span>${n}</span><span>${rankBadge(r as string, 'sm')}</span><span>${(p as number).toLocaleString()}</span></div>`).join('')}
        <div class="m-roster-row me"><span>${s.points > 10000 ? 9 : 128}</span><span>${NAME}（あなた）</span><span>${rankBadge(s.rank, 'sm')}</span><span>${s.points.toLocaleString()}</span></div>
      </div>`;
    },
  },
  card: {
    title: '17 冒険者カード',
    html: () => {
      const s = guildState();
      const played = s.points > 0;
      return `
      ${dimBg('bg_guild.png')}
      <div class="m-topbar">${backBtn(fromGuild)}<div class="m-heading">冒険者カード</div></div>
      <div class="window m-license">
        <div class="m-license-left">
          <div class="m-license-label">GUILD LICENSE</div>
          <div class="m-plate-name">${NAME}</div>
          ${rankBadge(s.rank)}
          <dl class="m-dl"><dt>貢献度</dt><dd>${s.points.toLocaleString()}</dd><dt>クエスト</dt><dd>${played ? 18 : 0} 達成</dd><dt>正解率</dt><dd>${played ? '78%' : '―'}</dd></dl>
          <div class="m-license-label">倒したルートコーズ</div>
          <div class="m-bosses">${REGIONS.map((r, i) => `<span class="${s.cleared.includes(i) ? 'got' : ''}" title="${r.genre}">${s.cleared.includes(i) ? '👑' : '？'}</span>`).join('')}<span class="final">？</span></div>
        </div>
        <div class="m-license-right">
          <div class="m-license-label">ジャンルごとの正解率</div>
          ${REGIONS.map((r, i) => {
            const v = played ? [86, 72, 64, 40, 55, 0, 30, 0][i] : 0;
            return `<div class="m-acc"><span>${r.genre}</span><div class="bar"><div class="bar-fill m-acc-fill" style="width:${v}%"></div></div><b>${v ? v + '%' : '―'}</b></div>`;
          }).join('')}
        </div>
      </div>`;
    },
  },
};

// ?shot を付けると撮影用に画面切り替えを隠す。?from=guild-start などで名簿・カードの元のギルドを決める
const params = new URLSearchParams(location.search);
if (params.has('shot')) document.body.classList.add('shot');
fromGuild = params.get('from') ?? fromGuild;
const game = document.getElementById('game')!;
const nav = document.getElementById('mockNav')!;
nav.innerHTML = Object.entries(SCENES).map(([id, s]) => `<a href="#${id}">${s.title}</a>`).join('');

function show() {
  const id = location.hash.slice(1) || 'title';
  const scene = SCENES[id] ?? SCENES.title;
  game.className = scene.battle ? 'game m-battle' : 'game mock';
  game.dataset.screen = id;
  game.innerHTML = scene.html();
  document.title = `${scene.title}｜画面モック`;
  // スマホの地図は横に流すので、選んでいる地域が見える位置にしておく
  const scroller = game.querySelector<HTMLElement>('.m-mapscroll');
  const selected = game.querySelector<HTMLElement>('.m-pin.selected');
  if (scroller && selected) scroller.scrollLeft = selected.offsetLeft - scroller.clientWidth / 2;
}
// ボタンの data-go で次の場面へ進む
game.addEventListener('click', e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
  if (!el) return;
  if (el.dataset.from) fromGuild = el.dataset.from;
  location.hash = el.dataset.go!;
});
window.addEventListener('hashchange', show);
show();
