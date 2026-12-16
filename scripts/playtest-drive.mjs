// プレイテスト用：ヘッドレスのブラウザ（Edge・Chrome）を CDP で操作する小さな道具。
// サブエージェントにペルソナを演じさせて遊ばせるときに使う（ブラウザは --remote-debugging-port=PORT で起動しておく）
// 使い方: node scripts/playtest-drive.mjs <port> <command> [args]
//   see              画面の文字と、押せるボタンの番号一覧を出す
//   click N [+S]     see で出た番号 N のボタンを押し、少し待って see を出す
//   keys [+S] K1 ..  キーを順に押す（1, 2, A, Enter, Backspace ...）。最後に see を出す
//   drag dN tM       つかめるカード dN を、置ける場所 tM へドラッグする
//   pace CPS BASE    ペルソナの読む速さ（1秒に読む文字数）と、答えを決めるのにかかる秒数を決める。引数なしで今の値を出す
//   type TEXT        入力欄に文字を入れる
//   wait MS          待つ
//   shot PATH [W H]  スクリーンショットを保存（PNG）
//   eval JS          JavaScript を評価して結果を出す
//   viewport W H     画面の大きさを決める（以後のコマンドでも使う。viewport off で戻す）
//   skill NAME       ペルソナの知識を決める（7割・6割・9割。skill off で戻す。引数なしで今の値と、出た目の数を出す）
//
// skill を決めると、戦闘で選択肢が出るたびに、その問題を「知っている／知らない」をサイコロで決めて see に出す。
// 確率は試算（src/gameSim.ts の SIM_PLAYERS）と同じ：難しさごとの正答率、前に正解した問題は known、前にまちがえた問題は +relearn。
// AI のテスターは正答率が9割5分あり、ふつうの遊び手よりずっと高いので、7割の遊び手の遊び方を見るために使う（2026-12-16）。
// 目は作戦を選んだあと（選択肢が出てから）に出す。先に出すと、作戦を答えの当たり外れで選べてしまう。
// 同じ問題に答えているあいだは同じ目（読み込み直しても振り直さない）。
//
// 制限時間は「プレイ時間」で進める。エージェントが考えている実時間は数えず（コマンドの外ではページの時計を止める）、
// 戦闘で答えを押すたびに、人がその問題を読んで答えるのにかかる時間だけ、ページの時計を進めてから押す：
//   作戦を押すとき：作戦は問題文の前に選ぶので、時計は動いていない（進めない）
//   その問題で最初に答えを押すとき：BASE ＋（問題文の残り ＋ 選択肢・項目の文字数）÷ CPS 秒
//     問題文の残り：作戦のときに半分読んでいれば文字数 × 0.5（いまのゲームでは起きない）、ふつうは文字数そのまま
//   同じ問題で2回目からの押下（並べ替え・組み合わせ）：1回につき 0.6 秒
//   +S を付けると、迷った時間として S 秒を足す（例：keys +8 2 ＝ 8秒迷ってから 2 を押す）
//   戦闘中の道具（手札）を押すときは、読む時間は足さない（人は問題を見てすぐ押せるので）。1回 0.6 秒＋迷った時間
// 進めた結果、制限時間を過ぎていれば押す前に時間切れになる。その後のキーは押さない。
// 作戦は問題文の前に、答えの欄に並んだボタンで選ぶ（問題文の窓には次の問題の札だけが出る）。作戦のあいだは時計が動かない。
// 答えている最中のコマンドでは、押し終わるまでページの時計を止める（道具が動く実時間を数えないため）。
// 作戦と答えは別のコマンドで押す。作戦を選ぶキーのあとに続けてキーを書いても、作戦だけ押して止まる
// 時計を進めるには、ページの開発用の __battle() を使う（npm run dev で開いたときだけ）
const [port, cmd, ...args] = process.argv.slice(2);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
// ゲームのページ（http）を選ぶ。Edge は画面なしでも「同期の確認」のページ（edge://）を先に開くことがある
// 拡張（広告ブロックなど）が自分のページを http で開くこともあるので、手元の開発サーバーのページを先に探す
const page = targets.find(t => t.type === 'page' && /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(t.url))
  ?? targets.find(t => t.type === 'page' && t.url.startsWith('http')) ?? targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async expr => {
  const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description ?? 'eval error');
  return m.result?.result?.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const CLOCK = `(() => {
  if (!window.__ptc) {
    const real = performance.now.bind(performance);
    let off = 0, frozenAt = null;
    window.__ptc = {
      freeze() { if (frozenAt === null) frozenAt = real(); },
      thaw() { if (frozenAt !== null) { off += real() - frozenAt; frozenAt = null; } },
      /** 時計を ms だけ先へ進める（人が読んで考えた時間） */
      advance(ms) { off -= ms; },
    };
    performance.now = () => (frozenAt !== null ? frozenAt : real()) - off;
  }
})()`;

const SKILL_KEY = '__pt_skill';
const FATE_KEY = '__pt_fate';
/** 試算の遊び手（src/gameSim.ts の SIM_PLAYERS と同じ値。変えたらこちらも合わせる） */
const SKILLS = {
  '7割': { accuracy: { easy: 0.75, normal: 0.65, hard: 0.5 }, known: 0.85, relearn: 0.05 },
  '6割': { accuracy: { easy: 0.66, normal: 0.56, hard: 0.42 }, known: 0.8, relearn: 0.05 },
  '9割': { accuracy: { easy: 0.95, normal: 0.9, hard: 0.8 }, known: 0.97, relearn: 0.05 },
};
/**
 * 選択肢が出ていれば、その問題を知っているかをサイコロで決めて（決めてあればそれを）1行で返す。出ていなければ空文字。
 * 目は localStorage に問題と戦いの何問目かで覚えておく（同じ問題のあいだは振り直さない）
 */
const FATE = `(() => {
  const skill = JSON.parse(localStorage.getItem('${SKILL_KEY}') || 'null');
  const b = window.__battle?.();
  const a = document.getElementById('answers');
  if (!skill || !b || b.phase !== 'question' || !a || a.classList.contains('tactics') || !a.querySelector('button')) return '';
  const q = b.current.question;
  const key = [q.id, b.answeredCount, b.correctCount, b.pool.length].join(':');
  const st = JSON.parse(localStorage.getItem('${FATE_KEY}') || '{"key":"","fate":"","know":0,"miss":0}');
  if (st.key !== key) {
    const seen = JSON.parse(localStorage.getItem('qa-isekai-quest/save') || '{}').seen?.[q.id];
    const diff = window.__difficulty?.(q.id) ?? 'normal';
    const base = skill.model.accuracy[diff];
    const chance = seen?.ok ? Math.max(base, skill.model.known) : seen ? Math.min(1, base + skill.model.relearn) : base;
    st.key = key;
    st.fate = Math.random() < chance ? 'know' : 'miss';
    st[st.fate]++;
    localStorage.setItem('${FATE_KEY}', JSON.stringify(st));
  }
  return st.fate === 'know'
    ? '=== ペルソナの知識（' + skill.name + '）：この問題は「知っている」。自分の知識で答える ===\\n'
    : '=== ペルソナの知識（' + skill.name + '）：この問題は「知らない」。正解だと思う答えは選ばず、迷ったすえに、まちがいの中でいちばんそれらしい答えを選ぶ（2つ選ぶ・並べ替え・組み合わせは、少なくとも1か所まちがえる）。迷った時間は +S で足す。切り分け・リトライで選択肢が減ったあとは、目は使わず残りから当てずっぽうに選ぶ ===\\n';
})()`;

const PACE_KEY = '__pt_pace';
const PACE_DEFAULT = { cps: 9, base: 1.5 };
const VIEWPORT_KEY = '__pt_viewport';

/**
 * いま制限時間つきで答えている最中なら、この1回の押下にかかる人の時間（ミリ秒）を返し、時計を進める。
 * 答えている最中でなければ null。結果の文字列も返す
 */
const ANSWER_TIME = (extraSec, item = false) => `(() => {
  const b = window.__battle?.();
  const answers = document.getElementById('answers');
  if (!b || b.phase !== 'question' || !answers || answers.classList.contains('tactics') || !answers.querySelector('button')) return null;
  const pace = Object.assign(${JSON.stringify(PACE_DEFAULT)}, JSON.parse(localStorage.getItem('${PACE_KEY}') || '{}'));
  const q = b.current.question;
  const key = q.id + ':' + b.answeredCount;
  const pt = window.__ptc;
  // 問題が変わったら数え直す。読む時間は、その問題で最初に答えを押すときに1回だけ足す
  if (pt.qid !== key) { pt.qid = key; pt.spent = 0; pt.read = false; pt.halfRead = false; }
  let ms = ${extraSec} * 1000;
  if (${item}) ms += 600;
  else if (!pt.read) {
    const shown = q.type === 'choice' || q.type === 'multi' ? q.choices.join('') : q.type === 'order' ? q.items.join('') : q.pairs.flat().join('');
    pt.read = true;
    ms += (pace.base + (q.text.length * (pt.halfRead ? 0.5 : 1) + shown.length) / pace.cps) * 1000;
  } else ms += 600;
  pt.spent += ms;
  pt.advance(ms);
  return { spent: pt.spent / 1000, limit: b.current.timeLimit };
})()`;
/**
 * 作戦を選ぶ押下にかかる人の時間。制限時間が動いていれば（問題文が出ていれば）、1秒＋問題文の半分を読む時間だけ時計を進める。
 * 作戦を選んでいるところでなければ null
 */
const TACTIC_TIME = extraSec => `(() => {
  const b = window.__battle?.();
  const box = document.getElementById('answers');
  if (!b || b.phase !== 'question' || !box || !box.classList.contains('tactics') || !box.querySelector('[data-tactic]')) return null;
  const pt = window.__ptc;
  const key = b.current.question.id + ':' + b.answeredCount;
  if (pt.qid !== key) { pt.qid = key; pt.spent = 0; pt.read = false; pt.halfRead = false; }
  if (document.getElementById('timerBox').hidden) return { running: false };
  const pace = Object.assign(${JSON.stringify(PACE_DEFAULT)}, JSON.parse(localStorage.getItem('${PACE_KEY}') || '{}'));
  const ms = (${extraSec} + 1 + b.current.question.text.length * 0.5 / pace.cps) * 1000;
  pt.halfRead = true;
  pt.spent += ms;
  pt.advance(ms);
  return { running: true, spent: pt.spent / 1000, limit: b.current.timeLimit };
})()`;
const IN_QUESTION = `(() => { const b = window.__battle?.(); return !!b && b.phase === 'question'; })()`;
/** 作戦を選んでいるところか */
const CHOOSING_TACTIC = `(() => { const t = document.getElementById('answers'); return !!t && t.classList.contains('tactics') && !!t.querySelector('[data-tactic]'); })()`;
/** 選択肢が出ていて、答えている最中か（このあいだは押し終わるまで時計を止める） */
const ANSWERING = `(() => { const b = window.__battle?.(); const a = document.getElementById('answers'); return !!b && b.phase === 'question' && !!a && !a.classList.contains('tactics') && !!a.querySelector('button'); })()`;

/** +S（迷った秒数）を引数から取り出す */
function splitThink(list) {
  const think = list.filter(a => /^\+\d+(\.\d+)?$/.test(a)).reduce((n, a) => n + Number(a.slice(1)), 0);
  return { think, rest: list.filter(a => !/^\+\d+(\.\d+)?$/.test(a)) };
}

/**
 * 押したあと、画面が落ち着くまで待つ（1.5秒）。待つあいだに選択肢が出て制限時間が動き出したら、そこで時計を止める
 * （作戦を選んだあとの待ち時間が、答える時間に入らないように）
 */
async function settle() {
  for (let t = 0; t < 1500; t += 100) {
    if (await evaluate(ANSWERING)) { await evaluate('window.__ptc.freeze()'); return; }
    await sleep(100);
  }
}

/** 押す前に、人がかけた時間だけ時計を進める。時間切れになったら false */
async function spendTime(think, log, item = false) {
  if (await evaluate(CHOOSING_TACTIC)) {
    const t = await evaluate(TACTIC_TIME(think));
    if (!t?.running) return true;
    await sleep(120);
    const alive = await evaluate(IN_QUESTION);
    log.push(alive
      ? `（プレイ時間：作戦を選ぶまでに ${t.spent.toFixed(1)}秒 / 制限時間 ${t.limit}秒）`
      : `（プレイ時間：作戦を選ぶまでに ${t.spent.toFixed(1)}秒かかり、制限時間 ${t.limit}秒を過ぎて時間切れ。押せなかった）`);
    return alive;
  }
  const t = await evaluate(ANSWER_TIME(think, item));
  if (!t) return true;
  await sleep(120); // 時計が進んだのを、ページの残り時間の計算に気づかせる
  const alive = await evaluate(IN_QUESTION);
  log.push(alive
    ? `（プレイ時間：この問題に ${t.spent.toFixed(1)}秒 / 制限時間 ${t.limit}秒）`
    : `（プレイ時間：${t.spent.toFixed(1)}秒かかり、制限時間 ${t.limit}秒を過ぎて時間切れ。押せなかった）`);
  return alive;
}

const SEE_SCREEN = `(() => {
  const vis = el => el.offsetParent !== null || getComputedStyle(el).position === 'fixed';
  document.querySelectorAll('[data-pt]').forEach(e => e.removeAttribute('data-pt'));
  // ○×は画像なので、alt を見えない文字として横に置いて読めるようにする
  document.querySelectorAll('img[alt]:not([data-alt-done])').forEach(img => {
    if (!img.alt) return;
    img.dataset.altDone = '1';
    const s = document.createElement('span');
    s.textContent = img.alt;
    s.style.cssText = 'position:absolute;opacity:0;font-size:1px;pointer-events:none';
    img.after(s);
  });
  // 女神の案内（光る輪と吹き出し）が出ているあいだは、人の指は暗い板に当たって後ろのボタンを押せない。
  // だから押せるのは案内（押すと次へ）と「とばす」だけにする（後ろの答えまで押せてしまい、案内が重なって見えた。28回目のプレイテスト）
  const coach = document.querySelector('.coach');
  const btns = coach
    ? [coach, ...coach.querySelectorAll('button')].filter(vis)
    : [...document.querySelectorAll('button, [data-act]')].filter(b => vis(b) && !b.disabled && !b.closest('[inert]'));
  // 「2つ選べ」で選んでいる選択肢は光って見えるので、文字でも分かるようにする
  const list = btns.map((b, i) => { b.dataset.pt = i + 1; return '[' + (i + 1) + '] ' + (b === coach ? '（女神の案内。押すと次へ）' + (coach.querySelector('.coach-body p')?.innerText || '').replace(/\\s+/g, ' ').trim() : '') + (b.getAttribute('aria-pressed') === 'true' ? '（選んでいる）' : '') + (b === coach ? '' : (b.innerText.replace(/\\s+/g, ' ').trim() || b.getAttribute('aria-label') || '')); });
  const dis = [...document.querySelectorAll('button:disabled')].filter(vis).map(b => '(押せない) ' + b.innerText.replace(/\\s+/g, ' ').trim());
  const inputs = [...document.querySelectorAll('input')].filter(vis).map(i => '(入力欄) ' + (i.placeholder || i.name) + ' = ' + i.value);
  // ドラッグで動かすカード（d番号）と、置ける場所（t番号）
  const ZONE = { tray: '新しいカード', slot: '持ち枠', trash: '捨てる枠' };
  const drags = [...document.querySelectorAll('[data-drag]')].filter(vis).map((e, i) => { e.dataset.ptd = i + 1; return '(つかめる d' + (i + 1) + ') ' + e.innerText.replace(/\s+/g, ' ').trim() + ' ＠' + ZONE[e.dataset.drag] + (+e.dataset.index + 1); });
  const drops = [...document.querySelectorAll('[data-drop]')].filter(vis).map((e, i) => { e.dataset.ptt = i + 1; const c = e.querySelector('[data-drag]'); return '(置ける t' + (i + 1) + ') ' + ZONE[e.dataset.drop] + (e.dataset.drop === 'trash' ? '' : +e.dataset.index + 1) + '：' + (c ? c.innerText.replace(/\s+/g, ' ').trim() : e.dataset.drop === 'trash' ? '' : '空き'); });
  const toast = [...document.querySelectorAll('.m-toast')].map(t => '（お知らせ）' + t.innerText.replace(/\s+/g, ' ').trim());
  const scr = document.getElementById('screen');
  const text = (document.querySelector('.in-battle') || !scr || !vis(scr) ? document.body : scr).innerText.replace(/\\n{2,}/g, '\\n').trim();
  const pop = document.querySelector('.m-gotpop');
  const popText = pop ? '=== 画面の上のポップアップ（これを閉じるまで後ろの画面はさわれない）===\\n' + pop.innerText.replace(/\\n{2,}/g, '\\n').trim() + '\\n' : '';
  return popText + (toast.length ? '=== 画面の上のお知らせ ===\\n' + toast.join('\\n') + '\\n' : '') +'=== 画面の文字 ===\\n' + text + '\\n=== 押せるもの ===\\n' + [...list, ...dis, ...inputs, ...drags, ...drops].join('\\n');
})()`;
/** 画面の文字と押せるもの。skill を決めていて選択肢が出ていれば、頭にペルソナの知識の目を付ける */
const SEE = `${FATE} + ${SEE_SCREEN}`;

async function press(key) {
  const code = key.length === 1 ? (/\d/.test(key) ? 'Digit' + key : 'Key' + key.toUpperCase()) : key;
  const text = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined;
  const vk = key === 'Enter' ? 13 : key === 'Backspace' ? 8 : key.toUpperCase().charCodeAt(0);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text, windowsVirtualKeyCode: vk });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
}

try {
  // viewport で決めた大きさ（スマホの縦持ちなど）は、つなぐたびにかけ直す（つなぎを切ると戻るため）
  const vp = await evaluate(`(() => { try { return localStorage.getItem('${VIEWPORT_KEY}'); } catch { return null; } })()`); // about:blank では読めない
  if (vp && cmd !== 'viewport') {
    const [w, h] = JSON.parse(vp);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    await sleep(300);
  }
  await evaluate(CLOCK);
  await evaluate('window.__ptc.thaw()');
  if (cmd === 'viewport') {
    // viewport W H：画面の大きさを決める（headless のウィンドウは幅500px より狭くできないため）。viewport off で戻す
    if (args[0] === 'off') await evaluate(`localStorage.removeItem('${VIEWPORT_KEY}')`);
    else if (args.length) await evaluate(`localStorage.setItem('${VIEWPORT_KEY}', '[${+args[0]},${+args[1]}]')`);
    console.log('画面の大きさ：', await evaluate(`localStorage.getItem('${VIEWPORT_KEY}') || '（決めていない）'`));
  } else if (cmd === 'see') console.log(await evaluate(SEE));
  else if (cmd === 'click') {
    const { think, rest } = splitThink(args);
    const log = [];
    const exists = await evaluate(`!!document.querySelector('[data-pt="${Number(rest[0])}"]')`);
    const item = await evaluate(`!!document.querySelector('[data-pt="${Number(rest[0])}"]')?.closest('#hand')`);
    const answering = (await evaluate(ANSWERING)) || (await evaluate(CHOOSING_TACTIC));
    if (answering) await evaluate('window.__ptc.freeze()');
    if (!exists) console.log('その番号のボタンが無いよ。もう一度 see してね');
    else if (await spendTime(think, log, item)) await evaluate(`document.querySelector('[data-pt="${Number(rest[0])}"]')?.click()`);
    if (answering) await evaluate('window.__ptc.thaw()');
    await settle();
    console.log([...log, await evaluate(SEE)].join('\n'));
  } else if (cmd === 'keys' || cmd === 'key') {
    const { think, rest } = splitThink(args);
    const log = [];
    const answering = (await evaluate(ANSWERING)) || (await evaluate(CHOOSING_TACTIC));
    if (answering) await evaluate('window.__ptc.freeze()');
    for (const [i, k] of rest.entries()) {
      // 作戦を選ぶキーのあとは止める（選択肢を見てから答えを押す）
      const tactic = await evaluate(CHOOSING_TACTIC);
      if (!(await spendTime(i === 0 ? think : 0, log))) break;
      await press(k);
      await sleep(250);
      if (tactic && i < rest.length - 1) {
        log.push(`（作戦を選んだので、ここで止めた。残りのキー ${rest.slice(i + 1).join(' ')} は押していない。選択肢を見てから答えを押してね）`);
        break;
      }
    }
    if (answering) await evaluate('window.__ptc.thaw()');
    await settle();
    console.log([...log, await evaluate(SEE)].join('\n'));
  } else if (cmd === 'pace') {
    if (args.length) await evaluate(`localStorage.setItem('${PACE_KEY}', ${JSON.stringify(JSON.stringify({ cps: Number(args[0]), base: Number(args[1] ?? PACE_DEFAULT.base) }))})`);
    console.log('読む速さ：', await evaluate(`localStorage.getItem('${PACE_KEY}') || '（決めていない：${JSON.stringify(PACE_DEFAULT)}）'`));
  } else if (cmd === 'skill') {
    if (args[0] === 'off') await evaluate(`localStorage.removeItem('${SKILL_KEY}')`);
    else if (args[0] && !SKILLS[args[0]]) console.log(`知らない名前だよ：${args[0]}（${Object.keys(SKILLS).join('・')}）`);
    else if (args[0]) await evaluate(`localStorage.setItem('${SKILL_KEY}', ${JSON.stringify(JSON.stringify({ name: args[0], model: SKILLS[args[0]] }))})`);
    const st = JSON.parse((await evaluate(`localStorage.getItem('${FATE_KEY}')`)) || '{"know":0,"miss":0}');
    console.log('ペルソナの知識：', await evaluate(`localStorage.getItem('${SKILL_KEY}') || '（決めていない：自分の知識だけで答える）'`));
    console.log(`これまでの目：知っている ${st.know}・知らない ${st.miss}`);
  } else if (cmd === 'drag') {
    // drag d1 t3：つかめるカード d1 を、置ける場所 t3 へマウスでドラッグする
    const center = sel => evaluate(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const from = await center(`[data-ptd="${String(args[0]).replace(/\D/g, '')}"]`);
    const to = await center(`[data-ptt="${String(args[1]).replace(/\D/g, '')}"]`);
    if (!from || !to) console.log('その番号が無いよ。もう一度 see してね');
    else {
      const mouse = (type, [x, y], buttons) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
      await mouse('mousePressed', from, 1);
      for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', [from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8], 1); await sleep(30); }
      await mouse('mouseReleased', to, 0);
    }
    await sleep(1200);
    console.log(await evaluate(SEE));
  } else if (cmd === 'type') {
    await evaluate(`(() => { const i = document.querySelector('input'); i.focus(); i.value = ${JSON.stringify(args.join(' '))}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    console.log(await evaluate(SEE));
  } else if (cmd === 'wait') {
    await sleep(Number(args[0] ?? 1000));
    console.log(await evaluate(SEE));
  } else if (cmd === 'film') {
    // film PREFIX N GAP_MS JS：JS を実行したあと、GAP_MS ごとに N 枚撮る（演出のコマ送りを見る）
    const [prefix, n, gap, ...js] = args;
    await evaluate(CLOCK); await evaluate('window.__ptc.thaw()');
    console.log(JSON.stringify(await evaluate(js.join(' '))));
    const t0 = Date.now();
    const fs = await import('node:fs');
    for (let i = 0; i < +n; i++) {
      const m = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
      fs.writeFileSync(`${prefix}${i}.jpg`, Buffer.from(m.result.data, 'base64'));
      console.log(i, Date.now() - t0);
      await sleep(+gap);
    }
  } else if (cmd === 'shot') {
    // shot PATH [W H]：W H を付けるとその大きさで撮る
    if (args[1]) {
      await send('Emulation.setDeviceMetricsOverride', { width: +args[1], height: +args[2], deviceScaleFactor: 1, mobile: false });
      await sleep(800);
    }
    const m = await send('Page.captureScreenshot', { format: 'png' });
    (await import('node:fs')).writeFileSync(args[0], Buffer.from(m.result.data, 'base64'));
    console.log('saved ' + args[0]);
  } else if (cmd === 'eval') console.log(JSON.stringify(await evaluate(args.join(' ')), null, 1));
  else console.log('commands: see | click N [+S] | keys [+S] K1 K2 .. | drag dN tM | pace CPS BASE | skill NAME | type TEXT | wait MS | shot PATH | eval JS');
} finally {
  try { await evaluate(CLOCK); await evaluate('window.__ptc.freeze()'); } catch {}
  ws.close();
}
