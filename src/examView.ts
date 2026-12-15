// 昇格試験と、合格したときの昇格の画面
import { DEFAULT_CONFIG } from './battle';
import { playSe } from './audio';
import { regionOf } from './content';
import { examLevelOk, pickQuestions, questionOf } from './pool';
import { openToPlayer } from './forms';
import { EXAM_MIX, nextRank, countAnswers, applyExam, examGenres, examOf, examTitles, visibleRanks, type Rank } from './progress';
import { grantTitles } from './arena';
import type { TitleId } from './arenaTitles';
import { examClerkLine, seeNotes } from './lessons';
import { examCheer, examStart } from './examCheer';
import { pickLine, qline } from './lines';
import * as QL from './questLines';
import { RANK_UP, RANK_UP_S, RANK_UP_SS } from './guildLines';
import { save, persist, cardPops } from './app';
import { keepPops } from './popStore';
import { storeJourney, clearJourney, savedQuestions, type BattleSave } from './journey';
import { render, fight, type Fought } from './screen';
import { gold } from './gold';
import { dimBg, clerkStand, center, rankEmblem, btn, clerk } from './parts';
import { guild } from './guildView';
import { result } from './resultView';

// ===== 14 昇格試験・15 昇格 =====
export function examConfirm() {
  const next = nextRank(save.rank)!;
  const exam = examOf(next);
  // SS は書庫も入れた全部の分野から出す（書庫は地域ではないので、名前を並べずにまとめて言う）
  const genres = next === 'SS' ? '全部の分野（言の葉の書庫も）' : examGenres(save).map(g => regionOf(g).label).join('、');
  // 台詞を出し切るまで同じものを出さない数え方は、ランクごとに分ける（同じランクで何度か落ちても、続けてかぶらない）
  const say = examClerkLine(save, next as Exclude<Rank, 'F'>, list => pickLine(`guild.examCheer.${next}`, list));
  persist(seeNotes(save, ['exam']));
  render('exam', `
    ${dimBg('bg_guild.png')}
    ${clerkStand('', say[1])}
    ${center(`<div class="window m-card m-accept">
      <div class="m-accept-head">昇格試験</div>
      <div class="m-accept-body">
        ${rankEmblem(next, 'm-exam-emblem')}
        <div>
          <h2>${next}ランク昇格試験</h2>
          <dl class="m-dl"><dt>出題</dt><dd>${genres}</dd><dt>問題数</dt><dd>最大${exam.questions}問</dd><dt>合格</dt><dd>${exam.pass}問正解</dd></dl>
        </div>
      </div>
      <div class="m-accept-buttons">${btn('back', 'あとで', 'big-button sub')}${btn('go', '受ける', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk')}
    ${clerk(say[0], '', say[1])}`, {
    back: () => guild(),
    go: () => void examBattle(),
  });
}

/** 昇格試験の戦い。resume は読み込み直す前の試験の途中（タイトルの「つづきから」で続きから受ける） */
export async function examBattle(resume?: BattleSave) {
  const next = nextRank(save.rank)!;
  const exam = examOf(next);
  // 続きからは、読み込み直す前と同じ問題で受ける（引き直すと、保存していた問題が見つからず第1問からになった。53回目）
  const saved = savedQuestions(resume, questionOf);
  const out = await fight({
    resume, onCheckpoint: battle => storeJourney({ kind: 'exam', battle }),
    // 並べた順のとおりに出す（難しさを決めた枠の問題が先。混ぜて出していたので、7問で合格が決まると後ろの易しい問題や同じ分野が出ていた。37回目）
    kind: 'exam', questions: saved.length ? saved : pickQuestions(examGenres(save, next), exam.questions, Math.random, save.seen, EXAM_MIX[next], q => openToPlayer(save, q) && examLevelOk(next)(q)), inOrder: true, enemy: '', taunts: [],
    config: { ...DEFAULT_CONFIG, exam }, examTitle: `${next}ランク昇格試験`,
    // 試験官のミーナが、始めと答えたあとに一言（2026-12-13）
    examiner: { start: () => examStart(`${next}ランク昇格試験`), react: examCheer },
  });
  clearJourney();
  persist(countAnswers(save, out.answers));
  if (out.won) {
    persist(applyExam(save, true));
    // SS の試験に受かったら、闘技場の称号も渡す。札のポップアップは、昇格の画面を見終えてギルドに戻ってから出す（紋章の上に重ねない）
    const titles = grantTitles(save, examTitles(next));
    if (titles.got.length) persist(titles.save);
    rankUp(titles.got, out);
    return;
  }
  result(out, {
    head: '昇格試験 不合格……',
    stats: [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'], ['合格ライン', `${exam.pass}問`]],
    notes: [],
    line: exam.pass - out.state.correctCount === 1 ? qline('examClose', QL.EXAM_FAILED_CLOSE) : qline('exam', QL.EXAM_FAILED),
    buttons: [['retry', 'もう一度受ける', 'sub', () => void examBattle()], ['guild', 'ギルドへ戻る', '', () => guild()]],
  });
}

/** titles：この昇格でもらった闘技場の称号（ギルドに戻ったときに知らせる） */
export function rankUp(titles: readonly TitleId[] = [], out?: Pick<Fought, 'hunted' | 'nearly'>) {
  // 試験の問題が手配書の問題だったときの賞金・あと1回（合格の画面に出さず、知らせなしに賞金が入っていた。53回目のプレイテスト）
  const hunt = out?.hunted.reduce((n, h) => n + h.bounty, 0) ?? 0;
  const notes = [
    ...(out?.hunted.length ? [`手配書の問題に正解！ 指名手配バグ ${out.hunted.length}体 討伐 +${gold(hunt)}`] : []),
    ...(out?.nearly.length ? [`手配書の問題に正解！ あと1回で討伐 ${out.nearly.length}体`] : []),
  ];
  // 合格で手に入れたカード（ランクの章など）の知らせも、昇格の画面を見終えてギルドに戻ってから出す
  // （画面を描いてすぐ出すと、昇格の紋章の上にカードが重なり、レア度の「A」が「Bランクに昇格！」と並んで見えた。59回目のプレイテスト）
  const later = cardPops.splice(0);
  // 昇格の画面で読み込み直しても、預かった知らせは「つづきから」で出す
  keepPops(later);
  // SS になるまでは、並びに SS を出さない（隠しランク）
  const ranks = visibleRanks(save.rank);
  const now = ranks.indexOf(save.rank);
  playSe('rankup');
  render('rankup', `
    ${dimBg('bg_guild.png')}
    <div class="m-rays"></div>
    ${center(`<div class="m-rankup-big">
      <div class="m-pass">昇格試験 合格！</div>
      <div class="m-rankup-label">ランクアップ</div>
      ${rankEmblem(save.rank, `m-rankup-emblem r-${save.rank}`)}
      <div class="m-rank-steps">${ranks.map((r, i) => `<span class="${i < now ? 'past' : i === now ? 'now' : 'next'}">${rankEmblem(r)}</span>`).join('<i>›</i>')}</div>
      ${notes.map(n => `<p class="m-rankup-hunt">${n}</p>`).join('')}
      ${btn('next', 'つづける', 'big-button', 'data-focus')}
    </div>`)}`, {
    next: () => {
      cardPops.push(...later);
      for (const id of titles) cardPops.push({ badge: id });
      guild(save.rank === 'S' ? RANK_UP_S : save.rank === 'SS' ? RANK_UP_SS : pickLine('guild.rankUp', RANK_UP)(save.rank));
    },
  });
}
