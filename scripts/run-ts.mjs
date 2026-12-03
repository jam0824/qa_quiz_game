// src の TypeScript を読みこむ小さなスクリプトを、Vite の仕組みで動かす
// 使い方: node scripts/run-ts.mjs <スクリプトのパス>
import { runnerImport } from 'vite';
await runnerImport(process.argv[2]);
