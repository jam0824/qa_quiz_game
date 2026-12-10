// 交換所（道具のカードの束・持ち枠・招待状・古い地図）と、束を開けたあとの並べ替え、持ち物の画面
import { asset, esc } from './html';
import { playSe } from './audio';
import { MAP_PRICE, buyMap, dungeonOpen, INVITE_PRICE, buyInvite, arenaOpen } from './unlock';
import { ITEMS, ITEM_IDS, PACK, SLOTS, SELL_PRICE, buyPack, buySlot, sellItems, slotPrice, startArrange, autoArrange, moveCard, leftInTray, toSell, finishArrange, fillEmpty, type Arrange, type Spot, type Zone, type ItemId } from './items';
import { UI_ART } from './uiArt';
import { pick } from './lines';
import { gold } from './gold';
import { save, persist, screen } from './app';
import { render, overlay, transition, holdClicks } from './screen';
import { dimBg, backBtn, coin, center, btn, itemCard, clerk, TIMING_LABEL, mark } from './parts';
import { guild } from './guildView';

const SHOP_LINES = [
  '交換所へようこそ。賞金を道具のカードに換えられますよ。',
  '束の中身は開けるまでわかりません。持ち枠があふれたら、どれかを手放してくださいね。',
  '持ち枠を広げると、連戦に持っていけるカードが増えますよ。少しお高いですけど。',
];

/** @param afterSlot 持ち枠を広げたあと（「広げる」に焦点を戻す。「束を買う」へ移ると、次の Enter で束を買ってしまった） */
export function shop(line = pick(SHOP_LINES), afterSlot = false) {
  const price = slotPrice(save.slots);
  render('shop', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">交換所</div><span class="m-progress">${coin()}${gold(save.money)}</span></div>
    ${center(`<div class="window m-card m-shop"><div class="m-shop-scroll">
      <div class="m-shop-row">
        <img class="m-shop-icon" src="${asset(UI_ART.pack)}" alt="">
        <div class="m-shop-text"><h3>道具のカードの束</h3><p class="m-note">${PACK.size}枚入り</p></div>
        ${btn('pack', `買う<small>${coin()}${gold(PACK.price)}</small>`, 'big-button', save.money < PACK.price ? 'disabled' : afterSlot ? '' : 'data-focus')}
      </div>
      <details class="m-shop-peek">
        <summary>束から出るカード（${ITEM_IDS.length}種）</summary>
        <div class="m-shop-list">${ITEM_IDS.map(id => `<div class="m-shop-item">${itemCard(id)}<p>${esc(ITEMS[id].effect)}</p></div>`).join('')}</div>
      </details>
      <div class="m-shop-row">
        <div class="m-shop-icon"><img src="${asset(UI_ART.slots)}" alt=""><span class="m-shop-count">${save.slots}<small>/${SLOTS.max}</small></span></div>
        <div class="m-shop-text"><h3>持ち枠を広げる</h3></div>
        ${price === null ? '<button class="big-button sub" disabled>最大まで広げた</button>' : btn('slot', `広げる<small>${coin()}${gold(price)}</small>`, 'big-button sub', save.money < price ? 'disabled' : afterSlot ? 'data-focus' : '')}
      </div>
      ${arenaOpen(save) ? '' : `<div class="m-shop-row">
        <img class="m-shop-icon" src="${asset(UI_ART.invite)}" alt="">
        <div class="m-shop-text"><h3>闘技場の招待状</h3><p class="m-note">ギルド闘技場で、ほかの転生者と腕くらべができる。<span class="m-keep">一度きりの品</span></p></div>
        ${btn('invite', `買う<small>${coin()}${gold(INVITE_PRICE)}</small>`, 'big-button sub', save.money < INVITE_PRICE ? 'disabled' : '')}
      </div>`}
      ${dungeonOpen(save) ? '' : `<div class="m-shop-row">
        <img class="m-shop-icon" src="${asset(UI_ART.oldmap)}" alt="">
        <div class="m-shop-text"><h3>古い地図</h3><p class="m-note">地下迷宮の入口が描かれているという地図。<span class="m-keep">一度きりの品</span></p></div>
        ${btn('map', `買う<small>${coin()}${gold(MAP_PRICE)}</small>`, 'big-button sub', save.money < MAP_PRICE ? 'disabled' : '')}
      </div>`}
    </div></div>`, 'm-shop-wrap')}
    ${clerk(line)}`, {
    back: () => guild(),
    pack: () => {
      const r = buyPack(save);
      if (!r) return;
      playSe('buy');
      persist(r.save);
      // 空き枠に全部入るなら、はじめから枠へ入れておく（入った枠のカードがめくれて出る）
      const start = startArrange(save, r.drawn.length);
      const a = autoArrange(start);
      packOpen(a, { fresh: a.slots.flatMap((c, i) => (c && !start.slots[i] ? [i] : [])) });
    },
    // 一度きりの、いちばん高い品なので、買う前に確かめる（押しまちがいで 500G が消えた。31回目のプレイテスト）。はじめは「やめる」を選んでおく
    invite: () => overlay(`
      <div class="window m-hintview m-sell-left">
        <h2>闘技場の招待状を買う？</h2>
        <p class="m-note">賞金 ${coin()}${gold(save.money)} → ${coin()}${gold(save.money - INVITE_PRICE)}</p>
        <div class="m-accept-buttons"><button class="big-button sub" data-pop="close" data-focus>やめる</button><button class="big-button" data-pop="ok">買う（${coin()}${gold(INVITE_PRICE)}）</button></div>
      </div>`, '', {
      ok: () => {
        const s = buyInvite(save);
        if (!s) return;
        playSe('buy');
        persist(s);
        shop('闘技場の招待状、お買い上げありがとうございます。ギルドのメニューに「ギルド闘技場」が出ていますよ。');
      },
    }),
    map: () => {
      const s = buyMap(save);
      if (!s) return;
      playSe('buy');
      persist(s);
      shop('古い地図、お買い上げありがとうございます。世界地図に、地下迷宮の入口を書きこんでおきますね。');
    },
    slot: () => {
      const s = buySlot(save);
      if (!s) return;
      playSe('buy');
      persist(s);
      holdClicks(act => act === 'slot');
      shop(`持ち枠が ${save.slots}枠 になりました。持っていけるカードが1枚増えますね。`, true);
    },
  });
}

/**
 * 束を開けたあと：出たカード（置き場）を、持ち枠か捨てる枠へドラッグして入れる。
 * 埋まっている枠へ入れると入れ替わる。いつでも決められ、捨てる枠と置き場に残ったカードは売る（置き場に残っていれば確かめてから）。
 * 空き枠に全部入ったときは置き場を出さない。カードを押すと効き目が出る
 * @param fresh 開けた直後だけ渡す。置き場があれば置き場の全部を、無ければ持ち枠のこの番号の枠のカードを、めくって出す
 * @param sel 押して効き目を見ているカードの場所
 */
function packOpen(a: Arrange, { fresh, sel: picked0 }: { fresh?: number[]; sel?: Spot } = {}) {
  const left = leftInTray(a);
  // 何も押していないときは、置き場の1枚目を選んだ形にして効き目を出す。押すと効き目が出ることに気づかれず、
  // 新しいカードの効き目を読めないまま決めていた（18・36・39回目のプレイテスト）。全部を並べると文ばかりの画面になる
  const firstNew = a.tray.findIndex(c => c !== null);
  const sel: Spot | undefined = picked0 ?? (firstNew >= 0 ? { zone: 'tray', index: firstNew } : undefined);
  const sold = toSell(a).length;
  const picked = (zone: Zone, i: number) => (sel?.zone === zone && sel.index === i ? 'picked' : '');
  const spot = (zone: 'slot' | 'tray', i: number, id: ItemId | null, flip: number | null) =>
    `<div class="m-spot ${zone}${flip === null ? '' : ' fresh'}" data-drop="${zone}" data-index="${i}" ${flip === null ? '' : `style="--i:${flip}"`}>${
      id ? itemCard(id, `data-drag="${zone}" data-index="${i}"`, 'div', picked(zone, i)) : ''}</div>`;
  const selId = sel && (sel.zone === 'trash' ? a.trash[sel.index] : (sel.zone === 'slot' ? a.slots : a.tray)[sel.index]);
  render('pack', `
    ${dimBg('bg_guild.png')}
    ${center(`<div class="window m-card m-arrange">
      <h2>束を開けた！</h2>
      ${selId
        ? `<p class="m-arr-detail"><b>${ITEMS[selId].name}</b><span class="m-item-when">${TIMING_LABEL[ITEMS[selId].timing]}</span>${esc(ITEMS[selId].effect)}</p>`
        : `<p class="m-note">${a.tray.length
          ? '新しいカードを<b>持ち枠</b>へドラッグ'
          : 'いらないカードは<b>捨てる枠</b>へドラッグ'}</p>`}
      ${a.tray.length ? `<div class="m-arr-label">新しいカード<span>（<b>持ち枠</b>へドラッグ）</span></div>
      <div class="m-arr-row m-arr-tray">${a.tray.map((id, i) => spot('tray', i, id, fresh ? i : null)).join('')}</div>` : ''}
      <div class="m-arr-label">持ち枠 ${a.slots.filter(Boolean).length} / ${a.slots.length}</div>
      <div class="m-arr-row m-arr-slots">${a.slots.map((id, i) => spot('slot', i, id, a.tray.length || !fresh?.includes(i) ? null : fresh.indexOf(i))).join('')}${
        Array.from({ length: SLOTS.max - a.slots.length }, () => `<div class="m-spot locked">${mark('lock', '開いていない枠')}</div>`).join('')}</div>
      <div class="m-arr-trash" data-drop="trash" data-index="0">
        <span class="m-arr-trash-label"><span>${mark('trash')}捨てる枠</span><small>1枚につき ${coin()}+${gold(SELL_PRICE)}</small></span>
        <div class="m-arr-trash-cards">${a.trash.map((id, i) => itemCard(id, `data-drag="trash" data-index="${i}"`, 'div', picked('trash', i))).join('') || '<small>ここへ入れたカードは売る</small>'}</div>
      </div>
      <div class="m-accept-buttons">${left.length && a.slots.includes(null) ? btn('fill', '空き枠に全部入れる', 'big-button sub') : ''}${btn('ok', `これで決める${sold ? `（${coin()}+${gold(sold * SELL_PRICE)}）` : ''}`, 'big-button', 'data-focus')}</div>
    </div>`)}`, {
    fill: () => packOpen(fillEmpty(a)),
    ok: () => (left.length ? confirmSellLeft(a) : finishPack(a)),
  }, () => {
    enableDrag((from, to) => packOpen(moveCard(a, from, to)), at => packOpen(a, { sel: at }));
    // めくれる1枚ごとに鳴らす（CSS の m-flip と同じ 0.22秒おき）
    if (fresh) for (let i = 0; i < (a.tray.length || fresh.length); i++) setTimeout(() => playSe('flip'), i * 220);
  });
}

/** 並びを決めて交換所へ戻る。売ったカードがあれば、店の人が引き取ってお金を渡す */
function finishPack(a: Arrange) {
  const sold = toSell(a).length;
  persist(finishArrange(save, a));
  shop(sold ? `${sold}枚、引き取りました。${gold(sold * SELL_PRICE)} をどうぞ。` : 'いいカードは出ましたか？ 持ち物から、いつでも効き目を見られますよ。');
}

/** 新しいカードを置き場に残したまま決めようとしたとき：残ったカードを見せ、売っていいか確かめる。持ち枠が空いていれば、入れ忘れかもしれないので添える */
function confirmSellLeft(a: Arrange) {
  const left = leftInTray(a);
  const empty = a.slots.filter(c => c === null).length;
  overlay(`
    <div class="window m-hintview m-sell-left">
      <h2>残ったカードを売る？</h2>
      <p class="m-note">新しいカードのうち、置いたままの${left.length}枚は売るよ。</p>
      <div class="m-sell-left-cards">${left.map(id => itemCard(id)).join('')}</div>
      ${empty ? `<p class="m-sell-left-warn">持ち枠が${empty}枠、空いているよ</p>` : ''}
      <div class="m-accept-buttons"><button class="big-button sub" data-pop="close" data-focus>やめる</button><button class="big-button" data-pop="ok">売って決める（${coin()}+${gold(toSell(a).length * SELL_PRICE)}）</button></div>
    </div>`, '', { ok: () => finishPack(a) });
}

/**
 * 画面の [data-drag] のカードをつかんで、[data-drop] の場所へ落とせるようにする（マウスでも指でも）。
 * 落としたら onDrop(どこから, どこへ) を、動かさずに離したら onTap(押したカードの場所) を呼ぶ
 */
function enableDrag(onDrop: (from: Spot, to: Spot) => void, onTap: (at: Spot) => void) {
  const spotOf = (el: HTMLElement, attr: 'drag' | 'drop'): Spot => ({ zone: el.dataset[attr] as Zone, index: Number(el.dataset.index) });
  screen.querySelectorAll<HTMLElement>('[data-drag]').forEach(card =>
    card.addEventListener('pointerdown', down => {
      if (down.button !== 0 || transition.busy) return;
      down.preventDefault();
      const box = card.getBoundingClientRect();
      const dx = down.clientX - box.left, dy = down.clientY - box.top;
      // 少し動かしてから、つかんだカードの写しを指の下に出して動かす（元のカードは薄くしておく）。動かさずに離せば押しただけ
      let ghost: HTMLElement | null = null;
      let over: HTMLElement | null = null;
      const move = (e: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
          ghost = card.cloneNode(true) as HTMLElement;
          ghost.classList.add('m-ghost');
          Object.assign(ghost.style, { width: `${box.width}px`, height: `${box.height}px`, fontSize: getComputedStyle(card).fontSize });
          document.body.append(ghost);
          card.classList.add('dragging');
        }
        ghost.style.transform = `translate(${e.clientX - dx}px, ${e.clientY - dy}px) rotate(-4deg)`;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]') ?? null;
        if (target !== over) {
          over?.classList.remove('over');
          target?.classList.add('over');
          over = target;
        }
      };
      const up = (e: PointerEvent) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        if (!ghost) {
          if (e.type === 'pointerup') onTap(spotOf(card, 'drag'));
          return;
        }
        ghost.remove();
        card.classList.remove('dragging');
        over?.classList.remove('over');
        if (over) onDrop(spotOf(card, 'drag'), spotOf(over, 'drop'));
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    }),
  );
}

/** 持ち物：持ち枠に入っている道具のカード。押すと効き目を見て、売ることもできる。はじめは1枚目を選んでおく（効き目の欄を空けない） */
export function itemsView(sel: number | undefined = save.items.length ? 0 : undefined) {
  const id = sel === undefined ? undefined : save.items[sel];
  const cell = (i: number) =>
    i < save.items.length
      ? itemCard(save.items[i], `data-act="sel" data-i="${i}"`, 'button', i === sel ? 'picked' : '')
      : `<div class="m-item ${i < save.slots ? 'empty' : 'locked'}"><span>${i < save.slots ? '空き' : mark('lock', '開いていない枠')}</span></div>`;
  render('items', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">持ち物</div><span class="m-progress">持ち枠 ${save.items.length} / ${save.slots}　${coin()}${gold(save.money)}</span></div>
    ${center(`<div class="window m-card m-items">
      <div class="m-item-grid slots">${Array.from({ length: SLOTS.max }, (_, i) => cell(i)).join('')}</div>
      <div class="m-item-detail">${id
        ? `<h3>${ITEMS[id].name}</h3><div class="m-item-when">${TIMING_LABEL[ITEMS[id].timing]}</div><p>${esc(ITEMS[id].effect)}</p>
           <div class="m-accept-buttons">${btn('sell', `売る（${coin()}+${gold(SELL_PRICE)}）`, 'big-button sub')}</div>`
        : ''}</div>
    </div>`)}`, {
    back: () => guild(),
    sel: el => itemsView(Number(el.dataset.i)),
    sell: () => {
      if (sel === undefined) return;
      persist(sellItems(save, [sel]));
      holdClicks(act => act === 'sell');
      itemsView(save.items.length ? Math.min(sel, save.items.length - 1) : undefined);
    },
  });
}
