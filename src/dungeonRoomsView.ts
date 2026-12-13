// 地下迷宮の部屋：分野の扉・休憩所・宝箱・行商人・イベント と、部屋の1問勝負
import { asset } from './html';
import { wantedArtId } from './enemyArt';
import { playSe } from './audio';
import { REGIONS, delvePlace, regionOf } from './content';
import { ALL_QUESTIONS, questionOf } from './pool';
import type { QuizQuestion } from './questions';
import { countAnswers } from './progress';
import { regionOpen } from './unlock';
import { roomQuizConfig, floorMoney, winFloor, noteDepth, RELICS, DEBT_HP, REST_HEAL, RETRY_HEAL, REGRESSION_HEAL, REGRESSION_DAMAGE, SHOP_ITEM_PRICE, shopRelicPrice, relicsFull, DELVE_TOOLS, TOOL_PRICE, TOOL_SLOTS, buyShopTool, enterRoom, restBeforeLord, gainRelic, noteAnswers, delveMaxHp, restHeal, retryResult, borrowDebt, debtMoney, chestRelic, keyQuestion, retryQuestion, sellShopItem, SHOP_SELL_PRICE, RETRY_MISS_HEAL, enterTrap, hirePair, acceptReview, REVIEW_HP, outageResult, outageMoney, OUTAGE_HP, quarantine, FLAKY_SECONDS, chestTrap, regressionResult, buyShopItem, buyShopRelic, genreChoices, type Delve, type Room, type DungeonEvent, hasRelic } from './dungeon';
import { storeJourney, type BattleSave } from './journey';
import { ITEMS } from './items';
import type { GoddessLine, Mood } from './goddess';
import { dline, pick } from './lines';
import * as DL from './dungeonLines';
import { gold } from './gold';
import { save, persist, fresh, cardPops } from './app';
import { type Handlers, render, fight, holdClicks } from './screen';
import { dimBg, center, btn, talk, coin, merchant, goddessStand, curseNote, rarityTag, setNote } from './parts';
import { type Choice, actHandlers, choiceRow, statList } from './resultView';
import { floorBattle, delveBetween, relicPick, makeRoomFor } from './dungeonView';
import { delveFx } from './delveFx';

/** 扉を開けて部屋に入る。分野の扉なら、選べる分野をここで決めて残す（書庫の用語は除く） */
export function openRoom(d: Delve, room: Room): Delve {
  const e = enterRoom(d, room);
  if (room !== 'genre') return e;
  const open = REGIONS.filter(r => r.genre !== 'terms' && regionOpen(save, r.genre)).map(r => r.genre);
  return { ...e, genres: genreChoices(open) };
}

/** 部屋へ：戦う部屋はそのまま戦いへ、ほかは部屋の画面へ（読み込み直したら、この部屋から） */
export function goRoom(d: Delve) {
  if (d.room === 'enemy' || d.room === 'elite' || (d.room === 'genre' && d.genre)) return void floorBattle(d);
  storeJourney({ kind: 'dungeon', step: 'room', delve: d });
  if (d.room === 'genre') return genreRoom(d);
  if (d.room === 'rest') return restRoom(d);
  if (d.room === 'shop') return shopRoom(d);
  if (d.room === 'chest') return chestRoom(d);
  return eventRoom(d);
}

/**
 * 部屋を出て、次の階のあいだへ（戦わない部屋も1階に数える）。HPを言う台詞は、階を進めたあと（リファクタリングの槌でふえたあと）のHPで作る
 */
const leaveRoom = (d: Delve, line: GoddessLine | ((next: Delve) => GoddessLine), asked: string[] = []) => {
  // 9階の部屋を出たら、主の手前の休憩を先に済ませ、休んだあとのHPで部屋の結果を言う
  // （主の手前の台詞に差し替えていたころは、9階で確かめた結果が画面のどこにも出なかった。24回目のプレイテスト）
  const next = restBeforeLord(winFloor(d, d.hp, asked));
  persist(noteDepth(save, next));
  delveBetween(next, typeof line === 'function' ? line(next) : line);
};

/** いる部屋の背景（休憩所・行商人・宝箱・イベント・分野の扉）。ほかは迷宮の通路 */
const placeBg = (d: Delve): string => {
  const place = delvePlace(d);
  return d.room && d.room in place.at ? place.at[d.room as keyof typeof place.at] : place.bg;
};

/** 部屋の画面：迷宮の背景に窓を1つ。下に女神のひとこと */
function roomScreen(d: Delve, o: { head: string; body: string; line: GoddessLine; buttons: Choice[]; auto?: string }) {
  const handlers = actHandlers(o.buttons);
  render('room', `
    ${dimBg(placeBg(d))}
    ${center(`<div class="window m-card m-result-card m-room">
      <h2>${o.head}</h2>
      <div class="m-result">${statList([['HP', `${d.hp} / ${delveMaxHp(d)}`, 'heart'], ['預かりの賞金', gold(d.money), 'coin']])}</div>
      ${o.body}
      ${choiceRow(o.buttons, 'm-room-buttons')}
    </div>`, 'm-tall')}
    ${talk(...o.line)}`, handlers);
  delveFx(d);
  // 1問勝負の途中で読み込み直したなら、選ぶ画面で止めずに、その続きへ（auto はそのボタン）
  if (o.auto) void (handlers[o.auto] as () => unknown)();
}

/** 1問勝負の部屋（宝箱・回帰の部屋・休憩所の解き直し）：その問題に答え、記録と迷宮の状態（まちがえた問題・正解した数）に足す */
export async function roomQuiz(d: Delve, q: QuizQuestion, o: { enemy: string; art: string; found: string; won: string; miss: string }) {
  // 出した問題を残す。読み込み直したら、部屋の選ぶ画面ではなく、この問題の続きから戦う
  const { quiz, ...plain } = d;
  const resume = quiz?.id === q.id ? quiz.battle : undefined;
  const keep = (battle?: BattleSave) => storeJourney({ kind: 'dungeon', step: 'room', delve: { ...plain, quiz: { id: q.id, ...(battle ? { battle } : {}) } } });
  if (!resume) keep();
  const out = await fight({
    resume, onCheckpoint: keep,
    kind: 'wanted', questions: [q], inOrder: true,
    config: roomQuizConfig(d),
    enemy: o.enemy, art: o.art, taunts: [], bg: placeBg(d), bgFilter: `brightness(${(1 - d.floor * 0.04).toFixed(2)})`,
    roomQuiz: { found: o.found, won: o.won, miss: o.miss },
  });
  persist({ ...countAnswers(save, out.answers), points: save.points + out.points });
  return { won: out.won, delve: noteAnswers(plain, out.answers, out.points) };
}
/** 部屋の1問勝負の問題：途中で読み込み直したなら残した問題、そうでなければ pick で選ぶ */
const quizQuestion = (d: Delve, pick: () => QuizQuestion) => (d.quiz && questionOf(d.quiz.id)) || pick();

/** この潜りでまちがえた問題のうち、いちばん最近の1問 */
const lastMissed = (d: Delve) => {
  const id = d.missed?.[d.missed.length - 1];
  return id ? questionOf(id) : undefined;
};

/** 分野の扉：次の敵の問題の分野を選ぶ */
function genreRoom(d: Delve) {
  const genres = d.genres ?? [];
  roomScreen(d, {
    head: `地下${d.floor}階 分野の扉`,
    body: '<p class="m-note">選んだ分野の問題だけが出る</p>',
    line: dline('genre', DL.GENRE_INTRO),
    buttons: genres.map((g, i) => [`g${i}`, regionOf(g).label, i === genres.length - 1 ? '' : 'sub', () => void floorBattle({ ...d, genre: g })] as const),
  });
}

/** 休憩所：休んで回復するか、まちがえた問題を1問解き直すか */
function restRoom(d: Delve) {
  const q = lastMissed(d);
  roomScreen(d, {
    head: `地下${d.floor}階 休憩所`,
    body: `<p class="m-note">たき火のそばで、ひと休みできる。${q ? 'この潜りでまちがえた問題と同じところの問題を解いて、身についたか確かめることもできる。' : ''}</p>`,
    line: q ? dline('restRetry', DL.REST_INTRO_RETRY) : dline('rest', DL.REST_INTRO),
    ...(d.quiz && q ? { auto: 'retry' } : {}),
    buttons: [
      ...(q ? [['retry', `確かめる（正解で HP +${RETRY_HEAL}・まちがいでも +${RETRY_MISS_HEAL}）`, 'sub', async () => {
        // まちがえた問題そのものではなく、同じ節の別の問題を出す（さっき読んだ解説が身についたかを確かめる）
        const rq = quizQuestion(d, () => retryQuestion(q, fresh(ALL_QUESTIONS), d.asked ?? []));
        const got = await roomQuiz(d, rq, { enemy: 'まちがえたところのバグ', art: wantedArtId(rq.id, rq.genre), found: 'まちがえたところのバグが、たき火のそばに出てきた！', won: '正解！ ちゃんと身についてたね。', miss: 'まだ手強い……。解説を読んで、次に生かそう。' });
        const after = retryResult(got.delve, q.id, got.won);
        leaveRoom(after, n => (got.won ? dline('retryWon', DL.RETRY_WON)(n.hp) : dline('retryLost', DL.RETRY_LOST)(n.hp)), [rq.id]);
      }] as const] : []),
      ['rest', `休む（HP +${REST_HEAL}）`, '', () => {
        const after = restHeal(d);
        leaveRoom(after, n => dline('rested', DL.RESTED)(n.hp));
      }],
    ],
  });
}

/** 宝箱：鍵の問題に答える。正解で遺物（全部持っていれば賞金）、まちがえると罠 */
function chestRoom(d: Delve) {
  roomScreen(d, {
    head: `地下${d.floor}階 宝箱`,
    // 正解で遺物・まちがいで罠は、扉の説明で読んでいる（同じ文が2回出ていた。28回目）
    body: '',
    line: dline('chest', DL.CHEST_INTRO),
    ...(d.quiz ? { auto: 'open' } : {}),
    buttons: [
      ['skip', '開けずに先へ', 'sub', () => leaveRoom(d, dline('chestSkip', DL.CHEST_SKIP))],
      ['open', '鍵の問題に答える', '', async () => {
        const q = quizQuestion(d, () => keyQuestion(fresh(ALL_QUESTIONS), d.asked ?? [])!);
        const got = await roomQuiz(d, q, { enemy: '鍵のかかった宝箱', art: 'dungeon-chest', found: '鍵のかかった宝箱。鍵の問題に答えよう！', won: 'カチッ。宝箱が開いた！', miss: '罠だ！ 針が飛び出した……！' });
        if (!got.won) {
          const hurt = chestTrap(got.delve);
          leaveRoom(hurt, n => dline('chestTrap', DL.CHEST_TRAP)(n.hp), [q.id]);
          return;
        }
        // 9階の宝箱なら、主の手前の休憩を先に済ませる（主の手前の台詞に差し替えると、何を拾ったかの台詞が消えるため）
        const next = restBeforeLord(winFloor(got.delve, got.delve.hp, [q.id]));
        persist(noteDepth(save, next));
        // 宝箱の遺物は1つで、選べない（強敵は3つから選べる）
        const relic = chestRelic(next);
        // 遺物の持ち枠がいっぱいなら、取るか（1つ手放す）取らないかを選ぶ
        if (relic && relicsFull(next)) return relicPick(next, [relic], 'between');
        if (relic) {
          cardPops.push({ got: 'relic', id: relic, title: `「${RELICS[relic].name}」を手に入れた！` });
          return delveBetween(gainRelic(next, relic), dline('chestRelic', DL.CHEST_RELIC)(RELICS[relic].name));
        }
        const money = floorMoney(d.floor) * 2;
        delveBetween({ ...next, money: next.money + money }, [`遺物はもう全部持ってるね。かわりに ${gold(money)} 入ってたよ（預かり）。`, 'joy']);
      }],
    ],
  });
}

/**
 * 行商人ベンダ：預かりの賞金で、道具のカードと遺物を売る。
 * 話し方はドワーフらしく、一人称「わし」・語尾「〜じゃ」「〜のう」「〜わい」・二人称「おぬし」。頑固な職人気質で酒好き、少し欲張り
 */
const MERCHANT_HELLO = [
  'おう、よう来たのう！ わしはベンダじゃ。お代は、おぬしの預かりの賞金からもらうぞ。',
  'がっはっは、客とは珍しい！ 稼ぎは酒代じゃ、たんと買っていってくれい。',
];
/** selling：売ろうとして1回押したカード（もう一度押すと売る） */
function shopRoom(d: Delve, said = pick(MERCHANT_HELLO), selling?: number) {
  const shop = d.shop ?? { items: [], sold: [] };
  const full = save.items.length >= save.slots;
  const handlers: Handlers = {
    // 買うか売るかしたかで、店を出るときの台詞を分ける
    leave: () => leaveRoom(d, d.shop?.traded ? dline('shopLeaveT', [...DL.SHOP_LEAVE, ...DL.SHOP_LEAVE_TRADED]) : dline('shopLeaveB', [...DL.SHOP_LEAVE, ...DL.SHOP_LEAVE_BROWSED])),
  };
  const rows = shop.items.map((id, i) => {
    const sold = shop.sold.includes(i);
    const off = sold || full || d.money < SHOP_ITEM_PRICE;
    handlers[`item${i}`] = () => {
      const got = buyShopItem(save, d, i);
      if (!got) return;
      playSe('buy');
      persist(got.save);
      storeJourney({ kind: 'dungeon', step: 'room', delve: got.delve });
      shopRoom(got.delve, `${ITEMS[id].name}じゃな、毎度あり！ 大事に使うんじゃぞ。`);
    };
    return `<div class="m-dshop-row${sold ? ' sold' : ''}"><img src="${asset(ITEMS[id].image)}" alt=""><span><b>${ITEMS[id].name}</b><small>${ITEMS[id].effect}</small></span>${btn(`item${i}`, sold ? '売り切れ' : `${gold(SHOP_ITEM_PRICE)}`, 'm-tool-btn', off ? 'disabled' : '')}</div>`;
  });
  if (shop.relic) {
    const r = shop.relic;
    const sold = hasRelic(d, r);
    handlers.relic = () => {
      // 遺物の持ち枠がいっぱいなら、手放す遺物を選んでから買う（やめたら店に戻る。払うのは選んでから）
      if (relicsFull(d) && !sold) return makeRoomFor(d, r, dropped => {
        const got = buyShopRelic(dropped);
        if (!got) return shopRoom(d);
        playSe('buy');
        storeJourney({ kind: 'dungeon', step: 'room', delve: got });
        shopRoom(got, `${RELICS[r].name}に目をつけるとは、おぬし、なかなか分かっとるのう！ 毎度あり！`);
      }, () => shopRoom(d));
      const got = buyShopRelic(d);
      if (!got) return;
      playSe('buy');
      storeJourney({ kind: 'dungeon', step: 'room', delve: got });
      shopRoom(got, `${RELICS[r].name}に目をつけるとは、おぬし、なかなか分かっとるのう！ 毎度あり！`);
    };
    // 値段はレア度で変わる（ふつう50G・珍しい70G・伝説100G）。持っている遺物と組がそろうなら、そう出す
    const price = shopRelicPrice(r);
    rows.push(`<div class="m-dshop-row relic r-${RELICS[r].rarity}${sold ? ' sold' : ''}"><img src="${asset(RELICS[r].image)}" alt=""><span><b>遺物：${RELICS[r].name}${rarityTag(r)}</b><small>${RELICS[r].effect}</small>${curseNote(RELICS[r].curse)}${sold ? '' : setNote(d.relics ?? [], r)}</span>${btn('relic', sold ? '売り切れ' : `${gold(price)}`, 'm-tool-btn', sold || d.money < price ? 'disabled' : '')}</div>`);
  }
  // 迷宮だけの道具：潜りのあいだだけ持ち、階のあいだで使う（道具のカードの持ち枠とは別に、2つまで）
  if (shop.tool) {
    const t = shop.tool;
    const sold = !!shop.toolSold;
    const toolFull = (d.tools?.length ?? 0) >= TOOL_SLOTS;
    handlers.tool = () => {
      const got = buyShopTool(d);
      if (!got) return;
      playSe('buy');
      storeJourney({ kind: 'dungeon', step: 'room', delve: got });
      shopRoom(got, `${DELVE_TOOLS[t].name}か。迷宮の外じゃ役に立たんが、ここでは重宝するぞい。毎度あり！`);
    };
    rows.push(`<div class="m-dshop-row tool${sold ? ' sold' : ''}"><img src="${asset(DELVE_TOOLS[t].image)}" alt=""><span><b>迷宮の道具：${DELVE_TOOLS[t].name}</b><small>${DELVE_TOOLS[t].effect}</small>${!sold && toolFull ? `<small class="m-dshop-full">迷宮の道具は${TOOL_SLOTS}つまで</small>` : ''}</span>${btn('tool', sold ? '売り切れ' : `${gold(TOOL_PRICE)}`, 'm-tool-btn', sold || toolFull || d.money < TOOL_PRICE ? 'disabled' : '')}</div>`);
  }
  // 持っている道具のカードを売れる（預かりの賞金に入るので、倒れるとなくなる）。持ち枠が埋まって買えないときも、売れば空く。
  // 1回目の押しで「もう一度押すと売る」にし、2回目で売る（1回押すと確かめなしで売れ、元に戻せなかった。47・48回目のプレイテスト）
  save.items.forEach((id, i) => {
    handlers[`sell${i}`] = () => {
      if (selling !== i) {
        // 続けて押した2回目で、見ないまま売らないよう、少し押しを止める
        holdClicks(act => act.startsWith('sell'));
        shopRoom(d, `${ITEMS[id].name}を売るのか？ もう一度押せば ${gold(SHOP_SELL_PRICE)} で引き取ろう。`, i);
        return;
      }
      const got = sellShopItem(save, d, i);
      if (!got) return;
      persist(got.save);
      storeJourney({ kind: 'dungeon', step: 'room', delve: got.delve });
      holdClicks(act => act.startsWith('sell'));
      shopRoom(got.delve, `${ITEMS[id].name}か、${gold(SHOP_SELL_PRICE)}で引き取ろう。がっはっは、ええ品じゃわい！`);
    };
  });
  const sells = save.items.length
    ? `<div class="m-shop-sell"><div class="m-shop-sell-list"><span class="m-shop-sell-head">カードを売る<small>1枚 ${gold(SHOP_SELL_PRICE)}・預かりの賞金に入る${full ? '。カードの持ち枠が埋まっていて買えないので、売ると空く' : ''}</small></span>${save.items.map((id, i) => `<button class="m-sell-card${selling === i ? ' selling' : ''}" data-act="sell${i}" title="${ITEMS[id].effect}"><img src="${asset(ITEMS[id].image)}" alt=""><span>${ITEMS[id].name}</span><b>+${gold(SHOP_SELL_PRICE)}</b></button>`).join('')}</div>${
    // 確かめの一言は札の外に出す（札の文を長くすると札が次の行へ動き、2回目の押しが空振りした。49回目のプレイテスト）
    selling !== undefined && save.items[selling] ? `<p class="m-sell-confirm">${ITEMS[save.items[selling]].name}を売る？ もう一度押すと ${gold(SHOP_SELL_PRICE)} で売る</p>` : ''}</div>`
    : '';
  // 買う・売るで描き直しても、窓のスクロールはそのまま（売るを押すたびに一番上へ戻り、2回目の押しと確かめの文が窓の外になった。53回目）
  const scrolled = document.querySelector<HTMLElement>('.m-dshop')?.scrollTop ?? 0;
  render('shop-dungeon', `
    ${dimBg(placeBg(d))}
    <img class="m-clerk-stand m-merchant-stand" src="${asset('merchant_stand.webp')}" alt="">
    ${center(`<div class="window m-card m-result-card m-dshop">
      <h2>行商人の店</h2>
      <p class="m-dshop-purse">${coin()}預かりの賞金 <b>${gold(d.money)}</b><span>カードの持ち枠 <b>${save.items.length} / ${save.slots}</b></span></p>
      <div class="m-dshop-rows">${rows.join('')}</div>
      ${sells}
      <div class="m-accept-buttons">${btn('leave', '店を出る', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk m-tall')}
    ${merchant(said)}`, handlers);
  const win = document.querySelector<HTMLElement>('.m-dshop');
  if (win && scrolled) win.scrollTop = scrolled;
  delveFx(d);
}

/** イベント：女神の立ち絵で事情を話し、2つから選ぶ */
function eventRoom(d: Delve) {
  const e = d.event ?? 'debt';
  const q = e === 'regression' ? lastMissed(d) : undefined;
  const lamp = hasRelic(d, 'lamp');
  const ev: Record<DungeonEvent, { title: string; text: () => string; mood: Mood; yes: string; no: string; take: () => void | Promise<void> }> = {
    debt: {
      title: '技術的負債', mood: 'teehee',
      text: () => dline('debt', DL.EVENT_TEXT.debt)(gold(debtMoney(d.floor))),
      yes: `借りる（+${gold(debtMoney(d.floor))}・帰るときに返す・この先の敵のHP +${Math.round(DEBT_HP * 100)}%）`, no: '借りない',
      take: () => leaveRoom(borrowDebt(d), dline('debtTaken', DL.EVENT_TAKEN.debt)),
    },
    trap: {
      title: '本番環境の罠', mood: lamp ? 'sly' : 'panic',
      // モニタリングの灯を持っていれば予告は見える（「何をしてくるか分からない」と言うと、画面と食い違う。24回目のプレイテスト）
      text: () => (lamp ? dline('trapLamp', DL.TRAP_LAMP_TEXT)[0] : dline(d.abyss ? 'abyssTrap' : 'trap', DL.trapText(!!d.abyss))()),
      yes: lamp ? '入る（次に戦う階：灯で予告は見える・賞金2倍）' : '入る（次に戦う階：予告が見えない・賞金2倍）', no: '避ける',
      take: () => leaveRoom(enterTrap(d), lamp ? dline('trapLampTaken', DL.TRAP_LAMP_TAKEN) : dline(d.abyss ? 'abyssTrapTaken' : 'trapTaken', DL.trapTaken(!!d.abyss))),
    },
    pair: {
      title: 'ペアテストの仲間', mood: 'joy',
      text: () => dline('pair', DL.EVENT_TEXT.pair)(gold(d.money - Math.floor(d.money * 0.8))),
      yes: '一緒に行く', no: 'ひとりで行く',
      // 預かりが無く分け前が0Gなら、「分け前を払った」と言わない
      take: () => leaveRoom(hirePair(d), d.money - Math.floor(d.money * 0.8) ? dline('pairTaken', DL.EVENT_TAKEN.pair) : dline('pairTakenFree', DL.EVENT_TAKEN.pair.filter(l => !l[0].includes('分け前')))),
    },
    regression: {
      title: '回帰の部屋', mood: 'worry',
      text: () => dline('regression', DL.EVENT_TEXT.regression)(REGRESSION_HEAL, REGRESSION_DAMAGE),
      yes: '挑む', no: '通り過ぎる',
      take: async () => {
        if (!q) return leaveRoom(d, ['……あれ、もう何も出てこないみたい。先へ進もう。', 'smile']);
        const got = await roomQuiz(d, q, { enemy: 'ぶり返したバグ', art: wantedArtId(q.id, q.genre), found: '直したはずのバグが、ぶり返してきた！', won: '今度こそ直した！ もうぶり返さない。', miss: 'またぶり返した……！' });
        const after = regressionResult(got.delve, q.id, got.won);
        leaveRoom(after, n => (got.won ? dline('regressionWon', DL.REGRESSION_WON)(n.hp) : dline('regressionLost', DL.REGRESSION_LOST)), [q.id]);
      },
    },
    review: {
      title: 'レビューの誘い', mood: 'smile',
      text: () => dline('review', DL.EVENT_TEXT.review)(REVIEW_HP),
      yes: `付き合う（HP -${REVIEW_HP}・次に戦う階で、最初のまちがいを1回答え直せる）`, no: '断る',
      take: () => leaveRoom(acceptReview(d), dline('reviewTaken', DL.EVENT_TAKEN.review)),
    },
    outage: {
      title: 'テスト環境の故障', mood: 'panic',
      text: () => dline('outage', DL.EVENT_TEXT.outage)(gold(outageMoney(d.floor)), OUTAGE_HP),
      yes: '直すのを手伝う（1問）', no: '通り過ぎる',
      take: async () => {
        const q = quizQuestion(d, () => keyQuestion(fresh(ALL_QUESTIONS), d.asked ?? [])!);
        const got = await roomQuiz(d, q, { enemy: 'テスト環境の故障', art: wantedArtId(q.id, q.genre), found: 'テスト環境を直そう！ この問題に正解すれば動くはず。', won: '直った！ テスト環境、復旧！', miss: '直らない……！ サーバーがまた煙を……！' });
        const after = outageResult(got.delve, got.won);
        leaveRoom(after, n => (got.won ? dline('outageWon', DL.OUTAGE_WON)(gold(outageMoney(d.floor))) : dline('outageLost', DL.OUTAGE_LOST)(n.hp)), [q.id]);
      },
    },
    flaky: {
      title: 'フレーキーなテスト', mood: 'worry',
      text: () => dline('flaky', DL.EVENT_TEXT.flaky)(FLAKY_SECONDS),
      yes: `隔離する（次に戦う階：どの問題も+${FLAKY_SECONDS}秒・賞金半分）`, no: 'そのままにする',
      take: () => leaveRoom(quarantine(d), dline('flakyTaken', DL.EVENT_TAKEN.flaky)),
    },
  };
  const x = ev[e];
  render('event', `
    ${dimBg(placeBg(d))}
    ${goddessStand(x.mood, undefined, 'fade-in')}
    <div class="window m-card m-event">
      <h2>${x.title}</h2>
      <div class="m-accept-buttons m-room-buttons">${btn('no', x.no, 'big-button sub')}${btn('yes', x.yes, 'big-button', 'data-focus')}</div>
    </div>
    ${talk(x.text(), x.mood)}`, {
    yes: () => void x.take(),
    // フレーキーなテストをそのままにしたときは、断ったことをほめる台詞（「手堅くいこう！」）が合わないので、別の台詞
    no: () => leaveRoom(d, e === 'flaky' ? dline('flakyLeft', DL.FLAKY_LEFT) : dline('declined', DL.EVENT_DECLINED)),
  });
  // 1問勝負（テスト環境の故障・回帰の部屋）の途中で読み込み直したなら、選ぶ画面で止めずに続きへ
  if (d.quiz && (e === 'outage' || e === 'regression')) void x.take();
}
