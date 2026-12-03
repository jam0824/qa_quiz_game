// 画面の切り替えの演出：黒（ふつう）か白（白い空間・昇格・エンディング）の幕でフェードアウト → 入れ替え → フェードイン
// プレイテストのときは邪魔になるので、URL に ?fx=off を付けると切れる（次に開いたときも切れたまま。?fx=on で戻る）

export type Fade = 'black' | 'white' | 'none';

/** 白でフェードする画面 */
const WHITE_SCREENS = new Set(['void', 'void-world', 'rankup', 'ending']);

/** 前の画面から次の画面へ移るときの幕の色。同じ画面の描き直しはフェードしない */
export function fadeFor(prev: string | undefined, next: string): Fade {
  if (prev === next) return 'none';
  return WHITE_SCREENS.has(next) ? 'white' : 'black';
}

const KEY = 'qa-isekai-quest/fx';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** 演出を出すか。URL の ?fx=off / ?fx=on で切り替え、その設定を覚えておく */
export function fxSetting(search: string, store: Store): boolean {
  const v = new URLSearchParams(search).get('fx');
  if (v === 'off' || v === 'on') store.setItem(KEY, v);
  return store.getItem(KEY) !== 'off';
}

type Curtain = {
  dataset: Record<string, string | undefined>;
  classList: { add(c: string): void; remove(c: string): void };
};

/** 幕が閉じるまでと開くまでの時間（ミリ秒）。CSS の transition と合わせる */
export const FADE_OUT_MS = 220;
export const FADE_IN_MS = 280;

const sleepMs = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export function createTransition(
  curtain: Curtain,
  o: { enabled: () => boolean; sleep?: (ms: number) => Promise<void> },
) {
  const sleep = o.sleep ?? sleepMs;
  let queue = Promise.resolve();
  let running = 0;
  return {
    /** 切り替えの途中か（このあいだはボタンを受け付けない） */
    get busy() {
      return running > 0;
    },
    /** 幕を出して swap で中身を入れ替え、幕を下げる。演出が切れているか none なら、すぐ入れ替える */
    run(fade: Fade, swap: () => void): Promise<void> {
      if (fade === 'none' || !o.enabled()) {
        swap();
        return Promise.resolve();
      }
      running++;
      queue = queue.then(async () => {
        curtain.dataset.color = fade;
        curtain.classList.add('on');
        await sleep(FADE_OUT_MS);
        swap();
        curtain.classList.remove('on');
        await sleep(FADE_IN_MS);
        running--;
      });
      return queue;
    },
  };
}
