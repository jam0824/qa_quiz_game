// 遊び方の本の絵を撮る：ゲームを開き、その場の案内が出ている画面をそのまま撮って public/assets/howto/ に保存する。
// 画面（戦闘の並び・案内の文）を直したら、撮り直す（本の絵と実際の画面が食い違わないように。docs/teach_in_place.md）
// 使い方:
//   1. 開発用のサーバーを起動しておく（npm run dev。正解の番号を見る __battle() は開発用の画面にだけある）
//   2. ヘッドレスの Chrome を --remote-debugging-port=<port> で起動しておく
//   3. node scripts/capture-howto.mjs <port> [ゲームのURL（既定 http://localhost:5181）] [撮るページ（既定 全部）]
import { writeFileSync, mkdirSync } from 'node:fs';

const [port, base = 'http://localhost:5181', only] = process.argv.slice(2);
if (!port) {
  console.error('使い方: node scripts/capture-howto.mjs <port> [url] [page]');
  process.exit(1);
}
const OUT = new URL('../public/assets/howto/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async expr => {
  const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description ?? expr);
  return m.result?.result?.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** 条件が真になるまで待つ（見つからなければ止める） */
async function until(expr, what, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await run(`!!(${expr})`)) return;
    await sleep(150);
  }
  throw new Error(`待っても出なかった：${what}`);
}

// スマホの縦持ちで撮る（本の絵は縦長で並べる）
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });

const KEY = 'qa-isekai-quest/save';
const ALL = ['timer', 'choices', 'attack', 'critical', 'damage', 'explain', 'tacticsIntro', 'intent', 'preview', 'tactics', 'counter', 'exhaust', 'ramp', 'rampReset'];

/** 最後のルートコーズを倒した記録を入れ、教えたいもの（keep）以外の案内を済ませた記録にして、確認用の入口を開く */
async function open(hash, keep) {
  await send('Page.navigate', { url: `${base}/?seed=clear&fx=off#guild` });
  await until(`localStorage.getItem('${KEY}')`, '記録');
  await sleep(800);
  await run(`(() => {
    const s = JSON.parse(localStorage.getItem('${KEY}'));
    s.notified = s.notified.filter(k => !/^(coach|lesson):/.test(k)).concat(${JSON.stringify(ALL)}.filter(id => !${JSON.stringify(keep)}.includes(id)).map(id => 'coach:' + id));
    localStorage.setItem('${KEY}', JSON.stringify(s));
    localStorage.removeItem('qa-isekai-quest/journey');
  })()`);
  await send('Page.navigate', { url: `${base}/?fx=off#${hash}` });
}
const coachSays = text => `document.querySelector('.coach')?.innerText.includes(${JSON.stringify(text)})`;
const clickCoach = () => run(`document.querySelector('.coach')?.click()`);
const pickTactic = async () => {
  await until(`document.querySelector('[data-tactic="normal"]')`, '作戦のボタン');
  await run(`document.querySelector('[data-tactic="normal"]').click()`);
};
/** 4択・○×の問題が出るまで待ち、正解（right）かまちがい（!right）を押す。4択でなければ false */
async function answer(right) {
  // 予告してくる敵との戦いでは、先に作戦を選ぶ（作戦のボタンが出るまで、戦闘の始まりの演出を待つ）
  await until(`document.querySelector('[data-tactic], #answers [data-index]')`, '作戦か問題');
  if (await run(`!!document.querySelector('[data-tactic]')`)) await pickTactic();
  // 並べ替え・組み合わせは data-index の無いボタンなので、答えの欄のボタンが出たことで待つ
  await until(`document.querySelector('#answers button:not([data-tactic])') && window.__battle()?.phase === 'question'`, '問題', 30000);
  return run(`(() => {
    const q = window.__battle().current.question;
    const press = i => document.querySelector('#answers [data-index="' + i + '"]').click();
    if (q.type === 'choice') {
      press(${right} ? q.answer : (q.answer + 1) % q.choices.length);
      return true;
    }
    if (q.type === 'multi') {
      (${right} ? q.answers : q.choices.map((_, i) => i).filter(i => !q.answers.includes(i)).slice(0, 2)).forEach(press);
      [...document.querySelectorAll('#answers button')].find(b => /決める/.test(b.textContent))?.click();
      return true;
    }
    return false;
  })()`);
}
async function shot(name) {
  await sleep(500);
  const m = await send('Page.captureScreenshot', { format: 'webp', quality: 85 });
  writeFileSync(new URL(`${name}.webp`, OUT), Buffer.from(m.result.data, 'base64'));
  console.log(`撮った: public/assets/howto/${name}.webp`);
}
/** 答えて次へを、案内（text）が出るまでくり返す */
async function answerUntil(right, text, tries = 8) {
  for (let i = 0; i < tries; i++) {
    if (!(await answer(right))) {
      // 並べ替え・組み合わせは押し方が長いので、時間切れ（まちがい）を待って次へ
      await until(`document.getElementById('nextBtn')`, '時間切れ', 120000);
      if (!right && (await run(coachSays(text)))) return;
    } else {
      await sleep(2500);
      if (await run(coachSays(text))) return;
    }
    await run(`document.querySelector('.coach')?.click()`);
    await until(`document.getElementById('nextBtn')`, '次へのボタン');
    await run(`document.getElementById('nextBtn').click()`);
    await sleep(1500);
  }
  throw new Error(`案内が出なかった：${text}`);
}

const PAGES = {
  async time() {
    await open('quest', ['timer', 'choices']);
    await pickTactic();
    await until(coachSays('残り時間'), '残り時間の案内');
    await shot('time');
  },
  async attack() {
    await open('quest', ['attack', 'critical']);
    await answerUntil(true, '攻撃');
    await shot('attack');
  },
  async damage() {
    await open('quest', ['damage']);
    await answerUntil(false, '攻撃を食らう');
    await shot('damage');
  },
  async explain() {
    await open('quest', ['explain']);
    await answerUntil(false, '解説と出典');
    await shot('explain');
  },
  async tactics() {
    await open('quest', ['intent', 'preview', 'tactics']);
    await until(coachSays('予告'), '予告の案内');
    while (!(await run(coachSays('攻める')))) {
      await clickCoach();
      await sleep(300);
    }
    await shot('tactics');
  },
  async counter() {
    await open('quest', ['counter', 'exhaust']);
    await answerUntil(true, '反撃が来る');
    await shot('counter');
  },
  async ramp() {
    await open('quest-ramp', ['ramp', 'rampReset']);
    await until(coachSays('難問'), '難問の案内');
    await shot('ramp');
  },
};

for (const [name, take] of Object.entries(PAGES)) {
  if (only && only !== name) continue;
  await take();
}
ws.close();
