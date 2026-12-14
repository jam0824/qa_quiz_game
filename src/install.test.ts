import { describe, it, expect } from 'vitest';
import { installHint, installSteps } from './install';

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

  it('Android の Chrome などで追加の確認を出せるときは、1行とボタンを出す（押せば済むので手順の窓は要らない）', () => {
    const h = installHint(env({ canPrompt: true }))!;
    expect(h.button).toBe(true);
    expect(h.howto).toBe(false);
    expect(h.text).toContain('全画面');
  });

  it('iPhone や、確認を出せないブラウザでは、1行を押すと手順の窓を出す（ボタンは出せない）', () => {
    for (const e of [env({ ios: true }), env()]) {
      const h = installHint(e)!;
      expect(h.button).toBe(false);
      expect(h.howto).toBe(true);
      expect(h.text).toContain('全画面');
    }
  });

  it('どの文も1行に収まる短さ（317 幅で2行を超えない）', () => {
    for (const e of [env({ canPrompt: true }), env({ ios: true }), env()]) expect(installHint(e)!.text.length).toBeLessThanOrEqual(30);
  });
});

describe('ホーム画面に追加する手順', () => {
  it('iPhone は、Safari の共有から「ホーム画面に追加」を選ぶ手順と、記録が Safari と別になること', () => {
    const s = installSteps(true);
    expect(s.steps.length).toBeGreaterThanOrEqual(2);
    expect(s.steps.length).toBeLessThanOrEqual(3);
    expect(s.steps.join('')).toContain('共有');
    expect(s.steps.join('')).toContain('ホーム画面に追加');
    expect(s.note).toContain('記録');
  });

  it('ほかは、ブラウザのメニューから「ホーム画面に追加」か「アプリをインストール」（版で名前が変わる）を選ぶ手順', () => {
    const s = installSteps(false);
    expect(s.steps.length).toBeGreaterThanOrEqual(2);
    expect(s.steps.length).toBeLessThanOrEqual(3);
    expect(s.steps.join('')).toContain('ホーム画面に追加');
    expect(s.steps.join('')).toContain('アプリをインストール');
  });

  it('手順の1つは、スマホの窓で2行までの長さ', () => {
    for (const ios of [true, false]) for (const step of installSteps(ios).steps) expect(step.length, step).toBeLessThanOrEqual(40);
  });
});
