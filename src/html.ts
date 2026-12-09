// HTML を文字列で組み立てるときの、いちばん下の道具（どの画面からも使う。ほかのファイルを読まない）

/** public/assets の中のファイルの URL（GitHub Pages のサブパスでも動くよう、BASE_URL から数える） */
export const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

/** HTML に埋めこむ文字の置き換え（遊ぶ人が入れた名前・問題文など、タグとして読まれては困る文に使う） */
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
