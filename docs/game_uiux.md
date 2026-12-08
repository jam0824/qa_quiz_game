# ゲームの UI/UX の一般知識（2026-12-08）

ゲームの UI/UX で一般に言われている原則と目安の数字を、指針・講演・研究の原文で確かめてまとめた。使い道は2つ。

- **開発**：画面や演出を作るとき・直すときの判断のよりどころにする（「2章〜6章」）
- **プレイテスト**：UI/UX の専門家役のペルソナに渡し、見る観点にする（「8章 チェック項目」）

このゲームに固有の比較（似たゲームとの見比べ）は [research_ui_games.md](research_ui_games.md)、見直しの記録は [usability.md](usability.md)、決めたことは [decisions.md](decisions.md) にある。

## 調べ方
- サブエージェント3つが web で調べた（UX の原則とプレイテストの方法／画面の決まりごととアクセシビリティ／演出の手ざわりと画面ごとの作り方）
- 数字は指針の原文を開いて確かめた。原文が開けず二次情報だけのものは「確かめられなかったこと」に分けた
- 単位：Apple の pt と Android の dp は、ブラウザではおおよそ CSS px と同じと見てよい（原文には無い。こちらの見立て）

## 1. 考え方の柱
- **ゲームの UX ＝ 遊びやすさ ＋ 夢中にさせる力**（Celia Hodent。Fortnite の UX を率いた人）
  - 遊びやすさ：操作に必ず反応を返す／意図どおりに見えて字が読める／似た形には同じ働き、違う働きには違う形（飾りが押せる物に見えると迷う）／一貫している／頭の負担と押す回数が少ない／まちがいを防ぎ、戻れる／色覚・字幕などに合わせられる
  - 夢中にさせる力：動機（上達の実感・自分で選べる・人とのつながり）、感情（さわり心地）、流れ（難しさの曲線、緊張と休みの波、はじめの導き）
- **人の頭の限界を前提に作る**：知覚は人によって違い、注意は少なく、記憶は抜ける。意味の無いことは19分で約6割、1日で約3割しか残らない（忘却曲線）。プレイヤーは見落としにも忘れたことにも自分では気づかないので、覚えさせず画面に出しておく
- **ゲームで特に効く原則**（HEP・Pinelle・Federoff・Nielsen の重なりから）
  1. 状態（点・残り・目標）がいつでも見える
  2. 反応が予測でき、一貫している（Pinelle がレビュー108本から集めた問題285件で最多の42件）
  3. 形が働きを表す
  4. 覚えさせない
  5. 飛ばせる・取り消せる（くり返し見る「遊べない場面」を飛ばせない問題は数は少ないが痛い）
  6. 説明書なしで始められる。最初の1手が明らかで、すぐ良い反応が返る
  7. 失敗の理由が分かり、同じ失敗で何度も罰しない
- 事務ソフト向けの原則（Nielsen の10原則）だけでは、ゲームの問題（操作・カメラ・テンポなど）を拾いきれない（Pinelle）

## 2. 押す・読む・見る（数字の目安）

### 押す場所
| 目安 | 数字 | 出典 |
| --- | --- | --- |
| 押せる範囲の目標 | 44×44px（WCAG 2.5.5 AAA、Apple の既定 44pt） | WCAG 2.2、Apple HIG |
| 押せる範囲の最低 | 24×24px。小さいときは、中心から直径24pxの円が隣とぶつからなければよい（WCAG 2.5.8 AA） | WCAG 2.2 |
| Android | 48×48dp（約9mm）、間隔8dp以上。見た目が小さくても押せる範囲を広げてよい | Android の公式ヘルプ |
| 間隔 | 縁のあるボタンで約12pt、縁の無いボタンで約24pt（Apple） | Apple HIG |
| 隅と端 | 中央より大きくする。必要な大きさは中央で約7mm、隅で約12mm | Hoober（1,333人の観察） |
| 一度に出す操作 | 5〜6個まで（Fortnite のスマホ向け指針） | Epic |

- 持ち方は、片手49%・もう一方の手で支える36%・両手15%（Hoober）。人は画面の中央をよく・速く・正確に押す
- 「親指の届く下のほうに置けば安全」は言い切れない（2013年の親指の範囲の図は、本人が2017年に誤りだったと書いている）。根拠があるのは「よく押す物は下半分から中央、端と隅は大きく」
- 震えによる二度押しを防ぐため、答えを受け付けたあと約0.5秒は次の入力を受けない（GAG の上級）

### 字
| 目安 | 数字 | 出典 |
| --- | --- | --- |
| 本文と UI の字 | 16px 以上。14px は例外の場面だけ、14px 未満は原則だめ | デジタル庁デザインシステム |
| iOS の本文 | 既定17pt、最小11pt。200%まで大きくできるように | Apple HIG |
| 行の高さ | 1.5 以上（日本語の行間は二分〜全角＝おおよそ 1.5〜2.0） | WCAG 1.4.12、デジタル庁、JLREQ |
| 1行の長さ | 日本語の横書きは40字まで。35字を超える行は行間を広めに | JLREQ、XAG 101 |
| そろえ方 | 文は中央そろえにしない | XAG 101 |
| 字幕 | 1行40字・2行まで。下敷き（不透明か半透明）に縁取りか影も足す | GAG |

- XAG（Xbox の指針）は字の大きさを、font-size でなく字の上端から下端までの高さで測る
- 背景の上の字は、縁取り・影・下敷きを付け、コントラストは背景のいちばん差の小さい場所で測る

### 色とコントラスト
| 目安 | 数字 | 出典 |
| --- | --- | --- |
| 字 | 4.5:1 以上。大きい字（約24px、太字なら約18.66px）は 3:1。四捨五入しない（4.499 は不合格） | WCAG 1.4.3 |
| ボタンの縁・選んだ状態・フォーカス | 3:1 以上 | WCAG 1.4.11 |
| 押せない要素の字 | 3:1。コントラストを上げる設定を作るなら全部 7:1 | XAG 102 |

- 色覚の特性は男性の約5〜8%（日本眼科医会は男子約5%・女子約0.2%）。赤と緑、青とオレンジが特に見分けにくい
- 正解・不正解・押せない状態を色だけで伝えない。形・印・文字のどれかを足す（灰色の無効ボタンにも鍵の印や「使えない」の文字）。音も合わせるとなおよい（XAG 103）
- 絵の中に字を焼き込まない（大きさや色を変えられなくなる。XAG 102）

### 画面の大きさ・表示領域
- 画面いっぱいの高さは 100vh でなく dvh／svh を使う（100vh はアドレスバーを数えず、下がはみ出す）。dvh は Chrome 108・Safari 15.4・Firefox 101 から
- 下に固定するボタンは `env(safe-area-inset-bottom)` を足す（`viewport-fit=cover` が無いと0のまま）
- WCAG 1.4.10 は「幅320pxで横スクロールさせない」（ゲーム本体は例外）。**このゲームの利用者の端末は約317px で、それより狭い**。317幅を基準に確かめる
- 画面の比率（16:10・19.5:9・4:3 など）を固定で決め打ちしない。いちばん小さい画面と大きい画面から先に確かめる（Apple）

### HUD と並び
- 今いるものだけを出す。状態（時間・点・順位）は上、操作は下に分ける（Fortnite：状態は上の中央か、たためるように）
- メニューや窓で、ほかの中身（特に点・順位・問題文）を隠さない。字幕はほかの UI と重ねない
- 字を大きくしたら横並びを縦に積み、字を切らない。スクロールは縦か横の一方向だけ
- メニューの階層は1〜2まで。いくつもの階層を通らずに遊び始められる（GAG の基本）

## 3. 反応とテンポ

### 反応の速さ（Nielsen）
| 時間 | 感じ方 | すること |
| --- | --- | --- |
| 0.1秒以内 | 自分が動かしたと感じる | 押した見た目をここで返す |
| 1秒以内 | 考えが途切れない | 正解・不正解はここまでに出す |
| 1〜10秒 | 待っていると感じる | 2〜10秒は動くしるしを出す |
| 10秒より長い | 注意がよそへ行く | 何%終わったかと、やめる手段を出す |

- 進んでいるしるしがあると、無いときの約3倍まで待ってくれる
- 反応が遅くて入力を取りこぼすのは、ゲームのよくある問題（Pinelle の分類で29件）

### UI の動きの長さ
- 単純な反応は約100ms、窓が出るなど大きな変化は200〜300ms。400ms はかなり遅く、500ms で重く感じる（NN/g）
- 消える動きは出る動きより短く（例：出る300ms・消える200〜250ms）。入る動きは減速のカーブ（イーズアウト）にすると待ちが短く感じる
- スマホは約300ms（入る225ms・消える195ms）、PC は150〜200ms（Material の旧版）
- **よく見る演出ほど短く控えめにする**

### くり返し見る演出
- 何十回も見る演出は、押せば飛ばせるようにし、0.1秒単位で詰める（学園アイドルマスター、CEDEC+KYUSHU 2026：約30秒の演出が押すと5〜6秒）
- 飛ばせるようにする前に、短い「押しても受けない時間」を置き、何が起きたかは必ず見せる
- 大きな達成は初回だけ飛ばせなくし、2回目からは飛ばせる。演出の強さを段階に分け、出る頻度と重さで使い分ける
- 数え上げは、押せば最後の状態まで進む

### 演出の手ざわり（ジュース）
- 押した操作に、入力より大きな反応（伸び縮み・動き・音）を返すと、同じルールでも手ざわりが良くなる（Jonasson と Purho「Juice it or lose it」）
- **やりすぎもだめ**：演出「なし」と「極端」がいちばん評価が低く、中〜高が良かった（Kao の研究、3018人。サーベイ論文での紹介）。粒や揺れが画面に満ちると、大事な情報が読めなくなる
- 演出は世界観と働きに合わせる。硬い物が弾む、ありえない所に土煙、のような合わない演出は没入を下げる（Folmer Kelly、GDC Europe 2014）

## 4. 画面ごとの作り方
- **行き止まりを作らない**：次に進むボタンの色を1つに決め、まだやっていない物に印を付ける。詰まりやすい画面には「強くなる」ための道を置く（プリンセスコネクト！Re:Dive、CEDEC 2018）
- **元の画面を見失わせない**：1つの働きに土台の画面は1枚。派生する物は上に重ねる窓で出す（同）
- **印（バッジ）は要るときだけ**：赤い印は確認が要るときだけ付け、開けば消える。ボタンを減らすより置き場所を正す（Clash of Clans の UI の作り直し）
- **会話の窓**：自分のペースで送れる（GAG の基本）。誰が話しているか目で分かる（中級）。語りや指示をもう一度見られる（上級）
- **結果・ランキング**：全体の順位は大半の人には上が遠く、やる気をそぐ。自分の上下、近い相手、期間で入れ替わる順位のほうが前に進んだ感じが出る
- **称号・実績**：出来の良さを測るもの（星の数など）は「自分はできる」という感覚を育てる。出しすぎると内からのやる気を削る。失敗した人をくじく名前は付けない
- **共有の絵**：答えを伏せたまま「どう戦ったか」を伝える（Wordle の色のマス）。共有を押しつけない
- **結果の画面**：いちばん大事な数字（勝ち負け・点・順位）をいちばん大きく。大きく見せる物は2つまで。次にやること（もう一度・次へ・共有）の主ボタンをはっきり1つ

## 5. クイズゲームの UI
- 手ざわりは「1問を解く1周」の中で作り込む。魔法使いと黒猫のウィズは、クイズバトル1周ぶんを作ってはレビューし、工数の約7割をそこに使った。不正解でも、答えたあとに正解が分かる
- 制限時間は外せる・延ばせる遊び方を用意し、速さより正確さで遊べる道も残す（Kahoot! は1問ずつタイマーを外したり延ばしたりでき、全員に同じ時間を与える遊び方もある）
- 時間制限のアクセシビリティ：WCAG 2.2.1 は「切れる・10倍まで延ばせる・切れる前に知らせて延ばせる」のどれかを求めるが、延ばすと課題が成り立たないなら例外。XAG 116 も中心の仕組みの時間制限は対象外とし、**会話や説明の文は押して進める形（または10倍まで延ばせる）**にするよう求めている

## 6. 見た目の一貫性と、動き・点滅の安全
- **部品を先に決める**：主のボタン（いちばん押してほしい物）の色を1つに決め、取り消しは控えめに。ボタンの大きさ・字の大きさと色を型にする。ただし型にこだわって伝わらなくなるなら例外を作る（アイドルマスター シンデレラガールズ スターライトステージ）
- **優先度で目を導く**：明暗・彩度・形の差と、動く物で視線を導く（ヘブンバーンズレッド）。整列・くり返し・コントラストを守り、真っ白・真っ黒は避ける（星のカービィ）。色数を絞り、太すぎる書体は画面を重くする（シノアリス）。進む色と警告の色は全画面でそろえる。日本のゲームは情報を詰め込みがち（バンダイナムコオンライン）
- **字の大きさは3段階まで**。少しぼかして見て、目が行く先がねらいどおりか確かめる（ぼかすテスト。NN/g）
- **世界の中の表示と、画面の上の表示**は情報の種類で使い分ける（FPS の実験では、弾数は世界の中、体力は画面の上のほうが成績が良かった。二次情報）
- **点滅**：1秒に3回まで（WCAG 2.3.1）。点滅する面積は画面の約20〜25%未満。赤の点滅と縞模様はさらに厳しい（XAG 118）
- **動き**：操作で起きる動きは止められるようにし、`prefers-reduced-motion` に従う（WCAG 2.3.3）。揺れ・拡大・移動はフェードに置き換える（Apple）。動く背景・点滅・揺れは切れるように（XAG 117）
- **読み上げ**：絵文字をアイコンの代わりに使うと、読み上げで意味が変わる（XAG 103）

## 7. プレイテストのやり方と、指摘の重さ
- **観察**：手を貸さずに見る。聞くときは誘導しない（「いま何が起きてる？」）。考えを声に出してもらう。5人前後で大事な問題はだいたい出る
- **RITE**（Microsoft、Age of Empires II）：原因と直し方が明らかな問題は、1人で見つけても次の人までに直し、次の人で直ったか確かめる。用語の揺れは1回では直らず、直し直しが要った
- **重さの付け方**：頻度・影響・同じ人がくり返し当たるか、の3つで決める（Nielsen）。Bromley は「低から始め、進むのに必須か／乗り越えにくいか／くり返すか、に当てはまるごとに1段上げる」。行き詰まってよい時間は先に決めておく（30秒なら許せても30分はだめ）
  - このゲームの高・中・低の基準は [decisions.md](decisions.md) の「プレイテスト」にある（高＝先へ進めない・答えが一つに決まらない・画面が崩れて読めない・ねらった遊びが成り立たない）
- **エージェントのペルソナに任せられること・任せきれないこと**：原則を見ながら遊ぶ評価は、一般的な問題（崩れ・重なり・状態が見えない・一貫しない）を見つけるのに向く。**用語の揺れ・退屈さ・テンポは、実際に人が遊ぶのを見ないと出にくい**（HEP と、初心者向けの原則 GAP の比べ）。ペルソナのテストで出なかったからといって、無いとは言えない
- **チュートリアルの効き目**（4.5万人超で8通りを比べた実験）：効いたのはいちばん複雑なゲームだけ（遊んだ時間が最大+29%）。場面に合わせて出す説明は、最初にまとめて読ませる説明より、遊んだ時間+16%・進み具合+40%。操作を強制してほかを押せなくするやり方に得は無かった。**試して分かる仕組みなら、人は文より試して覚える**

## 8. チェック項目（UI/UX の専門家のペルソナに渡す）
### 数字で測るもの
大きさは 317×625（利用者の端末）・360×640・390×660・1280×720 で測る。スマホの大きさは、アドレスバーを除いた表示領域の大きさ。
1. 選択肢・並べ替え・閉じるボタンの押せる範囲が 44×44px 以上（少なくとも 24px と円の条件）。隅と端のボタンは中央より大きい
2. 隣り合うボタンの間が 8px 以上（縁の無いボタンは 24px くらい）
3. 問題文・選択肢・会話の窓の字が 16px 以上、注など補助の字も 14px 以上。称号の札や席の名前など「見せたい字」が読める大きさか
4. 何行もある文の行の高さが 1.5 以上、1行が40字以内
5. 字と背景のコントラストが 4.5:1 以上（大きい字は 3:1）。背景のいちばん差の小さい所で測る。ボタンの縁と選んだ状態は 3:1 以上
6. 横スクロール・字のはみ出し・切れ・重なりが 0（特に、点・順位・問題文・ボタンが、札や吹き出しや窓に隠れていないか）
7. 下に固定した物が `safe-area-inset-bottom` のぶん上がり、`100vh` を使った箇所が無い
8. 押してから 0.1 秒以内に押した見た目、1 秒以内に正解・不正解が出る
9. UI の動きが 500ms を超えない。何度も見る演出が長すぎず、押せば飛ばせる・最後の状態まで進む
10. 点滅が1秒に3回まで、または点滅する面積が画面の20%未満。`prefers-reduced-motion`（このゲームでは `?fx=off` も）で揺れ・拡大・移動が止まる
11. 答えを押してから 0.5 秒以内の二度押しで、別の答えが選ばれない

### 見て判断するもの
12. 初めての人が、最初の1問でどこを押せばいいか迷わない
13. 正解・不正解・押せない状態が、色を抜いた白黒の画面写真でも見分けられる（印か文字がある）
14. 正解 → 攻撃 → HP の減り → 次の問題、の因果が順に見える。数値の変化が見える
15. HP・残りの問題・制限時間・順位を、覚えておかなくても今の画面で見られる
16. 押せる物と飾りの見た目が分かれている。似た見た目のボタンが違う働きをしていない。主・副・無効のボタンの色と形が全画面でそろっている
17. 同じ物を画面ごとに別の言葉で呼んでいない
18. 結果の画面で、いちばん大事な数字がいちばん大きく、大きく見せる物が2つまで。次にやることの主ボタンが1つはっきりある
19. 挑戦料・やり直しなど取り返しのつかない操作に、確かめか取り消しがある
20. 説明文が戦いの最中に出ていない。新しい仕組みは使う直前に1つずつ教え、あとから見返せる
21. 会話の窓を自分のペースで送れて、話している人が分かり、読み返せる。2回目からの会話は飛ばせる
22. 負けたとき理由が分かり、すぐ挑み直せる。同じ失敗で何度も罰されない
23. 揺れ・光・実況の吹き出しが、問題文や選択肢を読む邪魔をしていない。演出が世界観に合っている
24. 称号・順位の見せ方が、出来を認めるものになっている。出しすぎてありがたみが薄れていない。下位の人がくじけない
25. 共有の絵が、答えのネタバレなしで「どう戦ったか・何がすごいか」を伝えている
26. 画面の文が、9章の「避ける型」（打ち消しの念押し・聞かれていない決まり・分かっていることの突きつけ・言い直し）に当たっていない

### 報告の書き方
- 指摘ごとに、起きた画面・大きさ・再現の手順・スクリーンショットのパス・測った値（px・秒・比）を書く
- どこで何秒止まったか、助けが要ったか、同じことをくり返したかを書く（重さを付ける材料になる）

## 9. 画面の文の書き方（AIが書きがちな癖を避ける。2026-12-08）
画面の注・ボタン・案内・台詞に、聞かれていない決まりや打ち消し（「HPは減らない」「7問正解した時点で合格」「キミの名前はまだ刻まれていない」）を足して、全部を説明しようとする文が多かった（ユーザーの指摘）。AI の文の癖として英語でも日本語でも名前がついていて、UI の文の指針もはっきり止めている書き方なので、ここにまとめる。
見直しの目的は「AIっぽさを消す」ではなく「要らない語を消す」に置く（AIらしさの印は証拠にならず、人が「AIらしい」と感じた点のうち実測と合ったのは読点の多さだけだった研究もある）。

### 避ける型
| 型 | 悪い例 → 直した例 | なぜ避けるか |
| --- | --- | --- |
| 否定の対比（XではなくY・XだけでなくY） | 「ただのクイズではない。冒険だ」→ 言わない | 誰も思っていない誤解を作ってから打ち消す。中身が増えない |
| 念押しの否定・安心させる注 | 「HPは減らない」「倒れはしない」→ 書かない | オンのときの働きだけ書けば、逆は読み手が察する（Apple HIG）。肯定形で書く（Material） |
| 聞かれていない決まりまで全部書く | 「7問正解した時点で合格。HPは減らない」→「合格 7問正解」 | 場面と関係ない説明は飛ばされ、覚える負担になる（NN/g）。例外はそれが起きる場面で1行 |
| 分かっていることを突きつける | 「キミの名前はまだ刻まれていない」→ 何も書かない | 見れば分かる。できていないことを責めて聞こえる |
| ほかと同じ決まりを言い直す | 「ボスを倒すと栞」（ボスで集め物がもらえるのは前から同じ）→ 書かない | 知っていることを読ませる |
| 言い換えて繰り返す・最後にまとめる | 「正解で攻撃。つまり、正しく答えると敵にダメージ」→「正解で攻撃」 | 同じことを2回読ませる |
| 前置き・クッション | 「ここで大事なことを教えるね。この画面では…」→ 本題から | 要点までが遠い |
| ぼかし | 「役立つ可能性があります」→「正解ごとに攻撃+1」 | 数字か言い切りにできるなら、そうする |
| 3つ並べ・大きな言葉 | 「知識と勇気とひらめきが試される！」→ 言わない | 深そうに見えるだけで中身がない |
| 型どおりの褒め言葉・決まり文句の締め | 毎回の「素晴らしい！」「これからも一緒に頑張ろうね！」→ 何が良かったかを言うか、消す | 読んでも何も増えない。迎合に聞こえる |
| 回りくどい語尾 | 「挑戦することができます」→「挑戦できる」 | 公用文の指針にそのまま例がある |
| 記号・書式に頼る | 「ボス戦——ここが正念場！」→「ボス戦。ここが正念場！」 | ダッシュ・コロン・太字・絵文字の多用は読みにくい |
| 台詞の長さと語尾がそろいすぎる | 同じ長さ・同じ「〜だよ！」が続く → ばらす | キャラが機械的に聞こえる（AIの文は文の長さのばらつきが小さい、と測った研究がある） |

- ゲームの文は「なぜプレイヤーがこれを知る必要があるか」を1つずつ問う。関係のない説明が多いと、プレイヤーは文を読まなくなる（Pillars of Eternity の作成画面の分析）
- 文の優先は、明快さ → 簡潔さ → キャラらしさの順（NN/g の 3Cs）。キャラらしさは前の2つを邪魔しない範囲で
- AI が長く書きがちな理由：学習の報酬が長い答えをひいきしている（長さだけを報酬にしても伸びの大半が再現できた研究がある）。AI に書かせた文は、とくに上の型を探して削る

### 書いたあとの見直し
1. 「〜ではない」「〜しない」を消しても意味が通るなら消す
2. 「XではなくY」は、プレイヤーが本当に X と思い込む場面だけで使う
3. この1行がないと、プレイヤーはどこで困るのか言えるか（言えなければ消す）
4. 例外や細かい決まりは、それが起きる場面まで後回しにする
5. 見れば分かること・前から同じ決まりを書いていないか
6. 同じことを言い換えて2回書いていないか（「つまり」「要するに」を探す）
7. 前置き（「説明するね」「大事なのは」）を消して、本題から始める
8. 「可能性」「かもしれない」を、数字か言い切りに直せないか
9. 3つ並べが、本当に3つ要るか
10. 褒め言葉は何が良かったかを言っているか。毎回同じになっていないか
11. 締めの決まり文句を消す
12. ボタンは短い動詞（「挑む」「やめる」）
13. 「することができる」は「できる」に
14. 隣り合う台詞の長さと語尾がそろいすぎていないか、声に出して読む
15. スマホの幅で読んで、1つの画面に決まりを2つ以上詰めていないか

### 出典（9章）
- Wikipedia: Signs of AI writing（Negative parallelisms・Rule of three・Section summaries・Style）：https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
- Apple HIG（Writing）：https://developer.apple.com/design/human-interface-guidelines/writing
- Material（文言の指針の codelab）：https://codelabs.developers.google.com/codelabs/material-communication-guidance?hl=ja
- 公用文作成の考え方（文化審議会）：https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/93731901_01.pdf
- NN/g：https://www.nngroup.com/articles/onboarding-tutorials/ 、https://www.nngroup.com/articles/3-cs-microcopy/
- 長さと報酬の研究：https://arxiv.org/abs/2310.03716
- AI生成文からみた「自然な日本語」についての研究（大西夢、広島大学）：https://home.hiroshima-u.ac.jp/jshira/papers/AI生成文からみた「自然な日本語」についての研究（大西夢）.pdf
- President Online：https://president.jp/articles/-/122588 、https://president.jp/articles/-/119779
- OpenAI（GPT-4o の迎合の取り消し）：https://openai.com/index/sycophancy-in-gpt-4o/
- Games have too many words：https://gamedeveloper.com/design/games-have-too-many-words-a-case-study-
- GDevelop（チュートリアル）：https://gdevelop.io/blog/improve-game-tutorials
- 確かめられなかったこと：「〜となっております」「体言止めの連続」「漢字の多さ」を AI の癖とする情報源は無かった（体言止めは、むしろ人間らしい点として挙がっていた）。Material 3 本体・Apple のページは codelab と公式データで代わりに確かめた。ダッシュの頻度の測定、「説明しすぎは見下された感じを与える」、「ページの2割ほどしか読まれない」は二次情報だけ

## 確かめられなかったこと
- PLAY（Desurvire と Wiberg、2009）：1ページ目しか読めず、「50項目」などは二次情報だけ
- Hodent の柱のうち「柔軟さ」と「最小の手間」：2014年のスライドには説明が無く、2019年ごろのブログで確かめた
- Kao の研究（ジュースの量）：原文が開けず、サーベイ論文での紹介だけ
- 「Juice it or lose it」の講演の動画、Swink『Game Feel』、Nijman「The Art of Screenshake」、桜井氏のヒットストップの回：原文を見ていない
- Material 3 のサイト、Apple HIG のページ本体：中身が取れず、Google のヘルプ・Android 公式・Apple の公式データで数字を確かめた
- Game UI Database、Kahoot! の得点の説明：開けなかった
- QMA・Trivia Crack の UI の講演、任天堂本体の CEDEC の UI の講演、会話の既読とログについてのまとまった記事：見つからなかった
- 世界の中の表示の実験（Peacocke ら、2018）：検索結果で見ただけ
- 一度に覚えておける数（Cowan の約4個）：原文を見ていない

## 出典
- Hodent：https://celiahodent.com/understanding-the-success-of-fortnite-ux/ 、https://interaction19.ixda.org/download/talk-the-ux-of-fortnite-celia-hodent.pdf 、https://archive.org/stream/GDCEU2014Hodent/GDCEU2014-Hodent_djvu.txt
- HEP（2004）：https://hci.rwth-aachen.de/materials/conferences/CHI2004/2p1509.pdf
- Pinelle ら（2008）：https://web.archive.org/web/2015id_/https://course.ccs.neu.edu/is4300f15/ssl/pinelle-chi08.pdf
- Federoff（2002）：https://ocw.metu.edu.tr/pluginfile.php/2510/mod_resource/content/0/ceit706_2/10/MelissaFederoff_Heuiristics.pdf
- GAP：https://userbehavioristics.squarespace.com/s/MasterOfTheGame-4-08ACMCHI-Desurvire.pdf
- チュートリアルの実験：https://grail.cs.washington.edu/projects/game-abtesting/chi2012/chi2012.pdf
- NN/g：https://www.nngroup.com/articles/ten-usability-heuristics/ 、https://www.nngroup.com/articles/response-times-3-important-limits/ 、https://www.nngroup.com/articles/progress-indicators/ 、https://www.nngroup.com/articles/animation-duration/ 、https://www.nngroup.com/articles/visual-hierarchy-ux-definition/ 、https://www.nngroup.com/articles/working-memory-external-memory/ 、https://www.nngroup.com/articles/thinking-aloud-the-1-usability-tool/ 、https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/
- RITE：https://jpattonassociates.com/wp-content/uploads/2015/04/rite_method.pdf
- 重さの付け方（Bromley）：https://gamesuserresearch.com/how-to-prioritise-playtest-issues-and-player-feedback/
- WCAG 2.2：https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html 、https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html 、https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html 、https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html 、https://www.w3.org/WAI/WCAG22/Understanding/reflow.html 、https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html 、https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html 、https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
- Xbox Accessibility Guidelines：https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101 （102・103・116・117・118 も同じ場所）
- Game Accessibility Guidelines：https://gameaccessibilityguidelines.com/full-list/
- AbleGamers APX：https://accessible.games/accessible-player-experiences/
- Apple HIG：https://developer.apple.com/design/human-interface-guidelines/accessibility 、https://developer.apple.com/design/human-interface-guidelines/layout 、https://developer.apple.com/design/human-interface-guidelines/designing-for-games
- Android：https://support.google.com/accessibility/android/answer/7101858 、https://developer.android.com/guide/topics/ui/accessibility/apps
- Fortnite のスマホ向け指針：https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite
- Hoober：https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php 、https://www.uxmatters.com/mt/archives/2017/03/design-for-fingers-touch-and-people-part-1.php
- デジタル庁デザインシステム：https://design.digital.go.jp/dads/foundations/typography/
- JLREQ：https://www.w3.org/TR/jlreq/
- 日本眼科医会（色覚）：https://www.gankaikai.or.jp/info/20131024_colorvision.pdf
- 表示領域：https://web.dev/blog/viewport-units 、https://developer.mozilla.org/en-US/docs/Web/CSS/env
- ジュース：https://www.gamedeveloper.com/design/video-is-your-game-juicy-enough- 、https://ar5iv.labs.arxiv.org/html/2011.09201 、https://gdcvault.com/play/1020861/Don-t-Juice-It-or
- Material（旧版）：https://m1.material.io/motion/duration-easing.html
- 学園アイドルマスター（CEDEC+KYUSHU 2026）：https://gamebiz.jp/news/435698
- プリンセスコネクト！Re:Dive（CEDEC 2018）：https://gamebiz.jp/news/218678
- Clash of Clans：https://supercell.com/en/games/clashofclans/ja/blog/news/クラッシュ-オブ-クラン-の-ui-を-刷新
- ランキング：https://www.gamedeveloper.com/design/data-visualization-in-games-leaderboards
- 実績：https://www.gamedeveloper.com/design/the-cake-is-not-a-lie-how-to-design-effective-achievements
- Wordle：https://www.gamedeveloper.com/marketing/josh-wardle-reflects-on-the-the-unconventional-road-to-wordle-s-success
- 魔法使いと黒猫のウィズ：https://www.4gamer.net/games/206/G020690/20130604082/index_2.html
- Kahoot!：https://kahoot.com/accessibility/
- スターライトステージ：https://gamebiz.jp/news/168065
- ヘブンバーンズレッド：https://www.famitsu.com/news/202208/27273673.html
- 星のカービィ：https://game.watch.impress.co.jp/docs/news/1274887.html
- シノアリス：https://gamebiz.jp/news/219154
- バンダイナムコオンライン：https://cgworld.jp/interview/202002-uiuxbandai.html
