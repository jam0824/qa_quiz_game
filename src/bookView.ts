// コレクションブック・ギルドカード・カードを1枚ひらく窓・持っていないカードの手がかり（情報屋クロウ）
import { asset, esc } from './html';
import { playSe } from './audio';
import { REGIONS } from './content';
import { mastery } from './pool';
import { CARDS, collectionRate, ownedCards, type Card } from './cards';
import { cluePrice, buyClue, clueText, clueProgress, cluePosted, onOwnBoard, postOwnClue, clueLine, crowCard, buyCrowCard, offerOf } from './clues';
import { gold } from './gold';
import { save, persist, cardPops, screen, FX } from './app';
import { render, overlay, closeOverlay, inertBehind } from './screen';
import { dimBg, backBtn, nameplate, rankBadge, mark, btn, NO, rankEmblem, informant, coin, rarityMark } from './parts';
import { guild } from './guildView';
import { showEnding, showTrueEnding } from './endingView';
import { wantedBoard } from './wantedView';

// ===== 17 ギルドカード（コレクションの No.001 を開いた画面） =====
export function card(back: () => void = () => guild()) {
  // 習得率：最後に答えたとき正解だった問題の割合（まちがえても、正解し直せば戻る）
  const pct = (m: { mastered: number; total: number }) => Math.floor((m.mastered / m.total) * 100);
  const all = mastery(save.seen);
  render('card', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', back === bookBack ? 'ブックへ戻る' : 'ギルドへ戻る')}<div class="m-heading">ギルドカード <small class="m-card-no">No.001</small></div></div>
    <div class="window m-license rank-${save.rank}">
      <div class="m-license-left">
        <div class="m-license-head">
          <div><div class="m-license-label">GUILD LICENSE</div>${nameplate()}</div>
          ${rankBadge(save.rank)}
        </div>
        <dl class="m-dl"><dt>貢献度</dt><dd>${save.points.toLocaleString()}</dd><dt>クエスト</dt><dd>${save.clearedQuests.filter(id => !id.endsWith('-boss')).length} 達成</dd><dt>習得率</dt><dd>${pct(all)}%（${all.mastered.toLocaleString()} / ${all.total.toLocaleString()}問）</dd></dl>
        <div class="m-license-label">倒したルートコーズ</div>
        <div class="m-bosses">${REGIONS.map(r => `<span class="${save.bosses.includes(r.genre) ? 'got' : ''}" title="${r.label}">${save.bosses.includes(r.genre) ? mark('crown', '撃破') : '？'}</span>`).join('')}<span class="final${save.finalDefeated ? ' got' : ''}">${save.finalDefeated ? mark('crown', '撃破') : '？'}</span></div>
        ${/* 見たエンディングを見返す（34回目のプレイテストで、見返す場所が無かった） */ save.finalDefeated ? `<div class="m-license-label">思い出</div>
        <div class="m-memories">${btn('ending', 'エンディング', 'm-memory')}${save.trueEnding ? btn('trueending', `${mark('trophy')}真のエンディング`, 'm-memory') : ''}</div>` : ''}
      </div>
      <div class="m-license-right">
        <div class="m-license-label">ジャンルごとの習得率</div>
        ${REGIONS.map(r => {
          const m = mastery(save.seen, r.genre);
          return `<div class="m-acc"><span>${r.label}</span><div class="bar"><div class="bar-fill m-acc-fill" style="width:${(m.mastered / m.total) * 100}%"></div></div><b>${pct(m)}%<small>${m.mastered} / ${m.total}</small></b></div>`;
        }).join('')}
      </div>
    </div>`, {
    back,
    ending: () => showEnding(true, () => card(back)),
    trueending: () => showTrueEnding(true, () => card(back)),
  });
}
const bookBack = () => book();
/**
 * 図鑑で NEW の印を付けるカード。ギルドから開いたときに、まだ見ていなかったカードをここへ移して記録からは消す
 * （図鑑の中でギルドカードを見て戻ったり、クロウから買って開き直したりしても、ギルドへ戻るまで印は残る）
 */
const bookFresh = new Set<number>();
export function book() {
  if (save.unseenCards.length) {
    for (const no of save.unseenCards) bookFresh.add(no);
    persist({ ...save, unseenCards: [] });
  }
  const owned = new Set(ownedCards(save));
  const { owned: n, total } = collectionRate(save);
  const slot = (no: number) => {
    const c = CARDS[no - 1];
    if (!c || !owned.has(no)) return `<button class="m-slot empty" data-act="hint" data-no="${no}"><b>${NO(no)}</b><span>???</span></button>`;
    // ギルドカードの絵はランクの紋章なので、レア度の札は付けない（「E」の盾の下に「C」が並んで、どちらがランクか分からなくなる）
    const pic = c.kind === 'guild'
      ? `<span class="m-slot-guild">${rankEmblem(save.rank)}<small>ランク</small></span>`
      : `<img src="${asset(c.image!)}" alt="" loading="lazy">`;
    return `<button class="m-slot r${c.rarity}${bookFresh.has(no) ? ' new' : ''}" data-act="open" data-no="${no}">${pic}${c.kind === 'guild' ? '' : rarityMark(c.rarity)}<b>${NO(no)}</b><span>${esc(c.name)}</span></button>`;
  };
  render('book', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading"><span class="m-keep">コレクション<wbr>ブック</span></div><span class="m-progress">${n >= total ? `${mark('trophy')}<span class="m-pill-word">コンプリート！ </span>` : ''}<span class="m-pill-word">収集率 </span>${n} / ${total}<span class="m-pct">（${Math.round((n / total) * 100)}%）</span></span></div>
    <div class="window m-book"><div class="m-book-grid">${Array.from({ length: total }, (_, i) => slot(i + 1)).join('')}</div></div>`, {
    back: () => {
      bookFresh.clear();
      guild();
    },
    open: el => {
      const no = Number(el.dataset.no);
      if (no === 1) card(bookBack);
      else openCard(CARDS[no - 1]);
    },
    hint: el => showHint(CARDS[Number(el.dataset.no) - 1]),
  });
}

/** 持っていないカードの窓の頭：番号・レア度・？？？・種類 */
const unknownHead = (c: Card) => `
  <div class="m-cardview-no">${NO(c.no)} ${rarityMark(c.rarity)}</div>
  <h2>？？？</h2>
  <div class="m-license-label">${c.kind === 'hunt' ? '討伐のカード' : c.kind === 'answer' ? '正解のカード' : '条件つきのカード'}</div>`;

/** 情報屋の立ち絵と、下の会話の窓 */
const informantTalk = (text: string) => `<img class="m-clerk-stand m-informant-stand" src="${asset('informant_stand.webp')}" alt="">${informant(text)}`;

/**
 * 持っていない枠を押したとき：入手の手がかりを、ブックの上に出す。
 * 討伐のカードと正解のカードは「情報屋に聞く」から、クロウとの取引の窓（offerView）へ進める。
 * クロウが売っているカード（No.090）は、はじめから取引の窓を出す
 * @param said 情報屋に聞いた直後：情報屋が下の会話の窓で言うこと。変わった手がかりを光らせる
 */
function showHint(c: Card, said?: string) {
  if (c.no === crowCard.no) return offerView(c);
  const bought = save.clues.includes(c.no);
  const posted = cluePosted(save, c);
  // まだ正解していない問題がどれも自分の手配書にあれば、情報屋には聞かず、ただで手がかりの手配書に移して掲示板へ行く
  const own = onOwnBoard(save, c);
  const progress = c.kind === 'answer' && (bought || own) ? clueProgress(save, c) : null;
  const canAsk = cluePrice(c) !== null && !posted && !own && !(c.kind === 'hunt' && bought);
  const action = canAsk
    ? `<button class="big-button" data-pop="ask" data-focus>${bought ? 'もう一度聞く' : '情報屋に聞く'}</button>`
    : posted || own ? `<button class="big-button" data-pop="${own ? 'own' : 'board'}" data-focus>掲示板へ</button>` : '';
  overlay(`
    <div class="window m-hintview${said ? ' told' : ''}">
      ${unknownHead(c)}
      <p class="m-lesson">手がかり：${esc(clueText(save, c))}</p>
      ${progress ? `<p class="m-clue-progress">正解ずみ <b>${progress.ok} / ${progress.total}</b> 問${posted ? '。残りは掲示板の「手がかりの手配書」にある' : own ? '。残りは、まちがえたことのある問題' : ''}</p>` : ''}
      <div class="m-accept-buttons"><button class="big-button${action ? ' sub' : ''}" data-pop="close">閉じる</button>${action}</div>
    </div>
    ${said ? informantTalk(said) : ''}`, said ? 'with-talk' : '', {
    ask: () => offerView(c),
    board: () => wantedBoard(true),
    own: () => {
      persist(postOwnClue(save, c)!);
      wantedBoard(true);
    },
  });
}

/**
 * 情報屋クロウとの取引の窓：何が手に入るか・値段・持っている賞金を大きく出し、クロウが下の会話の窓で売りこむ。
 * 手がかりを買うと手がかりの窓に戻ってクロウが教え、クロウが売っているカードを買うとブックに戻ってカードのポップアップを出す
 */
function offerView(c: Card) {
  const o = offerOf(save, c)!;
  const crow = c.no === crowCard.no;
  overlay(`
    <div class="window m-hintview m-offer">
      ${unknownHead(c)}
      <p class="m-offer-what">${o.what}</p>
      <dl class="m-offer-price">
        <dt>値段</dt><dd>${coin()}<b>${gold(o.price)}</b></dd>
        <dt>持っている賞金</dt><dd${o.short ? ' class="short"' : ''}>${coin()}<b>${gold(save.money)}</b></dd>
        ${o.short ? '' : `<dt class="after">買ったあと</dt><dd class="after">${coin()}${gold(save.money - o.price)}</dd>`}
      </dl>
      <div class="m-accept-buttons"><button class="big-button sub" data-pop="back">${crow ? '閉じる' : 'やめる'}</button><button class="big-button" data-pop="buy" data-focus${o.short ? ' disabled' : ''}>買う</button></div>
    </div>
    ${informantTalk(o.line)}`, 'with-talk', {
    back: () => (crow ? undefined : showHint(c)),
    buy: () => {
      const s = crow ? buyCrowCard(save) : buyClue(save, c);
      if (!s) return;
      playSe('buy');
      persist(s);
      if (!crow) return showHint(c, clueLine(save, c));
      cardPops.push({ card: c, mode: 'got' });
      book();
    },
  });
}

// カードは画面を切り替えず、ブックの上に重ねて出す。押した枠から抜き出すように飛び出し、閉じると枠へ戻る
const POP_OPEN_MS = 260;
const POP_CLOSE_MS = 170;
/** ブックの中の、そのカードの枠 */
const slotOf = (no: number) => screen.querySelector<HTMLElement>(`.m-slot[data-no="${no}"]`);
/** 枠の位置・大きさから、真ん中のカードまでの変形（枠が見つからなければ少し縮めるだけ） */
function fromSlot(view: HTMLElement, no: number): string {
  const s = slotOf(no)?.getBoundingClientRect();
  const v = view.getBoundingClientRect();
  if (!s || !v.width) return 'scale(.6)';
  const dx = s.left + s.width / 2 - (v.left + v.width / 2);
  const dy = s.top + s.height / 2 - (v.top + v.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${s.width / v.width}) rotate(-8deg)`;
}

/** カードを1枚ひらいて、名前・レア度・言い伝え・教えを見る。前後の持っているカードへめくれる */
function openCard(first: Card) {
  closeOverlay?.();
  screen.querySelector('.m-cardpop')?.remove();
  const pop = document.createElement('div');
  pop.className = 'm-cardpop';
  // 開いているあいだは、後ろのカード120枚とギルドのボタンを押せず、Tab の焦点も入らないようにする
  const restore = inertBehind();
  screen.append(pop);
  let current = first;
  let closing = false;

  const close = () => {
    if (closing) return;
    closing = true;
    restore();
    removeEventListener('keydown', onKey);
    const view = pop.querySelector<HTMLElement>('.m-cardview');
    if (!FX || !view) return pop.remove();
    pop.querySelector<HTMLElement>('.m-cardpop-shade')!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: POP_CLOSE_MS, fill: 'forwards' });
    view.animate([{ transform: 'none', opacity: 1 }, { transform: fromSlot(view, current.no), opacity: 0.3 }], { duration: POP_CLOSE_MS, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => pop.remove());
  };
  const onKey = (e: KeyboardEvent) => {
    if (!pop.isConnected) return removeEventListener('keydown', onKey);
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') pop.querySelector<HTMLButtonElement>('[data-pop="prev"]:not(:disabled)')?.click();
    if (e.key === 'ArrowRight') pop.querySelector<HTMLButtonElement>('[data-pop="next"]:not(:disabled)')?.click();
  };
  addEventListener('keydown', onKey);

  const show = (c: Card) => {
    current = c;
    const owned = ownedCards(save).filter(no => no !== 1);
    const i = owned.indexOf(c.no);
    const prev = owned[i - 1], next = owned[i + 1];
    // 手に入れたカードだけを、左右の矢印（← → のキー・横へのスワイプ）で続けて見られる。何枚目かも出す
    pop.innerHTML = `
      <div class="m-cardpop-shade" data-pop="close"></div>
      <div class="m-cardview-row">
        <button class="m-cardview-arrow prev" data-pop="prev" aria-label="前のカード" ${prev ? '' : 'disabled'}>◀</button>
        <div class="window m-cardview r${c.rarity}">
          <div class="m-cardview-pic"><img src="${asset(c.image!)}" alt=""></div>
          <div class="m-cardview-text">
            <div class="m-cardview-no">${NO(c.no)} ${rarityMark(c.rarity)}<span class="m-cardview-count">${i + 1} / ${owned.length}枚</span></div>
            <h2>${esc(c.name)}</h2>
            <p class="m-lore">${esc(c.lore)}</p>
            <div class="m-license-label">教え</div>
            <p class="m-lesson">${esc(c.lesson)}</p>
            <div class="m-accept-buttons">
              <button class="big-button" data-pop="close">閉じる</button>
            </div>
          </div>
        </div>
        <button class="m-cardview-arrow next" data-pop="next" aria-label="次のカード" ${next ? '' : 'disabled'}>▶</button>
      </div>`;
    // 横にスワイプしたら前後のカードへ（スマホで矢印まで指を伸ばさなくていいように）
    const card = pop.querySelector<HTMLElement>('.m-cardview')!;
    let from: number | null = null;
    card.addEventListener('pointerdown', e => (from = e.clientX));
    card.addEventListener('pointerup', e => {
      if (from === null) return;
      const dx = e.clientX - from;
      from = null;
      if (dx > 60 && prev) show(CARDS[prev - 1]);
      if (dx < -60 && next) show(CARDS[next - 1]);
    });
    pop.querySelectorAll<HTMLElement>('[data-pop]').forEach(el =>
      el.addEventListener('click', () => {
        const act = el.dataset.pop;
        if (act === 'close') close();
        if (act === 'prev' && prev) show(CARDS[prev - 1]);
        if (act === 'next' && next) show(CARDS[next - 1]);
      }),
    );
    pop.querySelector<HTMLElement>(`[data-pop="${next ? 'next' : 'close'}"]`)?.focus({ preventScroll: true });
  };

  show(first);
  const view = pop.querySelector<HTMLElement>('.m-cardview')!;
  if (FX) {
    pop.querySelector<HTMLElement>('.m-cardpop-shade')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: POP_OPEN_MS });
    // 少しはみ出して止まる動きで「抜き出した」感じにする
    view.animate([{ transform: fromSlot(view, first.no), opacity: 0.4 }, { transform: 'none', opacity: 1 }], {
      duration: POP_OPEN_MS,
      easing: 'cubic-bezier(.2, .9, .3, 1.25)',
    });
  }
}
