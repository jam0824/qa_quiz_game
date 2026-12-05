// 問題が問う学習目標のKレベル（1〜6）。連続正解のあとに難しい問題を出すときに使う
import { ALL_QUESTIONS } from './pool';
import { FL_LO_K, SYLLABUS_LOS } from './syllabus-los';

const num = (k: string) => Number(k.slice(1));

/** FL の問題：出典の節（「… 4.2.1 同値分割」の 4.2.1）の学習目標。節の下に目標がいくつかあれば高いほう */
function flLevel(source: string): number | undefined {
  const sec = source.match(/\s(\d+(?:\.\d+)+)\s/)?.[1];
  if (!sec) return undefined;
  const ks = Object.entries(FL_LO_K).filter(([lo]) => lo === sec || lo.startsWith(`${sec}.`)).map(([, k]) => num(k));
  return ks.length ? Math.max(...ks) : undefined;
}

const LEVELS = new Map<string, number>();
for (const lo of SYLLABUS_LOS.flatMap(s => s.los)) {
  if (!/^K\d$/.test(lo.k)) continue;
  // 1つの問題が2つの目標に入っていたら、高いほう
  for (const id of lo.questions) LEVELS.set(id, Math.max(LEVELS.get(id) ?? 0, num(lo.k)));
}
for (const q of ALL_QUESTIONS) {
  // 言の葉の書庫の用語：シラバスの章の頭のキーワードは、覚える用語（K1）
  if (q.genre === 'terms') LEVELS.set(q.id, 1);
  if (q.genre !== 'basic' || LEVELS.has(q.id)) continue;
  const k = flLevel(q.source);
  if (k) LEVELS.set(q.id, k);
}

/** 学習目標の表からKレベルが分かる問題か */
export const hasLevel = (id: string) => LEVELS.has(id);
/** 問題のKレベル。表に無い問題（ハンズオンの目標だけの問題など）は K2 とみなす */
export const kLevel = (id: string): number => LEVELS.get(id) ?? 2;
