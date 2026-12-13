// 連戦・地下迷宮・最後のルートコーズ・手配書・特別依頼・昇格試験の途中で閉じたあと、タイトルの「つづきから」で出す画面
import { delvePlace, FINAL_BG, FINAL_BOSS, regionOf } from './content';
import { questionOf } from './pool';
import { SPECIALS } from './unlock';
import { clearJourney, timedOutWhileAway } from './journey';
import { save } from './app';
import { runStages, MAX_HP, nextRank, type Run } from './progress';
import { LORD_EVERY, delveMaxHp, isLordFloor, lordOf } from './dungeon';
import type { Journey, BattleSave } from './journey';
import type { GoddessLine } from './goddess';
import { gold } from './gold';
import { keepRun, bossFrontNote, pendingCards, stopTools, nextStage, stopButtons, finalBattle } from './questView';
import { pauseScreen, routePath, type Stat } from './resultView';
import { delveBetween, relicPick, rewardScreen, floorBattle } from './dungeonView';
import { goRoom } from './dungeonRoomsView';
import { hunt, specialBattle } from './wantedView';
import { examBattle } from './examView';
import { firstEnding } from './endingView';
import { restorePops } from './popStore';
import { guild } from './guildView';
import { markDelveSeen } from './delveFx';

// ===== 連戦の途中から再開 =====
/**
 * 連戦の途中で読み込み直したり閉じたりしたあと、タイトルの「つづきから」で出す画面。
 * 戦いの途中なら「続きから戦う」だけ（帰れると、まちがえそうなときに読み込み直して、拾ったものを持って逃げられるため）。
 * 敵と敵のあいだ・ごほうび選び・階のあいだなら、止まっていたときと同じことを選べる
 */
export function resumeJourney(j: Journey) {
  if (j.kind === 'dungeon') {
    resumeDelve(j);
    return;
  }
  if (j.kind === 'final') {
    resumeFinal(j.battle);
    return;
  }
  if (j.kind === 'wanted' || j.kind === 'special') {
    resumeBoard(j);
    return;
  }
  if (j.kind === 'exam') {
    resumeExam(j.battle);
    return;
  }
  if (j.kind === 'ending') {
    // 最後のルートコーズを倒したあとのエンディングの途中：止まった場面から続きを流す
    pauseScreen('resume', {
      bg: FINAL_BG,
      head: '世界の中心 ― エンディングの途中',
      stats: [],
      note: '最後のルートコーズを倒したあとのお話の途中。止まった場面から続ける',
      line: ['おかえり！ お話の途中で止まってたよ。続きを見よう。', 'smile'],
      buttons: [['go', '続きを見る', '', () => firstEnding(restorePops(j.pops), j.step)]],
    });
    return;
  }
  const r = regionOf(j.run.genre);
  const first = !!j.first;
  const battle = j.battle;
  const bossAt = j.run.stage >= r.quests.length;
  const name = bossAt ? `【ボス】${r.boss.name}` : r.quests[j.run.stage].name;
  const show = (run: Run) => {
    if (!battle) keepRun(run, first);
    const line: GoddessLine = battle
      ? fightLine(battle)
      : first
        ? ['おかえり！ はじめての討伐のあとだったよ。ギルドへ帰って、報告しよう。', 'smile']
        : [`おかえり！ 連戦の途中だったよ。拾ったものは預かったまま。帰る？ 進む？${bossAt ? `<br>${bossFrontNote()}` : ''}`, 'smile'];
    pauseScreen('resume', {
      bg: r.bg,
      head: `${r.place} ― 連戦の途中`,
      stats: [['HP', `${battle ? battle.state.playerHp : run.hp} / ${MAX_HP}`, 'heart'], ['拾ったカード', `${pendingCards(run).length}枚`, 'cards'], ['預かりの賞金', gold(run.money), 'coin']],
      path: first ? undefined : routePath(run.stage, runStages(r.genre).length, name, battle ? 'いまの相手' : undefined),
      note: battle
        ? fightNote(battle, bossAt ? 'ルートコーズ' : `${run.stage + 1}体目`)
        : '帰れば、拾ったカードと預かりの賞金を持ち帰れる。倒れると全部なくなる',
      line,
      tools: battle ? [] : stopTools(run, first, show),
      buttons: battle ? [['go', fightButton(battle), '', () => nextStage(r, run, first, battle)]] : stopButtons(r, run, first),
    });
  };
  show(j.run);
}

/** 最後のルートコーズとの戦いの途中から：「続きから戦う」だけ（帰れると、負けそうなときに逃げられるため） */
function resumeFinal(battle: BattleSave) {
  pauseScreen('resume', {
    bg: FINAL_BG,
    head: '世界の中心 ― 最後の戦いの途中',
    stats: [['HP', `${battle.state.playerHp} / ${MAX_HP}`, 'heart']],
    note: fightNote(battle, FINAL_BOSS.name),
    line: fightLine(battle),
    buttons: [['go', fightButton(battle), '', () => void finalBattle(battle)]],
  });
}

/** 昇格試験の途中から：「続きから受ける」だけ（帰れると、まちがえそうなときに読み込み直して受け直せるため） */
function resumeExam(battle: BattleSave) {
  const done = settled(battle);
  pauseScreen('resume', {
    bg: 'bg_guild.png',
    head: `${nextRank(save.rank)}ランク昇格試験の途中`,
    stats: [['正解', `${battle.state.correctCount} / ${battle.state.answeredCount}問`, 'check']],
    note: done ? '昇格試験は、決着がついたところ。続きから結果を見る' : timedOutWhileAway(battle) ? `昇格試験の途中。${AWAY_NOTE}` : '昇格試験の途中。出ていた問題から続ける',
    line: done ? ['おかえり！ 試験の決着がついたところで止まってたよ。続きを見よう。', 'smile'] : timedOutWhileAway(battle) ? AWAY_LINE : ['おかえり！ 試験の途中で止まってたよ。さっきの問題から、続きをいこう！', 'explain'],
    buttons: [['go', done ? '続きを見る' : '続きから受ける', '', () => void examBattle(battle)]],
  });
}

/** 手配書・特別依頼の戦いの途中から：「続きから戦う」だけ（帰れると、答えを見てから「一度きり」の手配書を挑み直せたため） */
function resumeBoard(j: Extract<Journey, { kind: 'wanted' | 'special' }>) {
  const x = j.kind === 'special' ? SPECIALS.find(s => s.key === j.key) : undefined;
  const q = j.kind === 'wanted' ? questionOf(j.id) : undefined;
  if (x) {
    pauseScreen('resume', {
      bg: regionOf(x.genre).bg,
      head: `特別依頼 ― ${x.title}の途中`,
      stats: [['HP', `${j.battle.state.playerHp} / ${MAX_HP}`, 'heart']],
      note: fightNote(j.battle, x.enemy),
      line: fightLine(j.battle),
      buttons: [['go', fightButton(j.battle), '', () => void specialBattle(x, j.battle)]],
    });
    return;
  }
  if (q && j.kind === 'wanted') {
    const id = j.id;
    pauseScreen('resume', {
      bg: regionOf(q.genre).bg,
      head: '手配書 ― 討伐の途中',
      stats: [['手配書', save.guildWanted.includes(id) ? 'ギルド' : save.clueWanted.includes(id) ? '手がかり' : '自分']],
      note: fightNote(j.battle, '手配中のバグ'),
      line: fightLine(j.battle),
      buttons: [['go', fightButton(j.battle), '', () => void hunt(id, j.battle)]],
    });
    return;
  }
  // 問題や依頼が見つからない（版が変わって無くなった）ときは、続けられないのでギルドへ
  clearJourney();
  guild();
}

/** 地下迷宮の途中から：階のあいだ・部屋の中・遺物選び・ごほうび選び・戦いの途中 */
function resumeDelve(j: Extract<Journey, { kind: 'dungeon' }>) {
  const d = j.delve;
  // 再開した潜りを「見せた値」にする（前に見せた値が別の潜りのものかもしれない。1問勝負の途中から戻ったあとの知らせは、ここからの差で出す）
  markDelveSeen(d);
  if (j.step === 'between') {
    delveBetween(d, [`おかえり！ ${d.abyss ? '奈落の大迷宮' : '地下迷宮'}の途中だったよ。預かりの賞金はそのまま。帰る？ 進む？`, 'smile']);
    return;
  }
  if (j.step === 'room') {
    goRoom(d);
    return;
  }
  if (j.step === 'relic') {
    relicPick(d, j.offers, j.reward ? 'reward' : j.start ? 'start' : j.drop ? 'swap' : 'between', j.drop);
    return;
  }
  if (j.step !== 'battle') {
    rewardScreen(d, ['おかえり！ ごほうびを選ぶところだったよ。1つだけ持っていけそう。どれにする？', 'smile']);
    return;
  }
  const stats: Stat[] = [['HP', `${j.battle.state.playerHp} / ${delveMaxHp(d)}`, 'heart'], ['預かりの賞金', gold(d.money), 'coin']];
  const lord = isLordFloor(d);
  const place = delvePlace(d);
  const resume = { enemy: j.enemy, battle: j.battle };
  pauseScreen('delve', {
    bg: lord ? place.at.lord : place.bg,
    head: `${d.abyss ? place.name : '地下迷宮'} ― 地下${d.floor}階の途中`,
    stats,
    path: routePath((d.floor - 1) % LORD_EVERY, LORD_EVERY, lord ? `【ボス】${lordOf(d).name}` : `地下${d.floor}階のバグ`, 'いまの相手'),
    note: fightNote(j.battle, `地下${d.floor}階のバグ`),
    line: fightLine(j.battle),
    buttons: [['go', fightButton(j.battle), '', () => void floorBattle(d, resume)]],
  });
}

/** 戦いの途中で止まっていたとき：決着がもうついていたか（答えた直後に止まると、勝ち負けが決まったまま残る） */
const settled = (b: BattleSave) => b.state.phase === 'won' || b.state.phase === 'lost';
// 閉じていたあいだに出ていた問題の時間が切れていたら、押す前に言う（閉じているあいだも時計は進む。言わずにいたので、続きから戦うと即・時間切れで驚かせた。40回目のプレイテスト）
const AWAY_NOTE = '出ていた問題は、閉じていたあいだに時間切れになった';
const AWAY_LINE: GoddessLine = ['おかえり！ 閉じていたあいだに、出ていた問題は時間切れになっちゃった……。次の問題から、気を取り直していこう！', 'worry'];
const fightNote = (b: BattleSave, who: string) =>
  settled(b) ? `${who}との戦いは、決着がついたところ。続きから結果を見る` : timedOutWhileAway(b) ? `${who}との戦いの途中。${AWAY_NOTE}` : `${who}との戦いの途中。出ていた問題から続ける`;
const fightLine = (b: BattleSave): GoddessLine =>
  settled(b) ? ['おかえり！ 戦いの決着がついたところで止まってたよ。続きを見よう。', 'smile'] : timedOutWhileAway(b) ? AWAY_LINE : ['おかえり！ 戦いの途中で止まってたよ。さっきの問題から、続きをいこう！', 'explain'];
const fightButton = (b: BattleSave) => (settled(b) ? '続きを見る' : '続きから戦う');
