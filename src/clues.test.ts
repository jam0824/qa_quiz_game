import { describe, it, expect } from 'vitest';
import { CLUE_PRICE, cluePrice, buyClue, clueText, clueProgress, cluePosted, settleClues, clueLine, clueHuntLine, onOwnBoard, postOwnClue, CROW_CARD, crowCard, buyCrowCard, offerOf } from './clues';
import { CARDS, cardOf, earnCards, ownedCards, cardHint, gotLine } from './cards';
import { newSave, loadSave, type Save } from './progress';

const rich = (over: Partial<Save> = {}): Save => ({ ...newSave('テスト'), money: 1000, ...over });
const hunt3 = cardOf('basic-3')!;
const answer = CARDS.find(c => c.kind === 'answer' && c.questions!.length >= 2)!;
const [q1, q2] = answer.questions!;

describe('情報屋：カードの手がかりを買う', () => {
  it('討伐のカード（ボス以外）と正解のカードは買える。ギルドカード・ボス・条件つきのカードは売っていない', () => {
    expect(cluePrice(hunt3)).toBe(CLUE_PRICE.hunt);
    expect(cluePrice(answer)).toBe(CLUE_PRICE.answer * answer.rarity);
    expect(cluePrice(CARDS[0])).toBeNull();
    expect(cluePrice(cardOf('basic-boss')!)).toBeNull();
    expect(cluePrice(CARDS.find(c => c.kind === 'cond')!)).toBeNull();
  });

  it('討伐のカードの手がかりを買うと、どの地域の何体目の、どの敵が落とすかが分かる', () => {
    const s = buyClue(rich(), hunt3)!;
    expect(s.money).toBe(1000 - CLUE_PRICE.hunt);
    expect(s.clues).toEqual([hunt3.no]);
    expect(clueText(s, hunt3)).toMatch(/^はじまりの草原（テストの基礎）の3体目、増える「ついでに直しました」が落とす/);
  });

  it('買う前の手がかりは、いままでの地域だけの手がかりのまま。地図の札と同じ分野の名前を添える（町の名前だけでは地図のどこか分からなかった）', () => {
    expect(clueText(rich(), hunt3)).toContain('はじまりの草原（テストの基礎）にいるバグが落とす');
  });

  it('正解のカードの手がかりを買うと、まだ正解していない問題が手がかりの手配書として貼られる', () => {
    const s = buyClue(rich({ seen: { [q1]: { n: 1, ok: true } } }), answer)!;
    expect(s.money).toBe(1000 - CLUE_PRICE.answer * answer.rarity);
    expect(s.clueWanted).toEqual(answer.questions!.filter(id => id !== q1));
    expect(cluePosted(s, answer)).toBe(true);
  });

  it('正解のカードの手がかりでは、何問中何問に正解したかが分かる', () => {
    const s = rich({ seen: { [q1]: { n: 1, ok: true }, [q2]: { n: 2, ok: false } } });
    expect(clueProgress(s, answer)).toEqual({ ok: 1, total: answer.questions!.length });
  });

  it('賞金が足りないとき・もう分かっている討伐のカード・手配書が貼ってある正解のカードは買えない', () => {
    expect(buyClue(rich({ money: CLUE_PRICE.hunt - 1 }), hunt3)).toBeNull();
    expect(buyClue(buyClue(rich(), hunt3)!, hunt3)).toBeNull();
    expect(buyClue(buyClue(rich(), answer)!, answer)).toBeNull();
  });

  it('持っているカードの手がかりは買えない', () => {
    expect(buyClue(rich({ huntCards: ['basic-3'] }), hunt3)).toBeNull();
    expect(buyClue(earnCards(rich({ seen: Object.fromEntries(answer.questions!.map((id, i) => [id, { n: i + 1, ok: true }])) })), answer)).toBeNull();
  });
});

describe('まだ正解していない問題が、どれも自分の手配書にあるとき', () => {
  // 正解したのは q1 だけで、ほかの問題はどれも一度まちがえている（自分の手配書に貼ってある）
  const missedRest = (over: Partial<Save> = {}) => rich({
    seen: Object.fromEntries(answer.questions!.map((id, i) => [id, { n: i + 1, ok: id === q1 }])), ...over,
  });

  it('情報屋は売らない（35回目のプレイテストで、自分の手配書にある2問の手がかりを 210G で売っていた）', () => {
    expect(onOwnBoard(missedRest(), answer)).toBe(true);
    expect(buyClue(missedRest(), answer)).toBeNull();
  });

  it('ただで、その問題を手がかりの手配書に移せる', () => {
    const s = postOwnClue(missedRest(), answer)!;
    expect(s.money).toBe(1000);
    expect(s.clues).toEqual([answer.no]);
    expect(s.clueWanted).toEqual(answer.questions!.filter(id => id !== q1));
    expect(cluePosted(s, answer)).toBe(true);
  });

  it('手がかりの手配書でまちがえてはがされたあとも、ただで移し直せる', () => {
    const lost = settleClues(postOwnClue(missedRest(), answer)!, [{ id: q2, correct: false }]);
    expect(onOwnBoard(lost, answer)).toBe(true);
    expect(postOwnClue(lost, answer)!.money).toBe(1000);
  });

  it('まだ見たことのない問題が1つでもあれば、これまでどおり情報屋が売る', () => {
    const s = rich({ seen: { [q2]: { n: 1, ok: false } } });
    expect(onOwnBoard(s, answer)).toBe(false);
    expect(postOwnClue(s, answer)).toBeNull();
    expect(buyClue(s, answer)).not.toBeNull();
  });

  it('もう貼ってあるとき・持っているとき・討伐のカードは移さない', () => {
    expect(postOwnClue(postOwnClue(missedRest(), answer)!, answer)).toBeNull();
    expect(postOwnClue(earnCards(rich({ seen: Object.fromEntries(answer.questions!.map((id, i) => [id, { n: i + 1, ok: true }])) })), answer)).toBeNull();
    expect(onOwnBoard(missedRest(), hunt3)).toBe(false);
  });
});

describe('情報屋の台詞', () => {
  it('討伐のカードは、落とす敵の場所と名前を言う', () => {
    expect(clueLine(buyClue(rich(), hunt3)!, hunt3)).toContain('はじまりの草原の3体目');
    expect(clueLine(buyClue(rich(), hunt3)!, hunt3)).toContain('増える「ついでに直しました」');
  });

  it('正解のカードは、掲示板に何枚貼ったかを言う', () => {
    const s = buyClue(rich({ seen: { [q1]: { n: 1, ok: true } } }), answer)!;
    expect(clueLine(s, answer)).toContain(`${answer.questions!.length - 1}枚`);
  });
});

describe('手がかりの手配書に答える', () => {
  it('正解すると手配書は外れ、正解したことになる', () => {
    const s = settleClues(buyClue(rich(), answer)!, [{ id: q1, correct: true }]);
    expect(s.clueWanted).not.toContain(q1);
    expect(s.clueWanted).toContain(q2);
  });

  it('まちがえると手配書ははがされ、もう一度買えるようになる', () => {
    const bought = buyClue(rich(), answer)!;
    const s = settleClues(bought, answer.questions!.map(id => ({ id, correct: false })));
    expect(s.clueWanted).toEqual([]);
    expect(cluePosted(s, answer)).toBe(false);
    expect(buyClue(s, answer)).not.toBeNull();
  });

  it('手がかりの手配書に無い問題に答えても、何も変わらない', () => {
    const s = buyClue(rich(), answer)!;
    expect(settleClues(s, [{ id: 'nothing', correct: false }])).toBe(s);
  });
});

describe('手がかりの手配書を討伐したあとの女神の台詞', () => {
  const solved = (...ids: string[]) => Object.fromEntries(ids.map((id, i) => [id, { n: i + 1, ok: true }]));

  it('まだ正解していない問題が残っていれば、あと何問かを言う', () => {
    const s = rich({ seen: solved(q1) });
    expect(clueHuntLine(s, q1, true)).toContain(`あと${answer.questions!.length - 1}問`);
  });

  it('全部正解してカードがそろったら、残りの数ではなく全部正解したと言う（2問目でも「1つ正解」と言っていた）', () => {
    const line = clueHuntLine(rich({ seen: solved(...answer.questions!) }), q2, true);
    expect(line).toContain('全部正解');
    expect(line).not.toMatch(/あと|1つ正解/);
  });

  it('まちがえたときは、自分の手配書に移ったことを言い、情報屋で買い直すようには勧めない', () => {
    const line = clueHuntLine(rich({ seen: { [q1]: { n: 1, ok: false } } }), q1, false);
    expect(line).toContain('自分の手配書');
    expect(line).not.toContain('情報屋');
  });
});

describe('クロウから買うカード', () => {
  it('No.090 の「渡り鴉の羽根ペン」は、情報屋クロウが賞金で売っている条件つきのカード', () => {
    expect(crowCard).toMatchObject({ no: 90, name: '渡り鴉の羽根ペン', kind: 'cond' });
    expect(cardHint(crowCard)).toContain('クロウ');
    expect(cluePrice(crowCard)).toBeNull();
  });

  it('賞金を払うと手に入る', () => {
    const s = buyCrowCard(rich({ money: CROW_CARD.price }))!;
    expect(s.money).toBe(0);
    expect(ownedCards(s)).toContain(crowCard.no);
  });

  it('賞金が足りないとき・もう持っているときは買えない', () => {
    expect(buyCrowCard(rich({ money: CROW_CARD.price - 1 }))).toBeNull();
    expect(buyCrowCard(buyCrowCard(rich())!)).toBeNull();
  });

  it('買わなければ、ほかの条件を満たしても手に入らない', () => {
    expect(earnCards({ ...rich(), money: 99999 }).cards).not.toContain(crowCard.no);
  });

  it('手に入れたときの女神のひとことは、クロウから買ったことにふれる', () => {
    expect(gotLine(crowCard)).toContain('クロウ');
  });
});

describe('情報屋との取引の画面', () => {
  it('討伐のカード：何が分かるかと値段を出し、クロウは値段を言って売りこむ', () => {
    const o = offerOf(rich(), hunt3)!;
    expect(o).toMatchObject({ price: CLUE_PRICE.hunt, short: 0 });
    expect(o.what).toBe('どの敵が落とすかが分かる');
    expect(o.line).toContain(`${CLUE_PRICE.hunt}G`);
  });

  it('正解のカード：まだ正解していない問題の数を出す', () => {
    const o = offerOf(rich({ seen: { [q1]: { n: 1, ok: true } } }), answer)!;
    expect(o.price).toBe(CLUE_PRICE.answer * answer.rarity);
    expect(o.what).toBe(`まだ正解していない${answer.questions!.length - 1}問が、掲示板に貼られる`);
  });

  it('正解のカード：自分の手配書にもある問題は、その数を添える', () => {
    const s = rich({ seen: { [q2]: { n: 1, ok: false } } });
    expect(offerOf(s, answer)!.what).toBe(`まだ正解していない${answer.questions!.length}問が、掲示板に貼られる（うち1問は、自分の手配書から移す）`);
  });

  it('クロウが売っているカード：カードそのものを売る', () => {
    const o = offerOf(rich(), crowCard)!;
    expect(o).toMatchObject({ price: CROW_CARD.price, what: 'このカードが手に入る' });
    expect(o.line).toContain('羽根ペン');
  });

  it('賞金が足りないときは足りないことが分かり、クロウは断る（足りない額は言わない）', () => {
    const o = offerOf(rich({ money: 15 }), hunt3)!;
    expect(o.short).toBe(CLUE_PRICE.hunt - 15);
    expect(o.line).toContain('足りない');
    expect(o.line).not.toContain(String(CLUE_PRICE.hunt - 15));
  });
});

describe('保存', () => {
  it('手がかりを記録していなかった前の保存データは、買った手がかりなし・手配書なしで読み込む', () => {
    const { clues: _c, clueWanted: _w, ...old } = rich();
    const store = { getItem: () => JSON.stringify(old), setItem: () => {} };
    const s = loadSave(store)!;
    expect(s.clues).toEqual([]);
    expect(s.clueWanted).toEqual([]);
  });
});
