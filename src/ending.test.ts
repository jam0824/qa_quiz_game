import { describe, it, expect } from 'vitest';
import { preventionLines, normalEnding, trueEnding, staffRoll, debugBosses, abyssEvent, type EndingStep } from './ending';
import { FINAL_BOSS, REGIONS, regionOf } from './content';
import { MUSIC, SOUNDS } from './audio';
import { MAIN_REGIONS } from './progress';

/** 台本の中の台詞（地の文・女神・受付・町の人）だけを、並んだ順に */
const says = (steps: EndingStep[]) => steps.flatMap(s => (s.kind === 'say' ? [s] : []));
const textOf = (steps: EndingStep[]) => says(steps).map(s => s.text).join('\n');
/** 台本に出てくるイベント絵（同じ絵は1枚に数える） */
const cgsOf = (steps: EndingStep[]) => [...new Set(steps.flatMap(s => ('pic' in s && s.pic.kind === 'cg' ? [s.pic.image] : [])))];
const indexOf = (steps: EndingStep[], part: string) => steps.findIndex(s => s.kind === 'say' && s.text.includes(part));

// public/assets にある絵（読み込みはせず、名前だけ見る）
const present = new Set(Object.keys(import.meta.glob('../public/assets/*.{webp,png}')).map(k => k.replace('../public/assets/', '')));

describe('エンディングの絵', () => {
  it('台本に出てくる絵が全部ある（イベント絵は横長と縦長の2枚ずつ）', () => {
    const steps = [...normalEnding('x', MAIN_REGIONS), ...trueEnding('x'), ...abyssEvent('x')];
    for (const s of steps) {
      if (!('pic' in s)) continue;
      const files = s.pic.kind === 'cg' ? [`${s.pic.image}_wide.webp`, `${s.pic.image}_tall.webp`] : [s.pic.image];
      for (const f of files) expect(present.has(f), f).toBe(true);
    }
  });
});

describe('再発防止策', () => {
  it('倒したルートコーズ1体に1行ずつ、地域の順に並べる（倒していない地域の行は書かない）', () => {
    const lines = preventionLines(['agile', 'basic']);
    expect(lines.slice(0, 2).map(l => l.cause)).toEqual(['確認したつもり', 'ベロシティを上げろ']);
    expect(lines.some(l => l.cause === '計画は頭の中')).toBe(false);
  });

  it('最後の3行は「テストはあとで」にしない・住む人に聞く（どこにも渡れない橋）・悪いのはワタシ', () => {
    const lines = preventionLines(MAIN_REGIONS);
    expect(lines).toHaveLength(MAIN_REGIONS.length + 3);
    const [late, ask, me] = lines.slice(-3);
    expect(late.text).toContain('「テストはあとで」にしない');
    expect(late.cause).toBe('テストはあとでいっか');
    expect(ask.text).toContain('住む人に何が欲しいかを聞く');
    expect(ask.cause).toBe('どこにも渡れない橋');
    expect(me.struck).toBe('悪いのはバグ');
    expect(me.text).toBe('悪いのはワタシ');
  });

  it('どの地域のルートコーズにも、防ぐための1行がある', () => {
    const lines = preventionLines(REGIONS.map(r => r.genre));
    expect(lines).toHaveLength(REGIONS.length + 3);
    for (const l of lines) expect(l.text, l.cause).not.toBe('');
  });

  it('確かめるときは、最後のルートコーズに挑める地域（6つ）を倒したことにする', () => {
    expect(debugBosses([])).toEqual(MAIN_REGIONS);
    // ほかの地域も倒していれば、その行も出す
    expect(debugBosses(['ai'])).toEqual([...MAIN_REGIONS, 'ai']);
  });
});

describe('エンディング「再発防止策」', () => {
  const steps = normalEnding('テスト太郎', MAIN_REGIONS);

  it('ルートコーズが崩れたあとは、空の晴れた世界の中心の絵にする（バグの模様が残っていると「バグゼロ」と食い違う）', () => {
    const before = steps[indexOf(steps, '崩れていく')];
    const after = steps[indexOf(steps, 'バグゼロ')];
    expect(before.kind === 'say' && before.pic.image).toBe('bg_world_center.webp');
    expect(after.kind === 'say' && after.pic.image).toBe('bg_world_center_healed.webp');
  });

  it('イベント絵は1枚', () => {
    expect(cgsOf(steps)).toEqual(['ev_end_hill']);
  });

  it('「バグゼロ」を自慢したあと、どこにも渡れない橋を見て、「欠陥ゼロ」の落とし穴に気づく', () => {
    const brag = indexOf(steps, 'バグゼロ');
    const bridge = indexOf(steps, 'どこに渡るんだ');
    const pitfall = indexOf(steps, '「欠陥ゼロ」の落とし穴');
    expect(brag).toBeGreaterThanOrEqual(0);
    expect(bridge).toBeGreaterThan(brag);
    expect(pitfall).toBeGreaterThan(bridge);
    // 橋の声は町の人が言う
    expect(steps[bridge]).toMatchObject({ who: 'town' });
  });

  it('橋の話は、イベント絵（橋が描いてある）を出しているときにする', () => {
    const bridge = steps[indexOf(steps, 'どこに渡るんだ')];
    expect(bridge.kind === 'say' && bridge.pic).toEqual({ kind: 'cg', image: 'ev_end_hill' });
  });

  it('本心の顔は、イベント絵の場面で見せる', () => {
    const sincere = says(steps).filter(s => s.mood === 'sincere');
    expect(sincere.length).toBeGreaterThan(0);
    for (const s of sincere) expect(s.pic.kind, s.text).toBe('cg');
  });

  it('台詞にプレイヤーの名前が入る', () => {
    expect(textOf(steps)).toContain('ありがとう、テスト太郎');
    expect(textOf(steps)).not.toContain('{name}');
  });

  it('再発防止策の紙を出し、そのあとで「起きたあとの対策」だと気づく', () => {
    const doc = steps.findIndex(s => s.kind === 'doc');
    expect(doc).toBeGreaterThan(indexOf(steps, '「欠陥ゼロ」の落とし穴'));
    expect(indexOf(steps, '起きちゃったあと')).toBeGreaterThan(doc);
  });

  it('帰す機能はテストしていないオチから、カードを集める話につなげる', () => {
    const untested = indexOf(steps, 'まだ、テストしてないの');
    expect(untested).toBeGreaterThan(0);
    expect(indexOf(steps, 'カードを全部そろえて')).toBeGreaterThan(untested);
  });

  it('最後はギルドで、受付がデグレの話をする（クリアしたあとも依頼が出る理由）', () => {
    const last = says(steps).slice(-4);
    expect(last.some(s => s.who === 'clerk' && s.text.includes('おかえりなさい'))).toBe(true);
    expect(last.some(s => s.who === 'goddess' && s.text.includes('デグレ'))).toBe(true);
    for (const s of last) expect(s.pic.image).toBe('bg_guild.png');
  });

  it('イベント絵ではない場面（世界の中心・再発防止策・ギルド）で女神が話すときは、立ち絵を出す', () => {
    const bgLines = says(steps).filter(s => s.who === 'goddess' && s.pic.kind === 'bg');
    expect(bgLines.length).toBeGreaterThan(0);
    for (const s of bgLines) expect(s.stand, s.text).toBe(true);
    // イベント絵には女神が描いてあるので、立ち絵は重ねない
    for (const s of says(steps).filter(x => x.pic.kind === 'cg')) expect(s.stand, s.text).toBeUndefined();
  });

  it('女神の台詞には表情があり、ほかの話し手には無い', () => {
    for (const s of says(steps)) expect(!!s.mood, s.text).toBe(s.who === 'goddess');
  });
});

describe('真のエンディング「次の世界の設計書」', () => {
  const steps = trueEnding('テスト太郎');

  it('イベント絵は4枚、光るブック → 設計書 → 次の世界の一日目 → 元の世界の朝 の順', () => {
    expect(cgsOf(steps)).toEqual(['ev_true_book', 'ev_true_design', 'ev_true_dayone', 'ev_true_morning']);
  });

  it('イベント絵ではない場面で女神が話すときは、立ち絵を出す（イベント絵には重ねない）', () => {
    for (const s of says(steps).filter(x => x.who === 'goddess')) expect(!!s.stand, s.text).toBe(s.pic.kind === 'bg');
  });

  it('白い空間では、女神を全身の立ち絵で出す', () => {
    const inVoid = says(steps).filter(s => s.pic.image === 'bg_void.png' && s.who === 'goddess');
    expect(inVoid.length).toBeGreaterThan(0);
    for (const s of inVoid) expect(s.stand, s.text).toBe(true);
  });

  it('テストを後回しにしていた本当のわけ（こわかった）を、本心の顔で話す', () => {
    const s = says(steps).find(x => x.text.includes('こわかった'));
    expect(s?.mood).toBe('sincere');
  });

  it('設計書の2ページめで、どこにも渡れない橋の話を回収する', () => {
    expect(textOf(steps)).toContain('どこにも渡れない橋');
  });

  it('お願いに答える選択肢は2つで、どちらも引き受ける（女神の返しだけが変わる）', () => {
    const choice = steps.find(s => s.kind === 'choice');
    expect(choice?.kind).toBe('choice');
    if (choice?.kind !== 'choice') return;
    expect(choice.options.map(o => o.label)).toEqual(['もちろん', 'テストの計画から作るならね']);
    for (const o of choice.options) expect(o.reply[0]).not.toBe('');
  });

  it('スタッフロールは、答えたあと・次の世界の一日目の前に流す', () => {
    const choice = steps.findIndex(s => s.kind === 'choice');
    const roll = steps.findIndex(s => s.kind === 'credits');
    const dayone = steps.findIndex(s => 'pic' in s && s.pic.image === 'ev_true_dayone');
    expect(roll).toBeGreaterThan(choice);
    expect(dayone).toBeGreaterThan(roll);
  });

  it('元の世界の朝で、帰す機能をテストした話（エンディングのオチの回収）をして、「おわり」で終わる', () => {
    const morning = says(steps).filter(s => s.pic.image === 'ev_true_morning');
    expect(morning.some(s => s.text.includes('帰す機能、今度はちゃんとテストした'))).toBe(true);
    expect(morning.at(-1)?.text).toContain('まずは、テストの計画から');
    expect(steps.at(-1)?.kind).toBe('fin');
  });

  it('台詞にプレイヤーの名前が入る', () => {
    expect(textOf(steps)).toContain('テスト太郎');
    expect(textOf(steps)).not.toContain('{name}');
  });
});

describe('スタッフロール', () => {
  const roll = staffRoll('テスト太郎');
  const section = (head: string) => roll.find(s => s.head === head)?.lines ?? [];

  it('最後の欄は「テスト」で、プレイヤーの名前を出す', () => {
    const last = roll.at(-2);
    expect(last).toMatchObject({ head: 'テスト', lines: ['テスト太郎'], big: true });
    expect(roll.at(-1)?.lines).toEqual(['Thank you for playing!']);
  });

  it('制作は「まつ」', () => {
    expect(section('制作').join()).toContain('まつ');
  });

  it('ルートコーズは地域の順に全部出し、最後に「テストはあとでいっか」', () => {
    const lines = section('ルートコーズ');
    expect(lines).toEqual([...REGIONS.map(r => r.boss.name), FINAL_BOSS.name]);
  });

  it('バグの魔物は、全部の地域のクエストの敵を地域の順に出す', () => {
    expect(section('バグの魔物')).toEqual(REGIONS.flatMap(r => r.quests.map(q => q.name)));
    expect(section('バグの魔物')).toContain(regionOf('basic').quests[0].name);
  });

  it('音楽・効果音は、素材の作者を重ならないように全部出す（このゲームのオリジナルの曲は別の行）', () => {
    const authors = new Set([...Object.values(MUSIC), ...Object.values(SOUNDS)].map(a => a.author).filter(a => a !== 'このゲームのオリジナル'));
    const lines = section('音楽・効果音');
    for (const a of authors) expect(lines).toContain(a);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('問題の元にしたシラバスを書く', () => {
    expect(section('問題の元にしたもの').join()).toContain('シラバス');
  });
});
