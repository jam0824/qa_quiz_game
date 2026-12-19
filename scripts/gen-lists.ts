// お宝一覧（コレクション119枚）・アイテム一覧（道具のカードと地下迷宮の遺物）・敵一覧・音の一覧を docs に HTML で書き出す
// 作り直すとき: npm run docs:lists（カードや道具や音のデータを変えたら流す）
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARDS } from '../src/cards';
import { REGIONS, FINAL_BOSS, FINAL_PHASE2, battleConfigFor } from '../src/content';
import { defeatBounty } from '../src/wanted';
import { SPECIALS, regionHint } from '../src/unlock';
import { DUNGEON_FLOORS, DUNGEON_LORD, floorConfig, RELICS, RELIC_IDS, ELITE_RELICS, ELITE_SPARE_HP, SHOP_RELIC_PRICES, PREPS, RELIC_SLOTS, DELVE_TOOLS, TOOL_IDS, TOOL_PRICE, TOOL_SLOTS } from '../src/dungeon';
import { RELIC_SETS, SET_IDS, RARITY_NAMES } from '../src/relicSets';
import { ALL_QUESTIONS } from '../src/pool';
import { ITEMS, ITEM_IDS, PACK, FIRST_AID_HP, slotPrice, SLOTS, SELL_PRICE } from '../src/items';
import { BOSS_RULES, INTENTS, TACTICS, TACTIC_IDS, type BossRule, type IntentId } from '../src/battle';
import { MAP_PRICE } from '../src/unlock';
import { gold } from '../src/gold';
import { MUSIC, SOUNDS } from '../src/audio';

const OUT = fileURLToPath(new URL('../docs/', import.meta.url));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const img = (path: string, cls = '') => `<img class="${cls}" src="../public/assets/${path}" alt="" loading="lazy">`;
const NO = (n: number) => `No.${String(n).padStart(3, '0')}`;
const head = (t: string, n = 40) => (t.length > n ? t.slice(0, n) + '…' : t);
const label = Object.fromEntries(REGIONS.map(r => [r.genre, r.label]));
type C = (typeof CARDS)[number];

function how(c: C): string {
  if (c.kind === 'guild') return 'ギルドに登録すると、受付から必ずもらう';
  if (c.kind === 'hunt') {
    if (c.source === FINAL_BOSS.id) return `世界の中心で${esc(FINAL_BOSS.name)}を倒す<small>ランクで開く6地域のボスを倒すと挑める</small>`;
    const r = REGIONS.find(x => c.source!.startsWith(`${x.genre}-`))!;
    const q = [...r.quests, r.boss].find(x => x.id === c.source)!;
    const where = q === r.boss ? `${r.place}の連戦の5体目` : `${r.place}の連戦の${r.quests.indexOf(q) + 1}体目`;
    return `${where}、${esc(q.name)}を倒して持ち帰る<small>倒れると、拾ったカードはなくなる</small>`;
  }
  if (c.kind === 'answer') {
    const qs = c.questions!.map(id => `<li><code>${id}</code> ${esc(head(ALL_QUESTIONS.find(q => q.id === id)!.text))}</li>`).join('');
    return `「${label[c.genre!]}」の次の${c.questions!.length}問に、最後に答えたとき全部正解している<ul>${qs}</ul>`;
  }
  return esc(c.condition!);
}

const KIND: Record<C['kind'], string> = { guild: 'ギルドカード', hunt: '討伐', answer: '正解', cond: '条件つき' };
const NOTE: Record<C['kind'], string> = {
  guild: '中身が育つカード。開くと自分の記録が出る',
  hunt: '敵を倒して、ギルドへ持ち帰るともらえる。レア度はクエストの★、地域のボスは★4、最後のルートコーズは★5',
  answer: '結びついた問題の全部に「最後に答えたとき正解」がそろうともらえる。あとでまちがえても無くならない。レア度は学習目標のKレベル（K4以上は★4）',
  cond: '記録が条件に届くともらえる。レア度は達成の難しさ',
};

const STYLE = `
:root { --ink: #3a1c08; --sub: #6b5a44; --line: #c9a35a; --bg: #f3e6c4; --paper: #fffaf0; --teal: #1f5a4c; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "BIZ UDPGothic", "Yu Gothic UI", "Meiryo", sans-serif; color: var(--ink); background: var(--bg); line-height: 1.6; }
header { position: sticky; top: 0; z-index: 5; background: #2a2238; color: #fff3a8; padding: .7em 1.2em; display: flex; flex-wrap: wrap; align-items: center; gap: .6em 1.2em; box-shadow: 0 2px 8px rgba(0,0,0,.35); }
header h1 { margin: 0; font-size: 1.3em; }
header nav a { color: #cfe9ff; margin-right: 1em; font-weight: 700; }
header nav a.here { color: #fff3a8; text-decoration: none; }
.tools { display: flex; flex-wrap: wrap; gap: .4em; align-items: center; }
.tools button { font: inherit; font-weight: 700; padding: .25em .8em; border-radius: 999px; border: 2px solid #dcb04e; background: transparent; color: #fff3a8; cursor: pointer; }
.tools button.on { background: #dcb04e; color: #2a2238; }
.tools input { font: inherit; padding: .25em .6em; border-radius: 6px; border: 0; width: 14em; }
main { max-width: 1200px; margin: 0 auto; padding: 1em 1.2em 3em; }
.summary { display: flex; flex-wrap: wrap; gap: .5em 1.4em; margin: .4em 0 1em; color: var(--sub); font-weight: 700; }
h2 { margin: 1.6em 0 .2em; font-size: 1.25em; border-bottom: 3px solid var(--line); }
h2 + p { margin: .2em 0 .6em; color: var(--sub); }
table { width: 100%; border-collapse: collapse; background: var(--paper); border: 2px solid var(--line); }
th, td { padding: .5em .6em; border-bottom: 1px solid #e3cf9e; vertical-align: top; text-align: left; }
th { background: #ead7a6; font-size: .9em; position: sticky; top: var(--hh, 3.1em); z-index: 1; }
td.no { white-space: nowrap; font-family: Georgia, serif; color: var(--sub); }
td.pic img { width: 88px; height: 88px; border-radius: 8px; border: 3px solid var(--rare, #a7784a); display: block; }
.guild-pic { width: 88px; height: 88px; border-radius: 8px; display: grid; place-content: center; background: linear-gradient(#2f7f6c, #1f5a4c); color: #fff3a8; font-weight: 900; font-size: .8em; text-align: center; }
td.name b { font-size: 1.05em; }
td.name .kind { display: inline-block; margin-top: .2em; font-size: .75em; padding: 0 .5em; border-radius: 999px; background: #e9dcc0; color: var(--sub); font-weight: 700; }
.stars { color: #d39b17; white-space: nowrap; letter-spacing: .05em; }
td.how small { display: block; color: var(--sub); }
td.how ul { margin: .3em 0 0; padding-left: 1.2em; font-size: .9em; }
td.how code { font-size: .85em; background: #efe3c4; padding: 0 .3em; border-radius: 3px; }
td.lore { font-size: .9em; color: #4a3420; }
td.lesson { font-size: .92em; font-weight: 700; background: #e3f4ee; }
.r2 { --rare: #9aa6b4; } .r3 { --rare: #dcb04e; } .r4 { --rare: #b44bd1; } .r5 { --rare: #e04fd0; }
tr.hide, section.hide { display: none; }
ul.plain { padding-left: 1.2em; }
table.items td.name b { white-space: nowrap; }
.toc { display: flex; flex-wrap: wrap; gap: .3em 1em; margin: .4em 0 1em; font-weight: 700; }
.toc a { color: var(--teal); }
td.poses { white-space: nowrap; }
td.poses img { display: inline-block; vertical-align: bottom; background: radial-gradient(#fff 0, #efe0b8 75%); border-radius: 8px; border: 2px solid #d8c08a; }
td.poses img.main { width: 150px; height: 150px; }
td.poses img.sub { width: 74px; height: 74px; margin-left: 4px; }
tr.boss td.poses img { background: radial-gradient(#6b4a8a 0, #2a2238 80%); border-color: #8a5bb0; }
tr.boss td.name b { color: #6a2a8a; }
td.stat { white-space: nowrap; font-size: .9em; }
td.say ul { margin: 0; padding-left: 1.1em; }
td.say .line { margin-top: .4em; font-size: .9em; color: #6a2a8a; }
.cap { font-size: .75em; color: var(--sub); display: flex; gap: 4px; }
.cap span:first-child { width: 150px; } .cap span { width: 74px; text-align: center; }
`;

const page = (title: string, here: 'treasures' | 'items' | 'enemies' | 'audio', tools: string, body: string, script = '') => `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} - クイズ異世界テスト無双</title><style>${STYLE}</style></head>
<body><header><h1>${title}</h1><nav><a href="treasures.html" class="${here === 'treasures' ? 'here' : ''}">お宝一覧</a><a href="items.html" class="${here === 'items' ? 'here' : ''}">アイテム一覧</a><a href="enemies.html" class="${here === 'enemies' ? 'here' : ''}">敵一覧</a><a href="audio.html" class="${here === 'audio' ? 'here' : ''}">音の一覧</a></nav>${tools}</header>
<main>${body}</main><script>const hd = document.querySelector("header"); const fit = () => document.documentElement.style.setProperty("--hh", hd.offsetHeight + "px"); fit(); addEventListener("resize", fit);</script>${script}</body></html>
`;

// ===== お宝一覧 =====
const kinds: C['kind'][] = ['guild', 'hunt', 'answer', 'cond'];
const range = (k: C['kind']) => { const cs = CARDS.filter(c => c.kind === k); return `${NO(cs[0].no)}〜${NO(cs.at(-1)!.no)}`.replace(/〜(No\.\d+)$/, (m, b) => (cs.length === 1 ? '' : m)); };
const row = (c: C) => `<tr data-kind="${c.kind}" data-text="${esc(`${NO(c.no)} ${c.name} ${c.lore} ${c.lesson} ${c.condition ?? ''} ${(c.questions ?? []).join(' ')} ${c.genre ? label[c.genre] : ''}`)}" class="r${c.rarity}">
  <td class="no">${NO(c.no)}</td>
  <td class="pic">${c.image ? img(c.image) : '<div class="guild-pic">GUILD<br>LICENSE</div>'}</td>
  <td class="name"><b>${esc(c.name)}</b><br><span class="stars">${'★'.repeat(c.rarity)}</span><br><span class="kind">${KIND[c.kind]}${c.genre ? `・${label[c.genre]}` : ''}</span></td>
  <td class="how">${how(c)}</td>
  <td class="lore">${esc(c.lore)}</td>
  <td class="lesson">${esc(c.lesson || '（自分の記録）')}</td>
</tr>`;
const treasures = page('お宝一覧', 'treasures', `
  <div class="tools"><button class="on" data-k="all">全部</button>${kinds.map(k => `<button data-k="${k}">${KIND[k]}</button>`).join('')}<input id="q" type="search" placeholder="名前・教え・問題IDで探す"></div>`, `
  <p class="summary"><span>全 ${CARDS.length} 枚</span>${kinds.map(k => `<span>${KIND[k]} ${CARDS.filter(c => c.kind === k).length}</span>`).join('')}<span>｜</span>${[1, 2, 3, 4, 5].map(r => `<span>★${r} ${CARDS.filter(c => c.rarity === r).length}</span>`).join('')}</p>
  <p>コードのデータ（src/cards.ts・src/cards-answer.ts）から書き出した一覧。どのカードも、条件を満たせば必ずもらえる（運で落ちるものは無い）。同じカードを2枚もらうことはなく、一度もらえば無くならない。</p>
  ${kinds.map(k => `<section data-kind="${k}">
    <h2>${KIND[k] === 'ギルドカード' ? 'ギルドカード' : `${KIND[k]}のカード`}（${range(k)}）</h2><p>${NOTE[k]}</p>
    <table><thead><tr><th>No.</th><th>絵</th><th>名前・レア度</th><th>取得方法</th><th>言い伝え</th><th>教え</th></tr></thead>
    <tbody>${CARDS.filter(c => c.kind === k).map(row).join('')}</tbody></table></section>`).join('')}`, `
<script>
  let kind = 'all';
  const apply = () => {
    const q = document.getElementById('q').value.trim();
    document.querySelectorAll('tbody tr').forEach(tr => tr.classList.toggle('hide', (kind !== 'all' && tr.dataset.kind !== kind) || (q && !tr.dataset.text.includes(q))));
    document.querySelectorAll('section').forEach(s => s.classList.toggle('hide', !s.querySelector('tbody tr:not(.hide)')));
  };
  document.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => {
    kind = b.dataset.k;
    document.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b));
    apply();
  }));
  document.getElementById('q').addEventListener('input', apply);
</script>`);
writeFileSync(OUT + 'treasures.html', treasures);

// ===== アイテム一覧 =====
const total = ITEM_IDS.reduce((n, id) => n + ITEMS[id].weight, 0);
const TIMING: Record<string, string> = { battle: '戦闘中', between: '戦闘中と、連戦で敵を倒したあと', home: '連戦の途中で帰るとき', passive: '持っているだけ' };
const prices = Array.from({ length: SLOTS.max - SLOTS.start }, (_, i) => gold(slotPrice(SLOTS.start + i)!)).join(' → ');
const items = page('アイテム一覧', 'items', '', `
  <p>コードのデータ（src/items.ts・src/dungeon.ts）から書き出した一覧。数字はどれも仮。道具のカードは、コレクションのカード（お宝）とは別のもので、使うとなくなる。</p>
  <h2>道具のカード</h2><p>束1つから${PACK.size}枚出る。出やすさは下の割合</p>
  <table class="items"><thead><tr><th>絵</th><th>名前</th><th>使う場面</th><th>効き目</th><th>出やすさ</th></tr></thead><tbody>
  ${ITEM_IDS.map(id => `<tr><td class="pic">${img(ITEMS[id].image)}</td><td class="name"><b>${ITEMS[id].name}</b></td><td>${TIMING[ITEMS[id].timing]}</td><td>${esc(ITEMS[id].effect)}</td><td>${Math.round((ITEMS[id].weight / total) * 100)}%<br><small>重み ${ITEMS[id].weight}</small></td></tr>`).join('')}
  </tbody></table>
  <h2>手に入れ方と持ち方</h2>
  <ul class="plain">
    <li>ギルドの交換所で束を買う：1束 賞金${gold(PACK.price)}、${PACK.size}枚入り。何が出るかは開けるまでわからない</li>
    <li>地下迷宮で、階を倒したあとのごほうびに「道具のカードを1枚」を選ぶ（持ち枠が空いているときだけ）</li>
    <li>持ち枠ははじめ${SLOTS.start}枠。交換所で1枠ずつ広げられる（賞金 ${prices}）。最大${SLOTS.max}枠</li>
    <li>同じカードも重ねず、1枚で1枠使う。持ち枠のカードがそのまま連戦の手札になる</li>
    <li>束を開けたら、出たカードを持ち枠へドラッグして入れる。捨てる枠へ入れたカードと、入れずに残したカードは1枚 賞金${gold(SELL_PRICE)}で売る（持ち物の画面からも売れる）</li>
    <li>昇格試験と適性検査では使えない。使ったカードは、その戦いに負けても戻らない</li>
    <li>応急手当の回復量は ${FIRST_AID_HP}</li>
  </ul>
  <h2>地下迷宮の遺物（${RELIC_IDS.length}種類）</h2><p>忘れられた地下迷宮と奈落の大迷宮で手に入る。その潜りのあいだだけ効き、地上へは持ち帰れない。同じ遺物は2つ持てない。持てるのは${RELIC_SLOTS}つまでで、いっぱいなら1つ手放して取る（道具のカードの持ち枠とは別）</p>
  <table class="items"><thead><tr><th>絵</th><th>名前</th><th>レア度</th><th>効き目</th></tr></thead><tbody>
  ${RELIC_IDS.map(id => `<tr><td class="pic">${img(RELICS[id].image)}</td><td class="name"><b>${RELICS[id].name}</b></td><td>${RARITY_NAMES[RELICS[id].rarity]}</td><td>${esc(RELICS[id].effect)}${RELICS[id].curse ? `<br><b style="color:#b3261e">呪い：${esc(RELICS[id].curse!)}</b>` : ''}</td></tr>`).join('')}
  </tbody></table>
  <ul class="plain">
    <li>強敵を倒すと、まだ持っていない遺物から${ELITE_RELICS}つ並び、1つ選ぶ。全部持っていたら、かわりに HP +${ELITE_SPARE_HP}（最大HPまで）</li>
    <li>宝箱：鍵の問題に正解すると、まだ持っていない遺物が1つ入っている（選べない）</li>
    <li>行商人：遺物が1つ並ぶことがある（預かりの賞金で、ふつう${gold(SHOP_RELIC_PRICES.common)}・珍しい${gold(SHOP_RELIC_PRICES.rare)}・伝説${gold(SHOP_RELIC_PRICES.legend)}）</li>
    <li>入口の準備「${PREPS.relic.name}」（ギルドの所持金${gold(PREPS.relic.price)}）：出発のときに3つから1つ選ぶ（伝説は並ばない）</li>
    <li>レア度：強敵の3択がいちばん伝説が出やすく、宝箱は出にくい。伝説は深い階ほど出やすい。組の片方を持っていると、もう片方が並びやすい</li>
  </ul>
  <h2>遺物の組（${SET_IDS.length}組）</h2><p>2つそろうと、片方の効き目が強くなる</p>
  <table><thead><tr><th>組</th><th>遺物</th><th>効き目</th></tr></thead><tbody>
  ${SET_IDS.map(id => `<tr><td class="name"><b>${RELIC_SETS[id].name}</b></td><td>${RELIC_SETS[id].pair.map(r => RELICS[r].name).join(' ＋ ')}</td><td>${esc(RELIC_SETS[id].effect)}</td></tr>`).join('')}
  </tbody></table>
  <h2>迷宮だけの道具（${TOOL_IDS.length}種類）</h2><p>行商人が1つ並べる（預かりの賞金${gold(TOOL_PRICE)}）。その潜りのあいだだけ持ち、${TOOL_SLOTS}つまで。地上へは持ち帰れない</p>
  <table class="items"><thead><tr><th>絵</th><th>名前</th><th>効き目</th></tr></thead><tbody>
  ${TOOL_IDS.map(id => `<tr><td class="pic">${img(DELVE_TOOLS[id].image)}</td><td class="name"><b>${DELVE_TOOLS[id].name}</b></td><td>${esc(DELVE_TOOLS[id].effect)}</td></tr>`).join('')}
  </tbody></table>
  <h2>道具のカードではない買い物</h2>
  <table><thead><tr><th>名前</th><th>値段</th><th>効き目</th></tr></thead><tbody>
  <tr><td class="name"><b>古い地図</b></td><td>賞金${gold(MAP_PRICE)}（一度きり）</td><td>世界地図に地下迷宮が出る。コレクションの No.084「古い地図」ももらえる</td></tr>
  <tr><td class="name"><b>持ち枠を広げる</b></td><td>賞金 ${prices}</td><td>道具のカードの持ち枠が1つ増える（最大${SLOTS.max}枠）。${SLOTS.max}枠にすると No.092「八つ穴の鞄」がもらえる</td></tr>
  </tbody></table>`);
writeFileSync(OUT + 'items.html', items);

// ===== 敵一覧 =====
// 絵は public/assets/enemies/<id>.webp（ふだん）・<id>_attack.webp・<id>_hurt.webp
type Foe = { id: string; name: string; stars?: number; kind: 'quest' | 'boss' | 'final' | 'special' | 'lord'; note: string; taunts: string[]; line?: string; rule?: BossRule; extra?: string; hp: number; atk: number; bounty?: number; bonus: number };
const pose = (id: string) => `<div class="cap"><span>ふだん</span><span>攻撃</span><span>やられ</span></div>${img(`enemies/${id}.webp`, 'main')}${img(`enemies/${id}_attack.webp`, 'sub')}${img(`enemies/${id}_hurt.webp`, 'sub')}`;
const drop = (id: string) => { const c = CARDS.find(x => x.kind === 'hunt' && x.source === id); return c ? `<br><small>落とすお宝：${NO(c.no)}「${esc(c.name)}」</small>` : ''; };
const foeRow = (f: Foe) => `<tr class="${f.kind === 'quest' || f.kind === 'special' ? '' : 'boss'}">
  <td class="poses">${pose(f.id)}</td>
  <td class="name"><b>${esc(f.name)}</b>${f.stars ? `<br><span class="stars">${'★'.repeat(f.stars)}</span>` : ''}<br><span class="kind">${{ quest: 'クエストの敵', boss: '地域のボス', final: '最後のボス', special: '特別依頼', lord: '迷宮の主' }[f.kind]}</span>${drop(f.id)}${f.extra ? `<br><small>${f.extra}</small>` : ''}</td>
  <td class="stat">HP ${f.hp}<br>攻撃 ${f.atk}<br>${f.bounty !== undefined ? `賞金 ${gold(f.bounty)}<br>` : ''}ボーナス ${f.bonus}</td>
  <td>${esc(f.note)}${f.rule ? `<div class="line">ルール：<b>${esc(BOSS_RULES[f.rule].tag)}</b><br>女神：${esc(BOSS_RULES[f.rule].line)}</div>` : ''}</td>
  <td class="say"><ul>${f.taunts.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${f.line ? `<div class="line">女神：${esc(f.line)}</div>` : ''}</td>
</tr>`;
const foeTable = (fs: Foe[]) => `<table><thead><tr><th>絵</th><th>名前</th><th>強さ</th><th>どんな敵</th><th>セリフ</th></tr></thead><tbody>${fs.map(foeRow).join('')}</tbody></table>`;
const cfg = (k: 'quest' | 'boss' | 'final', st = 1, level: (typeof REGIONS)[number]['level'] = '入門') => { const c = battleConfigFor(k, st, level); return { hp: c.enemyMaxHp, atk: c.enemyAttack, bonus: c.clearBonus, bounty: defeatBounty(k, st) }; };
const regionFoes = (r: (typeof REGIONS)[number]): Foe[] => [
  ...r.quests.map((q, i) => ({ id: q.id, name: q.name, stars: q.stars, kind: 'quest' as const, note: q.note, taunts: q.taunts, extra: `連戦の${i + 1}体目`, ...cfg('quest', q.stars, r.level) })),
  { id: r.boss.id, name: r.boss.name, stars: 4, kind: 'boss', note: r.boss.note, taunts: r.boss.taunts, line: r.boss.line, rule: r.boss.rule, extra: '連戦の5体目', ...cfg('boss', 4, r.level) },
];
const lordCfg = floorConfig(DUNGEON_FLOORS);
const sections: [string, string, string][] = [
  ...REGIONS.map(r => [r.genre, r.genre === 'terms' ? `${r.place}（${r.level}）` : `${r.place}（${r.label}・${r.level}）`, `${foeTable(regionFoes(r))}`.replace(/^/, `<p>${regionHint(r.genre)}。出題のもと：${esc(r.src)}</p>`)] as [string, string, string]),
  ['special', '特別依頼', `<p>掲示板に貼られる1戦だけの依頼。勝つと、行き先の地域を開くアイテムがもらえる</p>${foeTable(SPECIALS.map(x => ({ id: `special-${x.key}`, name: x.enemy, kind: 'special' as const, note: x.note, taunts: x.taunts, extra: `${esc(x.giver)}の依頼／${esc(x.trigger)}と貼られる`, ...cfg('quest', 1), bounty: undefined })))}`],
  ['final', '世界の中心', `<p>ランクで開く6地域のボスを全部倒すと挑める。8つの分野の全部から出題（書庫の用語は出ない）。倒すと第2形態（HP${FINAL_PHASE2.hp}・攻撃${FINAL_PHASE2.attack}）で一度だけ起き上がり、プレイヤーはHPが${FINAL_PHASE2.heal}回復する。第2形態は、地域のルートコーズの技を1問ごとに順に使う（${FINAL_PHASE2.rules.map(r => `${esc(FINAL_PHASE2.from[r]!)}の「${BOSS_RULES[r].tag}」`).join('→')}）</p>${foeTable([{ id: FINAL_BOSS.id, name: FINAL_BOSS.name, kind: 'final', note: FINAL_BOSS.note, taunts: FINAL_BOSS.taunts, line: FINAL_BOSS.line, rule: FINAL_BOSS.rule, ...cfg('final') }, { id: FINAL_PHASE2.art, name: `${FINAL_BOSS.name}（第2形態）`, kind: 'final', note: '本当の姿。割れた王冠と、8つの地域のバグの結晶を持つ', taunts: ['あとで、あとで、ずーっとあとで！'], extra: '第1形態を倒すと起き上がる', hp: FINAL_PHASE2.hp, atk: FINAL_PHASE2.attack, bonus: 0, bounty: undefined }])}`],
  ['dungeon', '忘れられた地下迷宮', `<p>${DUNGEON_FLOORS}階の連戦。1〜${DUNGEON_FLOORS - 1}階は、どこかの地域のクエストの敵がランダムに出る（下の表は階ごとの強さ）。${DUNGEON_FLOORS}階は迷宮の主</p>
    <table><thead><tr><th>階</th>${Array.from({ length: DUNGEON_FLOORS }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr></thead><tbody>
    <tr><td>HP</td>${Array.from({ length: DUNGEON_FLOORS }, (_, i) => `<td>${floorConfig(i + 1).enemyMaxHp}</td>`).join('')}</tr>
    <tr><td>攻撃</td>${Array.from({ length: DUNGEON_FLOORS }, (_, i) => `<td>${floorConfig(i + 1).enemyAttack}</td>`).join('')}</tr></tbody></table><br>
    ${foeTable([{ id: 'dungeon-lord', name: DUNGEON_LORD.name, kind: 'lord', note: '消し忘れた試作品の山から生まれた、地下迷宮の主。', taunts: DUNGEON_LORD.taunts, hp: lordCfg.enemyMaxHp, atk: lordCfg.enemyAttack, bonus: lordCfg.clearBonus }])}`],
];
const foeCount = REGIONS.length * 5 + SPECIALS.length + 2;
const enemies = page('敵一覧', 'enemies', '', `
  <p>コードのデータ（src/content.ts・src/unlock.ts・src/dungeon.ts）から書き出した一覧。全 ${foeCount} 種類で、それぞれ「ふだん・攻撃・やられ」の3枚の絵がある。強さの数字はどれも仮。賞金は倒したときに入る額、ボーナスは勝ったときの貢献度のボーナス</p>
  <nav class="toc">${sections.map(([id, title]) => `<a href="#${id}">${title.replace(/（.*/, '')}</a>`).join('')}</nav>
  <h2>戦闘の駆け引き</h2>
  <p>試験・適性検査・手配書の1問勝負のほかは、問題文を読んでから作戦を選び、そのあとで選択肢が出る。敵は問題ごとに次の行動を予告する</p>
  <table><thead><tr><th>作戦</th><th>効き目</th></tr></thead><tbody>${TACTIC_IDS.map(id => `<tr><td class="name"><b>${TACTICS[id].name}</b></td><td>与えるダメージ ×${TACTICS[id].deal}・受けるダメージ ×${TACTICS[id].take}</td></tr>`).join('')}</tbody></table><br>
  <table><thead><tr><th>予告</th><th>効き目</th><th>出やすさ</th></tr></thead><tbody>${(Object.keys(INTENTS) as IntentId[]).map(id => `<tr><td class="name"><b>${INTENTS[id].name}</b></td><td>${INTENTS[id].note}</td><td>${INTENTS[id].weight}%</td></tr>`).join('')}</tbody></table>
  ${sections.map(([id, title, body]) => `<section id="${id}"><h2>${title}</h2>${body}</section>`).join('')}`);
writeFileSync(OUT + 'enemies.html', enemies);

// ===== 音の一覧（曲と効果音を、その場で聴ける） =====
type AudioRow = { file: string; use: string; name: string; author: string; license: string; page: string; volume: number; loop?: boolean };
const audioRows = (rows: [string, AudioRow][]) => rows.map(([id, a]) => `<tr>
  <td class="name"><b>${esc(a.use)}</b><small><code>${id}</code>${a.loop === false ? '・1回だけ流す' : a.loop ? '・くり返す' : ''}</small></td>
  <td class="play"><audio controls preload="none" src="../public/assets/${a.file}"></audio><small>ゲームの中の音量 ${Math.round(a.volume * 100)}%</small></td>
  <td class="src"><b>${esc(a.name)}</b><small>${esc(a.author)}・${a.license}</small><a href="${a.page}" target="_blank" rel="noopener">元のページ</a></td>
</tr>`).join('');
const AUDIO_STYLE = `<style>
td.name small, td.play small, td.src small { display: block; color: var(--sub); font-size: .85em; }
td.play audio { width: 100%; max-width: 320px; display: block; }
p.warn { background: #ffe4dc; border: 2px solid #d9653f; border-radius: 8px; padding: .6em 1em; font-weight: 700; }
td.src a { font-size: .85em; }
</style>`;
const audio = page('音の一覧', 'audio', '', `${AUDIO_STYLE}
  <p>ゲームで鳴らす曲と効果音（src/audio.ts から書き出した一覧）。▶ でその場で聴ける。素材は OpenGameArt の <b>CC0</b>（作者が権利を放棄していて、クレジット無しでも商用でも使える）。それでも作者と元のページはここに残しておく。ファイルは public/assets/audio に、音量をそろえて入れてある（曲は mp3、効果音は wav）</p>
  <p>正解の音だけは<b>効果音ラボ</b>の素材（<a href="https://soundeffect-lab.info/agreement/" target="_blank" rel="noopener">利用規約</a>：クレジットは任意、加工した音の配布と効果音集にすることは禁止）。なので加工せずダウンロードしたままの mp3 を入れている。このページは手元で聴き比べるためのもので、外には出さない</p>
  <p>ランクアップ・昇格試験を受けられる・ルートコーズ撃破・レアカードの音は、このゲームのために書いた曲。楽譜は scripts/jingles.py で、オーケストラの音色 <b>FluidR3_GM</b>（MIT）で鳴らして書き出した。ファンファーレのあいだは曲を小さくする</p>
  <p>ゲームでは、最初に画面を押したときから鳴り始める（ブラウザの決まりで、押す前は鳴らせない）。タイトルとギルドの名札の「🔊 音」で、まとめてオン・オフできる</p>
  <h2>曲（${Object.keys(MUSIC).length}曲）</h2>
  <p id="offline" class="warn" hidden>この開き方だと音のファイルを読めなくて、▶ が押せない。ゲームの開発サーバー（npm run dev）を動かして、<a href="http://localhost:5173/docs/audio.html">http://localhost:5173/docs/audio.html</a> で開いてね</p>
  <table><thead><tr><th>使う場面</th><th>試聴</th><th>元の素材</th></tr></thead><tbody>${audioRows(Object.entries(MUSIC))}</tbody></table>
  <h2>効果音（${Object.keys(SOUNDS).length}種類）</h2>
  <table><thead><tr><th>鳴る場面</th><th>試聴</th><th>元の素材</th></tr></thead><tbody>${audioRows(Object.entries(SOUNDS))}</tbody></table>`,
  // 1つ再生したら、ほかの再生は止める（重なって聴き比べにくいので）
  `<script>{ const probe = new Audio(); probe.preload = "metadata"; probe.onerror = () => { document.getElementById("offline").hidden = false; }; probe.src = document.querySelector("audio").getAttribute("src"); }
document.addEventListener("play", e => { for (const a of document.querySelectorAll("audio")) if (a !== e.target) a.pause(); }, true);</script>`);
writeFileSync(OUT + 'audio.html', audio);
console.log('ok');
