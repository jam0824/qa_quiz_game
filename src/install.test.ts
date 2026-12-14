import { describe, it, expect } from 'vitest';
import { installHint } from './install';

const env = (o: Partial<Parameters<typeof installHint>[0]> = {}) => ({ standalone: false, touch: true, ios: false, canPrompt: false, installed: false, ...o });

describe('タイトルのホーム画面の案内', () => {
  it('ホーム画面から開いているとき（全画面）は出さない', () => {
    expect(installHint(env({ standalone: true }))).toBeNull();
    expect(installHint(env({ standalone: true, canPrompt: true }))).toBeNull();
  });

  it('この画面で追加し終えたら、ブラウザのタブに残っていても出さない', () => {
    expect(installHint(env({ installed: true }))).toBeNull();
  });

  it('PC（指で触る画面でない）では出さない', () => {
    expect(installHint(env({ touch: false }))).toBeNull();
    expect(installHint(env({ touch: false, canPrompt: true }))).toBeNull();
  });

  it('Android の Chrome などで追加の確認を出せるときは、1行とボタンを出す', () => {
    const h = installHint(env({ canPrompt: true }))!;
    expect(h.button).toBe(true);
    expect(h.text).toContain('全画面');
  });

  it('iPhone では、共有から追加する手順を1行で出す（ボタンは出せない）', () => {
    const h = installHint(env({ ios: true }))!;
    expect(h.button).toBe(false);
    expect(h.text).toContain('共有');
    expect(h.text).toContain('ホーム画面に追加');
  });

  it('確認を出せないほかのブラウザでは、メニューから追加する1行だけ', () => {
    const h = installHint(env())!;
    expect(h.button).toBe(false);
    expect(h.text).toContain('ホーム画面に追加');
  });

  it('どの文も1行に収まる短さ（317 幅で2行を超えない）', () => {
    for (const e of [env({ canPrompt: true }), env({ ios: true }), env()]) expect(installHint(e)!.text.length).toBeLessThanOrEqual(30);
  });
});
