// 戦闘の画面の要素（index.html の #field・#hud の中）。戦闘の画面のファイルどうしで使う

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const game = $('game');
export const field = $('field');
export const bgImg = $<HTMLImageElement>('fieldBg');
export const enemyWrap = $('enemyWrap');
export const figureEl = $('figure');
export const enemyImg = $<HTMLImageElement>('enemy');
export const speech = $('speech');
export const enemyPlate = $('enemyPlate');
export const comboEl = $('combo');
export const pops = $('pops');
export const sheet = $('examSheet');
/** 昇格試験の試験官（ミーナ）の立ち絵と吹き出し */
export const examinerEl = $('examiner');
export const examinerImg = $<HTMLImageElement>('examinerImg');
export const examinerSay = $('examinerSay');
export const hintEl = $('hint');
export const messageEl = $('messageBody');
export const answersEl = $('answers');
export const handEl = $('hand');
export const intentEl = $('intent');
export const ruleTag = $('ruleTag');
export const vowTag = $('vowTag');
export const placeTag = $('placeTag');
export const relicPanel = $('relicPanel');
export const cardPanel = $('cardPanel');

// ===== 制限時間（左上の円が減っていく） =====
export const timerBox = $('timerBox');
