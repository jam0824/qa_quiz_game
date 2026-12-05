# 似たゲームの UI と比べた見直し（2026-12-05〜06）

「企業のゲーム並みの UI にしたい」という依頼で、似たゲームの画面の作りを調べ、このゲームと比べて差を埋めた。
決めたことは [decisions.md](decisions.md) の「見た目」の「似たゲームと見比べて直したこと」にある。

## 調べ方
- サブエージェント2つが web で調べた。1つはクイズで戦う画面、もう1つは戦い以外の画面（ホーム・地図・図鑑・店・会話）
- 戦闘の画面：魔法使いと黒猫のウィズとクイズマジックアカデミーは、2012〜2013年の画面写真を見た。ほかの作品は記事と公式の説明の文だけで確かめた
- 戦い以外の画面：画面写真は1枚も見られなかった（画像を読めない道具と、Game UI Database が開けなかったため）。並びや見た目の根拠は、開発者の講演の記事・公式の説明・wiki の文
- 比べる相手のこのゲームの画面は、スマホ 317×625（ユーザーの端末）と PC 1280×720 で自分で開いて見た

## 調べた作品
| 画面 | 作品 |
| --- | --- |
| クイズで戦う画面 | 魔法使いと黒猫のウィズ、クイズマジックアカデミー、Prodigy Math Game、Trivia Crack、QuizUp、Duolingo、Kahoot! |
| ホーム・メニュー | ウマ娘、プリンセスコネクト！Re:Dive、ヘブンバーンズレッド、八月のシンデレラナイン、ポケポケ、モンスターハンター |
| 地図・クエスト選び | Slay the Spire、オクトパストラベラー、ドラゴンクエストウォーク、モンスターハンターライズ |
| 図鑑・記録 | ポケポケ、ハースストーン、モンスターハンターワールド（ギルドカード） |
| 字と部品 | スプラトゥーン、プリコネR、ペルソナ5、星のカービィ、Xbox のアクセシビリティの指針 |

## 比べた結果
「前から」は、この見直しの前からこのゲームにあったもの。

### クイズで戦う画面
| 市販のゲームのやり方 | 手本 | このゲーム |
| --- | --- | --- |
| 画面の下半分を、作戦を選ぶ→問題と選択肢→解説と、段階ごとに入れ替える | ウィズ | 前から |
| 選択肢は全幅で縦に積み、番号を付ける。PC はキーで選べる | ウィズ、Kahoot! | 前から（番号の札、1〜4 のキー） |
| 大きな「正解」の文字のあと、下の窓に正解と解説を出し、自分で「次へ」を押すまで進まない | ウィズ、QMA、Duolingo | 前から |
| 並べ替えは押すだけで答えられ、空き枠が埋まり、使った選択肢は灰色になり、戻せる | ウィズ、QMA | 前から（「1つ戻す」） |
| ダメージの数字と連続正解の札 | ウィズ、QMA、Kahoot! | 前から |
| 結果は数を数え上げて、報酬を目立たせる | Duolingo、ウィズ、QuizUp | **今回**（項目の絵・順に出す・増えた分を数え上げる） |
| 見出しと本文で書体を分ける | Duolingo、スプラトゥーン | **今回** |
| 残り時間を、問題のすぐ下に細いバーと数字で出す | ウィズ、QMA | まだ（左上の丸） |
| 作戦の効果を、答える前に HP バーの上で見せる | ウィズの光の線、Kahoot! の「自信あり」 | まだ（作戦の札に字で書いている） |
| 敵の予告を HP バーと同じ行に置く | ウィズの TURN 表示 | 一部（HP バーの下の帯） |

### 戦い以外の画面
| 市販のゲームのやり方 | 手本 | このゲーム |
| --- | --- | --- |
| 次にやることを1つだけ目立たせる | プリコネR、ヘブバン、ウマ娘 | 前から（「クエストへ」がいちばん大きい） |
| 新しく手に入れたものに印を付け、見たら消す | ハースストーン、モンハンワールド | **今回**（図鑑の NEW） |
| 図鑑に集めた数と空き枠を出す | ポケポケ、ハースストーン | 前から（7 / 118、??? の枠） |
| 図鑑の絞り込み（持っている・いない・新着）と、色だけに頼らないレア度の記号 | ポケポケ、ハースストーン | まだ（レア度は枠の色、詳しい窓に ★） |
| 基本の画面に窓を重ねて、元の画面を見失わない | プリコネR | 前から（情報屋クロウの窓など） |
| 動きは短く、飛ばせて、端末の「動きを減らす」設定に従う | ヘブバン、DiGRA の研究 | 前から。**今回**のタイトル・結果・NEW の動きも従う |
| 見出し用と本文用で書体を分け、画像の上の字は縁取る | スプラトゥーン、Xbox の指針 | **今回**（書体）、前から（縁取り） |
| 地図に道・ボス・開く条件を出す | Slay the Spire、オクトパストラベラー | 前から（地図の札・鍵・霧） |
| 話は飛ばせるようにする | ドラクエウォークへの要望 | **今回**（オープニングの「スキップ」） |
| 店の行に持っている数・買えない理由・買ったあとの残りを出す | Slay the Spire、ハースストーン | 一部（持ち枠 5/8、買えないボタンは押せない） |
| ギルドカードを頁に分ける | モンハンワールド | まだ（1枚をスクロール） |

## 今回直したこと
1. タイトル：名前を「クイズ異世界テスト無双」にし、3行のロゴと女神の立ち絵を Codex CLI で描いた
2. 書体：見出し・ボタン・数字を丸ゴシックの太字にした。行の高さが変わってボタンが高くなったので、行の高さを決めて前の高さに戻した
3. 音のボタン：スピーカーの絵だけの丸いボタンにした。ギルドの名札では、名前の行の高さに合わせて小さくした（スマホで 44px の丸が大きすぎたため。押せる範囲は 44px のまま）
4. 結果の表：行の頭に項目の絵（Codex CLI で5つ描いた。賞金は金貨を使い回す）を置き、値を右にそろえ、点線で区切った。行は上から順に出て、「+ 60」のような増えた分は 0 から数え上げる
   - PC の連戦の結果は、前から表の上下が少し切れていた（要る高さ 164px に対して 132px）。横長の画面では表を2列にして収めた。7行のときは行の余白を詰める
5. 図鑑の NEW：手に入れてからまだ図鑑で見ていないカードに印を付けた。記録は保存データの unseenCards
6. オープニングの「スキップ」：会社の夜と白い空間の女神の話を、右上のボタンで飛ばせる
7. スマホで図鑑の見出しが「コレクションブッ／ク」と折れていたので、上の札を数だけにした

## まだのこと
| 優先度 | 内容 | 今回やらなかった理由 |
| --- | --- | --- |
| 中 | 残り時間を、問題のすぐ下の細いバーにする | 戦闘の画面の並びを大きく変える。いまの丸で困るという話は出ていない |
| 中 | 作戦を選んだら、敵と自分の HP バーの上に削れる量を薄く重ねる | 作戦ごとの計算を画面に出す作りが要る |
| 中 | PC の連戦の結果で、右に札（昇格試験のお知らせなど）が出ると表が1列になり、窓の中をスクロールする | 札を横に並べると幅が足りない。前は切れて見えなかったのが、スクロールで見られるようにはなった |
| 低 | 図鑑の絞り込みと、レア度の記号 | 118枚なら並びで探せる。レア度は詳しい窓に ★ がある |
| 低 | 交換所で、買ったあとの残りの賞金を出す | 値段と持っている賞金は同じ画面に出ている |
| 低 | ギルドカードを頁に分ける | いまは1画面をスクロールで足りている |

## 出典
### クイズで戦う画面
- 魔法使いと黒猫のウィズ：4Gamer の画面写真 https://www.4gamer.net/games/206/G020690/screenshot.html 、開発者の話 https://www.4gamer.net/games/206/G020690/20130604082/index_2.html 、制限時間 https://gamerch.com/kuronekono-wiz/41474 、ウィズジェネレーション https://www.famitsu.com/article/202611/94103
- クイズマジックアカデミー：画面写真 https://www.4gamer.net/games/150/G015050/20120315049/screenshot.html 、出題の形式 https://ja.wikipedia.org/wiki/クイズマジックアカデミーのクイズ概要 、本体 https://ja.wikipedia.org/wiki/クイズマジックアカデミー
- Prodigy Math Game：https://prodigygame.com/blog/what-is-prodigy-math-game 、https://en.wikipedia.org/wiki/Prodigy_Math_Game 、https://www.commonsensemedia.org/app-reviews/prodigy-math-game
- Trivia Crack・QuizUp：https://en.wikipedia.org/wiki/Trivia_Crack 、https://www.androidauthority.com/quizup-review-355780/ 、https://www.pcworld.com/article/2104701/you-should-play-quizup.html
- Duolingo：https://screensdesign.com/apps/duolingo-language-lessons/ 、https://blakecrosley.com/guides/design/duolingo （公式ではない分析）、https://design.duolingo.com/writing/voice
- Kahoot!：音と得点の実験 https://folk.idi.ntnu.no/alfw/publications/ECGBL2016-Effect_of_points_and_audio_in_Kahoot.pdf 、https://support.kahoot.com/hc/en-us/articles/115004537447

### 戦い以外の画面
- ウマ娘の画面の層 https://game.watch.impress.co.jp/docs/kikaku/1366165.html
- プリコネR の画面の階層と窓 https://gamebiz.jp/news/218678
- ヘブバンのボタンの置き方 https://www.4gamer.net/games/487/G048777/20220826055/ 、動きの決まり https://gamebiz.jp/news/435698
- ハチナイの情報の量と押してほしいボタンの位置 https://cgworld.jp/interview/201901-akatsuki.html
- ポケポケの図鑑 https://www.pokemon.com/us/strategy/a-guide-to-collecting-cards-and-using-wonder-picks-in-pokemon-trading-card-game-pocket
- ハースストーンの図鑑と新着の印 https://hearthstone.wiki.gg/wiki/Collection_manager
- モンハンワールドのギルドカード https://monsterhunterworld.wiki.fextralife.com/Guild+Card
- Slay the Spire の地図 https://slaythespire.wiki.gg/wiki/Bosses 、店 https://slaythespire.wiki.gg/wiki/Shop
- ドラクエウォークの話を飛ばす要望 https://9db.jp/dqwalk/data/798
- 画面の切り替えの研究（DiGRA JAPAN 2022）https://www.jstage.jst.go.jp/article/digrajproc/12/0/12_152/_article/-char/en
- スプラトゥーンの書体 https://www.nintendo.co.jp/jobs/keyword/18.html
- Xbox のアクセシビリティの指針 https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101
