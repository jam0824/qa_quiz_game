// 昇格試験と、合格したときの昇格の画面
import { DEFAULT_CONFIG } from './battle';
import { playSe } from './audio';
import { regionOf } from './content';
import { examLevelOk, pickQuestions } from './pool';
import { openToPlayer } from './forms';
import { RANKS, EXAM, EXAM_MIX, nextRank, countAnswers, applyExam, examGenres, type Rank } from './progress';
import { examClerkLine, seeNotes } from './lessons';
import { pickLine, qline } from './lines';
import * as QL from './questLines';
import { RANK_UP } from './guildLines';
import { save, persist } from './app';
import { storeJourney, clearJourney, type BattleSave } from './journey';
import { render, fight } from './screen';
import { dimBg, clerkStand, center, rankEmblem, btn, clerk } from './parts';
import { guild } from './guildView';
import { result } from './resultView';

// ===== 14 昇格試験・15 昇格 =====
export function examConfirm() {
  const next = nextRank(save.rank)!;
  const genres = examGenres(save).map(g => regionOf(g).label).join('、');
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
          <dl class="m-dl"><dt>出題</dt><dd>${genres}</dd><dt>問題数</dt><dd>最大${EXAM.questions}問</dd><dt>合格</dt><dd>${EXAM.pass}問正解</dd></dl>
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
  const out = await fight({
    resume, onCheckpoint: battle => storeJourney({ kind: 'exam', battle }),
    // 並べた順のとおりに出す（難しさを決めた枠の問題が先。混ぜて出していたので、7問で合格が決まると後ろの易しい問題や同じ分野が出ていた。37回目）
    kind: 'exam', questions: pickQuestions(examGenres(save), EXAM.questions, Math.random, save.seen, EXAM_MIX[next], q => openToPlayer(save, q) && examLevelOk(next)(q)), inOrder: true, enemy: '', taunts: [],
    config: { ...DEFAULT_CONFIG, exam: EXAM }, examTitle: `${next}ランク昇格試験`,
  });
  clearJourney();
  persist(countAnswers(save, out.answers));
  if (out.won) {
    persist(applyExam(save, true));
    rankUp();
    return;
  }
  result(out, {
    head: '昇格試験 不合格……',
    stats: [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'], ['合格ライン', `${EXAM.pass}問`]],
    notes: [],
    line: EXAM.pass - out.state.correctCount === 1 ? qline('examClose', QL.EXAM_FAILED_CLOSE) : qline('exam', QL.EXAM_FAILED),
    buttons: [['retry', 'もう一度受ける', 'sub', () => void examBattle()], ['guild', 'ギルドへ戻る', '', () => guild()]],
  });
}

export function rankUp() {
  const now = RANKS.indexOf(save.rank);
  playSe('rankup');
  render('rankup', `
    ${dimBg('bg_guild.png')}
    <div class="m-rays"></div>
    ${center(`<div class="m-rankup-big">
      <div class="m-pass">昇格試験 合格！</div>
      <div class="m-rankup-label">ランクアップ</div>
      ${rankEmblem(save.rank, `m-rankup-emblem r-${save.rank}`)}
      <div class="m-rank-steps">${RANKS.map((r, i) => `<span class="${i < now ? 'past' : i === now ? 'now' : 'next'}">${rankEmblem(r)}</span>`).join('<i>›</i>')}</div>
      ${btn('next', 'つづける', 'big-button', 'data-focus')}
    </div>`)}`, {
    next: () => guild(save.rank === 'S' ? ['Sランク……！ ギルドの歴史に名前が残りますよ。', 'surprise'] : pickLine('guild.rankUp', RANK_UP)(save.rank)),
  });
}
