# map: qa-quiz-game-refs

問い: QAエンジニア向けの一人用クイズRPG（JSTQBシラバスから出題・異世界ギルド・バグ討伐）の参考になるクイズやゲームは何か。特に、既に調べた一般的なクイズゲーム（QMA・Q&D・黒猫のウィズ等）以外で、テストを題材にしたゲーム、まちがえた問題を戻す仕組み、クイズ×戦闘の作り方。
題: QAクイズゲームの参考作
読み: さんこう もんだい しけん がくしゅう ふくしゅう せんとう
最初の検索語: software testing serious game / gamification software testing education / ソフトウェアテスト ゲーム 学習

## 調査の論点
- [x] この分野の知見はどこに集まっているか（媒体・言語圏）— 一部のみ。log.md の媒体の偏り、arxiv-2003.03843-testing-education-mapping.txt:1016-1018
- [x] ソフトウェアテストを題材にした学習ゲーム・クイズにはどんなものがあり、学習効果はどれくらい測られているか — rojas-2016-code-defenders.txt:58「mutation testing game」、jserd-2020-gamification-worth-testing.txt:28「felt more motivated」
- [x] まちがえた問題を戻す（間隔反復・復習）仕組みをゲームに入れた作品はどう作っていて、新しい問題との取り合いをどう解いているか — duolingo-blog-spaced-repetition.md:43「At the end of a lesson」、duolingo-blog-review-exercises.md:17「sneak in an extra exercise」
- [x] クイズで戦う（正解が攻撃になる）ゲームは、ルールの層や緊張感をどう作っているか。どこで失敗するか — 4gamer-2013-wiz-interview.md:426「クイズ以外の要素をたくさん入れず」、prodigy-battle-remake.md:19「simply involved answering」
- [x] 「自信があってまちがえた答えは直すと残る」など、案の元になった研究（原典）はあるか — nsf-10309371-hypercorrection.txt:17「participants hypercorrected」
- [x] 資格試験（ISTQB 等）の学習アプリ・クイズは何が足りないと言われているか — 一部のみ。hamradio-trouble-with-practice-exams.md:7「memorizing the answers」、frontiers-2021-feedback-quiz-apps.txt:23「Irrespective of feedback type」

## 用語
- serious game / gamification（ゲーム化）— sources/arxiv-2003.03843-testing-education-mapping.txt:1016
- mutation testing game（ミューテーションテストのゲーム, Code Defenders）— sources/rojas-2016-code-defenders.txt
- spaced repetition（間隔反復）・Leitner system・half-life regression（HLR）— sources/settles-2016-hlr.txt:11
- Review Exercise（Duolingo の復習問題）— sources/duolingo-blog-review-exercises.md:17
- hypercorrection effect（ハイパーコレクション効果: 自信のある誤答ほど訂正が残る）— sources/nsf-10309371-hypercorrection.txt:65
- confidence score（確信度の申告）— sources/eedi-confidence-scores.md:19
- word roguelike / Balatro-like（ことばのローグライク）— sources/gmtk-2025-how-i-made-word-play.md
- intrinsic integration（学習内容を中心の遊びに組み込む）— 2周目で検索中
- 三銃士モデル（ゲームテストの観点）— https://jasst.jp/symposium/jasst17tokyo/pdf/F4.pdf（未確認）

## 人
- Gordon Fraser（University of Passau）— Code Defenders, Gamekins
- José Miguel Rojas（Sheffield）— Code Defenders
- Philipp Straubinger（University of Passau）— Gamekins, Sojourner under Sabotage
- Vahid Garousi — Software testing education のマッピング（JSS 2020）
- Janet Metcalfe（Columbia）— hypercorrection effect
- Burr Settles（Duolingo）— HLR
- Mark Brown（Game Maker's Toolkit）— Word Play
- Craig Barton（Eedi）— 確信度の申告の記事
- ASTER ゲームテスト研究会 — JaSST'25 Tokyo B4（JSTQB ゲームテストシラバス）

## 媒体
- arXiv cs.SE — テスト教育ゲームの論文（Sojourner, Gamekins, マッピング）
- ICSE-SEET / CSEE&T — https://conf.researchr.org/
- Journal of Systems and Software / JSERD（ブラジル）— テスト教育
- Cognitive Research: Principles and Implications / PubMed・PMC — 記憶の研究
- Duolingo blog — https://blog.duolingo.com/
- itch.io devlog・Substack（ゲーム作者の制作記）
- Game Developer（旧 Gamasutra）postmortem
- JaSST / SQiP（日本のテスト・品質のシンポジウム）— https://jasst.jp/symposium/

## 原文（sources/）
| 論文・資料 | ファイル | 元の URL | どこから来たか（周・動き） |
|---|---|---|---|
| 〔論文〕Code Defenders: A Mutation Testing Game（Rojas & Fraser 2016） | rojas-2016-code-defenders.pdf / .txt | https://eprints.whiterose.ac.uk/id/eprint/116454/1/gammut.pdf | 0周・検索役A |
| 〔論文〕Software-testing education: A systematic literature mapping（Garousi ら 2020） | arxiv-2003.03843-testing-education-mapping.pdf / .txt | https://arxiv.org/pdf/2003.03843 | 0周・検索役A |
| 〔論文〕Teaching Software Testing and Debugging with Sojourner under Sabotage（2025） 測定あり | arxiv-2504.19291-sojourner-teaching.pdf / .txt | https://arxiv.org/pdf/2504.19291 | 0周・検索役A |
| 〔論文〕Gamifying a Software Testing Course with Continuous Integration（Straubinger & Fraser 2024） 測定あり | arxiv-2401.17740-gamifying-testing-course.pdf / .txt | https://arxiv.org/pdf/2401.17740 | 0周・検索役A |
| 〔論文〕Negative Effects of Gamification in Education Software（Almeida ら 2023） | arxiv-2305.08346-gamification-negative-effects.pdf / .txt | https://arxiv.org/pdf/2305.08346 | 0周・検索役A |
| 〔論文〕Is It Worth Using Gamification on Software Testing Education?（JSERD 2020） 測定あり | jserd-2020-gamification-worth-testing.pdf / .txt | https://sol.sbc.org.br/journals/index.php/jserd/article/download/738/760 | 1周・前へ（Code Defenders の被引用） |
| 〔論文〕Memory and truth: correcting errors with true feedback（Metcalfe & Eich 2019） | nsf-10309371-hypercorrection.pdf / .txt | https://par.nsf.gov/servlets/purl/10309371 | 0周・検索役A/B |
| 〔論文〕A Trainable Spaced Repetition Model for Language Learning（Settles & Meeder 2016） | settles-2016-hlr.pdf / .txt | https://aclanthology.org/P16-1174.pdf | 0周・検索役A |
| 〔公式〕Why is spaced repetition so important（Duolingo blog 2023） | duolingo-blog-spaced-repetition.md | https://blog.duolingo.com/spaced-repetition-for-learning | 0周・検索役A |
| 〔公式〕Two simple tricks for remembering（Duolingo blog 2021） 測定あり | duolingo-blog-review-exercises.md | https://blog.duolingo.com/review-exercises-help-measure-learner-recall | 0周・検索役A |
| 〔公式〕How we learn how you learn（Duolingo blog 2016） | duolingo-blog-how-we-learn.md | https://blog.duolingo.com/how-we-learn-how-you-learn | 0周・検索役A |
| 〔観察〕Duolingo does repetition at the lesson level（Issa Rice） | issarice-duolingo-lesson-level-repetition.md（短い資料） | https://wiki.issarice.com/wiki/Duolingo_does_repetition_at_the_lesson_level | 0周・検索役A |
| 〔本人〕Motivational/Gamifying Features（Anki Forums 2025） | anki-forum-gamifying-features.md | https://forums.ankiweb.net/t/motivational-gamifying-features/59128 | 0周・検索役A |
| 〔本人〕What I learned building a language-learning app（LessWrong） | lesswrong-building-language-app.md | https://www.lesswrong.com/posts/iBiy7BLhzwzCp2pcS/what-i-learned-building-a-language-learning-app | 0周・検索役A |
| 〔本人〕How confidence scores can increase learning（Eedi / Craig Barton 2024） 宣伝あり | eedi-confidence-scores.md | https://eedi.substack.com/p/how-confidence-scores-can-increase | 0周・検索役A |
| 〔本人〕How I Made Word Play（Mark Brown 2025） | gmtk-2025-how-i-made-word-play.md | https://gmtk.substack.com/p/how-i-made-word-play | 0周・検索役A |
| 〔本人〕Letters & Legends - inspiring the game（Bow & Arrow Games 2024） 宣伝あり | letters-legends-devlog-inspiring.md | https://bowandarrowgames.itch.io/letters-legends/devlog/715698/letters-legends-inspiring-the-game | 0周・検索役A |
| 〔まとめ〕Postmortem: How Puzzle Quest Saved Infinite Interactive（Game Developer 2008, 冒頭のみ取れた） | puzzle-quest-postmortem.md | https://www.gamedeveloper.com/game-platforms/postmortem-how-i-puzzle-quest-i-saved-infinite-interactive | 0周・検索役A |
| 〔本人〕ゲームテストシラバスを読み込んでみた（ASTER, JaSST'25 Tokyo B4） （未読） | jasst-2025-b4-game-test.pdf / .txt | https://jasst.jp/symposium/jasst25tokyo/pdf/B4.pdf | 0周・検索役B |
| 〔論文〕The Effects of Different Feedback Types on Learning With Mobile Quiz Apps（Rüth ら 2021） 測定あり | frontiers-2021-feedback-quiz-apps.pdf / .txt | https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2021.665144/pdf | 2周・検索役C |
| 〔本人〕The Trouble with Practice Exams（John Cunningham） | hamradio-trouble-with-practice-exams.md | https://www.hamradiolicenseexam.com/trouble-with-practice-exams.htm | 2周・検索役C |
| 〔公式〕How Quizlet Creates Trickier Questions（Quizlet）（未読） | quizlet-trickier-questions.md | https://medium.com/tech-quizlet/how-quizlet-creates-trickier-questions-313317a6f47f | 2周・検索役C |
| 〔本人〕JSTQB 受験記（tamasan4, Zenn） | zenn-tamasan4-jstqb.md | https://zenn.dev/tamasan4/articles/e5b9000026b643 | 2周・検索役C |
| 〔本人〕MochiQ 開発記（7788, Zenn） | zenn-7788-quiz-app.md | https://zenn.dev/7788/articles/273f548b43056a | 2周・検索役C |
| 〔論文〕Learning by doing: Intrinsic Integration directs attention（Cutting & Iacovides 2022） 測定あり | cutting-2022-learning-by-doing.pdf / .txt | https://eprints.whiterose.ac.uk/189921/1/LearningByDoingCuttingAndIacovides090822.pdf | 2周・検索役D |
| 〔論文〕Designing and integrating purposeful learning in game play（Ke 2016） | ke-2016-designing-integrated-learning-games.pdf / .txt | https://tecfa.unige.ch/tecfa/maltt/VIP/Ressources/Articles/Ke2016.pdf | 2周・検索役D |
| 〔公式〕Battle Remake - Player Guide（Prodigy 2023） | prodigy-battle-remake.md | https://prodigygame.zendesk.com/hc/en-us/articles/13204482504852 | 2周・検索役D |
| 〔本人〕Analysis: The Fun of Language Development with Bookworm Adventures（Tysen Henderson へのインタビュー） | gamedeveloper-bookworm-adventures-analysis.md | https://www.gamedeveloper.com/game-platforms/analysis-the-fun-of-language-development-with-i-bookworm-adventures-i- | 2周・検索役D |
| 〔本人〕The Story Behind DragonBox（Huynh）（未読） | huynh-story-behind-dragonbox.md | https://gamedeveloper.com/design/the-story-behind-dragon-box | 2周・検索役D |
| 〔本人〕黒猫のウィズがヒットした理由（4Gamer 2013, 馬場功淳） | 4gamer-2013-wiz-interview.md | https://www.4gamer.net/games/206/G020690/20130604082/index_2.html | 2周・検索役D |
| 〔本人〕協力クイズRPG マギメモ インタビュー（gamebiz, 吉川・渡辺） | gamebiz-magimemo-interview.md | https://gamebiz.jp/news/174123 | 2周・検索役D |
| 〔本人〕Letters & Legends – making the words work（未読） 宣伝あり | letters-legends-making-words-work.md | https://bowandarrowgames.itch.io/letters-legends/devlog/719017/letters-legends-making-the-words-work | 2周・検索役D |

## 次の手がかり
- Garousi のマッピングが挙げるテスト教育ゲーム（HALO, Testing Game, Bug Hide-and-Seek, U-TEST, PlayScrum）— 後ろへ（P5, P30, P42, P64, P66）
- Code Critters / Gidget（Sojourner の参考文献）— 子ども向け・デバッグのゲーム
- SQiP 2024 A3-4（自動テストを学ぶカードゲーム）— 404 で取れず。別の置き場を探す
- Metcalfe & Finn 2011（hypercorrection が1週間残る）— PMC が captcha で取れず
