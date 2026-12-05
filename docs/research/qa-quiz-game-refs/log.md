# log: qa-quiz-game-refs

## 0周目（2026-12-05）
- 前提: D:\codes\QA_quize_game\docs\research_quiz_games.md で一般的なクイズゲーム（QMA・Q&D・ウィズ・ミリオネア・HQ・Trivia Crack・YDKJ）は調査済み。ideas_fable5.2.md の問題点（復習が戻らない・敵と出題が無関係・ルールの層が厚い）を論点に入れた。
- 検索役を2本起動（Haiku・general-purpose）: A=英語（テスト教育のシリアスゲーム・間隔反復のゲーム化・クイズ戦闘の設計・ハイパーコレクション・媒体）、B=日本語（同じ論点を日本の媒体で）。
- 2本とも戻った。queries.jsonl に記録（親が JSON を渡す際、明らかに無関係なヒット（tes.com の一覧・4Gamer の汎用ページ・各国 App Store の重複など）を落とした。全件ではない）。
- 媒体の偏り: 英語=arXiv・ICSE-SEET・PMC/PubMed・Duolingo ブログ・itch.io devlog。日本語=JaSST の PDF・SQiP の PDF・App Store・J-STAGE。日本語ではクイズ戦闘の設計記事・テストを学ぶゲームの記事はほぼ0件。
- 検索役は2本とも原文を開いていない（検索結果のみ）。
- 次の周（1周目）の手がかり: (1) Code Defenders 論文と Garousi のマッピング（テスト教育ゲームの全体）、(2) Sojourner under Sabotage（テスト×ゲーム、測定あり？）、(3) Metcalfe の hypercorrection（原典）、(4) Duolingo の復習の公式ブログと HLR 論文、(5) Word Play / Letters & Legends の devlog（クイズ戦闘）、(6) SQiP 2024 A3-4 の自動テストを学ぶカードゲーム、JaSST'25 B4。

## 1周目（2026-12-05）
- 親が0周目の候補から16本を fetch。FAIL: Code Defenders（タイムアウト→別 URL で OK）、Metcalfe & Finn 2011 PMC（Europe PMC に全文なし）、Butterfield 2006 Springer（短すぎる＝有料の壁）、HLR（preview の 404→aclanthology 本体で OK）、SQiP 2024 A3-4（www あり・なしとも 404）、core.ac.uk（403）、PMC4084803（Europe PMC に全文なし）。
- たどり: 前へ = chain.py cites で Code Defenders（ICSE 2017, W2616911398）の被引用65本 → 「Is It Worth Using Gamification on Software Testing Education?」（JSERD 2020）を保存。後ろへ = Garousi マッピング 1016-1019 行のゲーム一覧を次の手がかりへ。
- 空振りではない（保存した中に論点に関わるものあり）。
- 論点の状況: 1 一部のみ／2 根拠あり／3 根拠あり／4 一部のみ（Puzzle Quest は冒頭しか取れず）／5 根拠あり／6 根拠なし。
- 止めない。2周目の手がかり: (a) 資格学習・クイズアプリの不満（論点6）、(b) クイズで戦うゲームの作者の言葉・intrinsic integration（論点4）。検索役2本を別の仮説で起動（重なりで飽和は数えない）。

## 2周目（2026-12-05）
- 検索役2本を別の仮説で起動: C=資格学習アプリの不満（論点6）、D=クイズで戦うゲームの作者の言葉・intrinsic integration（論点4）。2本とも戻った。queries.jsonl に記録（無関係・重複のヒットは親が落とした）。
- 保存: C から5本（Frontiers 2021、hamradio、Quizlet、Zenn 2本）、D から8本（Cutting 2022、Ke 2016、Prodigy、Bookworm の分析、DragonBox、4Gamer ウィズ、マギメモ、Letters & Legends 2）。FAIL: Habgood 2007 博士論文（404）。
- 飽和: 2本は別の仮説なので数えない（スキルの決まり）。
- 止めた理由: 調査の論点の全部に原文の場所が付いた（論点1と6は一部のみ）。論点6は ISTQB/JSTQB アプリへの利用者の声が取れず、Reddit は検索で0件。
- 起動した検索役4本はすべて戻っており、裏で走っている処理は無い。
- extracts.json（45件）を report.py で照合 OK。digest.json を digest.py で照合 OK。最初の report.py は file に "sources/" を付けたため全件不一致→外して通った。
