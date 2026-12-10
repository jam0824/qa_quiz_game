import { describe, it, expect } from 'vitest';
import { nextPress, type Press } from './tapGuard';

const at = (t: number, x: number, y: number, key: string): Press => ({ t, x, y, key });

describe('二度押しの止め（同じ場所に出てきた別のボタンに、二度目の押しが当たらないように）', () => {
  it('0.5秒以内に、ほぼ同じ場所の別のボタンを押したら止める（「次の問題へ」のすぐあとに出た「攻める」など）', () => {
    const first = nextPress(null, at(0, 100, 600, 'next'));
    expect(first.stray).toBe(false);
    expect(nextPress(first.last, at(250, 104, 598, 'tactic')).stray).toBe(true);
  });

  it('同じボタンをもう一度押すのは止めない（台詞の ▼ を続けて送る・同じカードを押し直す）', () => {
    const first = nextPress(null, at(0, 100, 600, 'next'));
    expect(nextPress(first.last, at(200, 100, 600, 'next')).stray).toBe(false);
  });

  it('離れた場所のボタンは止めない（売ったすぐあとに、別のカードを選ぶ）', () => {
    const first = nextPress(null, at(0, 100, 600, 'sell'));
    expect(nextPress(first.last, at(150, 220, 300, 'sel')).stray).toBe(false);
  });

  it('0.5秒たてば止めない（見てから押した）', () => {
    const first = nextPress(null, at(0, 100, 600, 'next'));
    expect(nextPress(first.last, at(520, 100, 600, 'tactic')).stray).toBe(false);
  });

  it('連打が続くあいだは、止めを延ばす（5回目・6回目の押しが、出てきた扉に当たった）', () => {
    let p = nextPress(null, at(0, 100, 600, 'reward'));
    for (let t = 120; t <= 720; t += 120) {
      p = nextPress(p.last, at(t, 100, 600, t < 300 ? '' : 'door'));
      expect(p.stray).toBe(true);
    }
    // 手を止めて0.5秒たてば押せる
    expect(nextPress(p.last, at(1300, 100, 600, 'door')).stray).toBe(false);
  });
});
