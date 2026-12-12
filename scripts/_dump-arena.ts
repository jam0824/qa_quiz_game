import { ARENA_ONLY_QUESTIONS } from '../src/variants';
import { writeFileSync } from 'node:fs';
const out = 'C:/Users/aku_s/AppData/Local/Temp/claude/s/482747618675/scratchpad/rate/';
const rnd = (n: number) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const key: Record<string, { id: string; answer: number[] }> = {};
const items = ARENA_ONLY_QUESTIONS.map((q, n) => {
  const k = `Q${String(n + 1).padStart(3, '0')}`;
  if (q.type === 'choice' || q.type === 'multi') {
    const order = rnd(q.choices.length);
    const ans = q.type === 'choice' ? [q.answer] : q.answers;
    key[k] = { id: q.id, answer: ans.map(a => order.indexOf(a)).sort() };
    return { key: k, type: q.type, text: q.text, choices: order.map(i => q.choices[i]), pick: q.type === 'multi' ? ans.length : 1 };
  }
  key[k] = { id: q.id, answer: [] };
  return { key: k, type: q.type, text: q.text, ...(q.type === 'order' ? { items: q.items } : { pairs: (q as any).pairs }) };
});
const types: Record<string, number> = {};
for (const q of ARENA_ONLY_QUESTIONS) types[q.type] = (types[q.type] ?? 0) + 1;
console.log(types, items.length);
const per = Math.ceil(items.length / 3);
for (let i = 0; i < 3; i++) writeFileSync(`${out}part${i + 1}.json`, JSON.stringify(items.slice(i * per, (i + 1) * per), null, 1));
writeFileSync(`${out}key.json`, JSON.stringify(key));
