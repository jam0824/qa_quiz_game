// 古いページで記録を上書きしない：記録はメモリに持って書き出すので、古いままのページが動くと、新しい記録を古い中身で上書きする。
// ブラウザの「戻る」でページがそのまま戻ってきたとき（bfcache）と、ほかのタブが記録を書きかえたときは、読み込み直して最新の記録から始める。
// 42回目のプレイテストで、「戻る」で戻ったページから出発すると、お金・貢献度・持ち物・連戦の途中・手配書が巻き戻り、勝ち済みの手配書をもう一度取れた
const STATE_KEYS = new Set(['qa-isekai-quest/save', 'qa-isekai-quest/journey', 'qa-isekai-quest/arena-match']);

/** 遊びの状態を持つ置き場か（記録・連戦などの途中・大会の途中）。null は全部消されたとき */
export const isGameStateKey = (key: string | null) => key === null || STATE_KEYS.has(key);

type Target = { addEventListener(type: string, fn: (e: Event) => void): void };

/**
 * 古いページだと分かったか。分かったら、読み込み直しが終わるまで記録・途中・大会の途中を書かない。
 * 読み込み直しはすぐには移らず、そのあいだに戻ってきたページの戦いの時計が時間切れを判定して、
 * 新しい途中を古い中身で上書きした（終わった連戦が生き返り、同じ敵の賞金をもう一度取れた。43回目のプレイテスト）
 */
let frozen = false;
export const writesFrozen = () => frozen;

/** 記録が古くなったら、書くのを止めて reload を呼ぶ見張りを付ける */
export function watchStale(w: Target, reload: () => void) {
  const stale = () => {
    frozen = true;
    reload();
  };
  w.addEventListener('storage', e => {
    if (isGameStateKey((e as StorageEvent).key)) stale();
  });
  w.addEventListener('pageshow', e => {
    if ((e as PageTransitionEvent).persisted) stale();
  });
}
