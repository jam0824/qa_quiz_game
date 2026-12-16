// 世界地図の画面
import { asset } from './html';
import { REGIONS, regionOf, type Region } from './content';
import type { GenreId, ShelfId } from './questions';
import { finalUnlocked, MAIN_REGIONS, regionCards, bossCountsForExam, examNeeds, nextRank } from './progress';
import { regionOpen, regionHint, openShelves, dungeonOpen } from './unlock';
import { save, screen } from './app';
import { render } from './screen';
import { LEVEL_CLASS, mark, btn, backBtn } from './parts';
import { guild } from './guildView';
import { route, bossIntro } from './questView';
import { dungeonGate, abyssGate } from './dungeonView';
import { abyssOpen, ABYSS_FLOORS } from './dungeon';

// ===== 9 世界地図 =====
type MapPin = GenreId | 'final' | 'dungeon' | 'abyss';
let mapSelected: MapPin = 'basic';
/** 地下迷宮の、世界地図の上の位置（%） */
const DUNGEON_PIN = { x: 36, y: 47 };
/** 奈落の大迷宮：地図の左下の崖の下の遺跡（ほかのピンから離れていて、名札が重ならない） */
const ABYSS_PIN = { x: 12, y: 78 };
/** 言の葉の書庫（地図の絵に描いていないので、建物の絵を重ねる） */
export const LIBRARY = regionOf('terms');
/** 書庫の棚（世界地図の並び） */
export const SHELF_IDS: ShelfId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
const LEVEL_NOTE: Record<Region['level'], string> = {
  入門: '入門（まずはここ）',
  中級: '中級（専門分野）',
  上級: '上級（応用編）',
  用語: '用語（入門と同じ強さ。いつでも挑める）',
};

/**
 * ギルドから地図を開くときに選んでおく場所。前に選んでいた地域のボスを倒し終えていて、次の昇格試験のボスに数える地域（王冠）があれば、そこを選ぶ。
 * スマホの地図は選んだ場所へ流して開くので、倒し終えた地域を選んだままだと、王冠の地域が画面の外にあって見えなかった（61回目のプレイテスト）。
 * 倒していない地域を選んでいたら（周回・寄り道の途中）、そのまま
 */
export function guildMapPin(): MapPin {
  const last = mapSelected;
  const done = last !== 'final' && last !== 'dungeon' && last !== 'abyss' && save.bosses.includes(last);
  const next = REGIONS.find(r => regionOpen(save, r.genre) && bossCountsForExam(save, r.genre) === true);
  return done && next ? next.genre : last;
}

export function worldMap(selected: MapPin = mapSelected) {
  mapSelected = selected;
  const bossState = (r: Region) => (save.bosses.includes(r.genre) ? 'cleared' : 'locked');
  const finalOpen = finalUnlocked(save);
  const mainBeaten = MAIN_REGIONS.filter(g => save.bosses.includes(g)).length;
  // 最後のルートコーズを開くのに、まだボスを倒していない地域（地図の札と下の窓で、どこを倒せばいいか名前で出す。
  // 「6地域のボスを倒すと開く」だけでは、上の「ボス撃破 7 / 9」と数が合わず、どの6地域か分からなかった。36回目のプレイテスト）
  const finalLeft = REGIONS.filter(r => MAIN_REGIONS.includes(r.genre) && !save.bosses.includes(r.genre)).map(r => r.place);
  const r = selected === 'final' || selected === 'dungeon' || selected === 'abyss' ? undefined : regionOf(selected);
  const open = r ? regionOpen(save, r.genre) : true;
  const cards = (reg: Region) => regionCards(save, reg.genre);
  const dOpen = dungeonOpen(save);
  // 奈落は、10階の迷宮を踏破するまで地図に出さない（霧の札も出さない。踏破したときに「次が開いた」と分かるように）
  const aOpen = abyssOpen(save);
  const abyssBest = save.tally.abyssBest;
  const abyssState = save.abyssPause ? `地下${save.abyssPause.floor}階の手前で中断中` : abyssBest >= ABYSS_FLOORS ? '✔ 踏破' : abyssBest ? `最深 地下${abyssBest}階` : 'まだもぐっていない';
  // 閉じた地域も霧をかけて見せ、開き方の手がかりを出す
  // 最後のルートコーズを倒したあとは、まだボスを倒していない地域（たいていは言の葉の書庫）の札を光らせて「ボスまだ」と出す。
  // 上の「ボス撃破 8 / 9」の残り1体がどこか、地図で分からなかったため（36・37回目のプレイテスト）
  const remain = (g: Region) => save.finalDefeated && bossState(g) !== 'cleared';
  // 次の昇格試験のボスに数える地域には、ギルドの名札と同じ王冠を付け、選んだときに数えるかどうかを1行で言う
  // （ギルドは「ボス あと1体」とだけ言い、数えない港町・水晶の森で回り道をしていた。60回目のプレイテスト）
  const examBoss = (g: Region) => bossCountsForExam(save, g.genre);
  const examNote = (g: Region) => {
    const counts = examBoss(g);
    if (counts === null) return '';
    return counts
      ? `<p class="m-note">${mark('crown')}ここのボスは、${nextRank(save.rank)}ランクの昇格試験のボスに数える（あと${examNeeds(save)!.bosses}体）</p>`
      : '<p class="m-note">ここのボスは、昇格試験のボスには数えない</p>';
  };
  const pin = (g: Region) => regionOpen(save, g.genre)
    ? `<button class="m-pin ${bossState(g)}${remain(g) ? ' remain' : ''}${g.genre === selected ? ' selected' : ''}" style="left:${g.x}%;top:${g.y}%" data-act="pin" data-genre="${g.genre}">
        <span class="m-pin-genre"><i class="m-lv lv-${LEVEL_CLASS[g.level]}">${g.level}</i>${g.genre === 'terms' ? g.place : g.label}${examBoss(g) ? `<span class="m-pin-crown" role="img" aria-label="昇格試験のボス">${mark('crown')}</span>` : ''}</span>
        <span class="m-pin-state">${g.genre === 'terms' ? `棚 ${openShelves(save).length} / ${SHELF_IDS.length}・` : ''}${bossState(g) === 'cleared' ? '✔ ボス撃破' : remain(g) ? 'ボスまだ' : `カード ${cards(g)} / 4`}</span>
      </button>`
    : `<i class="m-fog" style="left:${g.x}%;top:${g.y}%"></i><button class="m-pin fog${g.genre === selected ? ' selected' : ''}" style="left:${g.x}%;top:${g.y}%" data-act="pin" data-genre="${g.genre}">
        <span class="m-pin-genre">${mark('lock')}${g.place}</span><span class="m-pin-state">霧に包まれている</span>
      </button>`;
  const side = () => {
    if (r && !open) return `
      <div class="m-side-label">霧に包まれた地域</div>
      <h3>${r.place}</h3>
      <div class="m-side-place">${r.label}（${r.level}）</div>
      <p class="m-maphint">${regionHint(r.genre)}</p>`;
    if (r?.genre === 'terms') return `
      <div class="m-side-label">選んでいる場所</div>
      <h3>${r.place}</h3>
      <div class="m-side-place">シラバスの用語が集まる書庫</div>
      <dl class="m-dl"><dt>難しさ</dt><dd>${LEVEL_NOTE[r.level]}</dd><dt>出題</dt><dd>${r.src}</dd><dt>棚</dt><dd>${openShelves(save).length} / ${SHELF_IDS.length}（地域が開くと増える）</dd><dt>カード</dt><dd>クエストの敵 ${cards(r)} / 4</dd><dt>ボス</dt><dd>${bossState(r) === 'cleared' ? '撃破' : 'まだ'}</dd></dl>
      ${examNote(r)}
      ${btn('go', 'この書庫へ', 'big-button', 'data-focus')}`;
    if (r) return `
      <div class="m-side-label">選んでいる地域</div>
      <h3>${r.label}</h3>
      <div class="m-side-place">${r.place}</div>
      <dl class="m-dl"><dt>難しさ</dt><dd>${LEVEL_NOTE[r.level]}</dd><dt>出題</dt><dd>${r.src}</dd><dt>カード</dt><dd>クエストの敵 ${cards(r)} / 4</dd><dt>ボス</dt><dd>${bossState(r) === 'cleared' ? '撃破' : 'まだ'}</dd></dl>
      ${examNote(r)}
      ${r.level !== '入門' && !save.bosses.includes('basic') ? '<p class="m-note">はじめてなら、まずは「テストの基礎」がおすすめ</p>' : ''}
      ${btn('go', 'この地域へ', 'big-button', 'data-focus')}`;
    if (selected === 'dungeon') return `
      <div class="m-side-label">ノンジャンル</div>
      <h3>地下迷宮</h3>
      <div class="m-side-place">忘れられた地下迷宮（10階）</div>
      ${dOpen ? `<dl class="m-dl"><dt>出題</dt><dd>全部のジャンル</dd><dt>最深</dt><dd>${save.tally.dungeonBest ? `地下${save.tally.dungeonBest}階まで突破${save.tally.dungeonVows ? `（誓約${save.tally.dungeonVows}つで踏破）` : ''}` : 'まだ'}</dd></dl>
      ${/* 細かい決まり（扉・遺物・預かりの賞金）は、入口と各部屋で、初めてのときに出す（地図では長文を読ませていた。docs/usability.md、2026-12-08） */ ''}
      <p class="m-note">10階の迷宮の主を目指す。HPは階をまたいで持ち越し</p>
      ${btn('dungeon', '迷宮の入口へ', 'big-button', 'data-focus')}`
      : `<p class="m-maphint">入口の場所は、古い地図に描かれているらしい。ギルドの交換所で売られているとか……</p>`}`;
    if (selected === 'abyss') return `
      <div class="m-side-label">ノンジャンル</div>
      <h3>奈落の大迷宮</h3>
      <div class="m-side-place">崖の下の縦穴（50階）</div>
      <dl class="m-dl"><dt>出題</dt><dd>全部のジャンル</dd><dt>最深</dt><dd>${abyssBest ? (abyssBest >= ABYSS_FLOORS ? '踏破' : `地下${abyssBest}階まで突破`) : 'まだ'}</dd></dl>
      <p class="m-note">50階の奈落の王を目指す。10階ごとの主を倒すとHPが全回復し、そこで中断できる</p>
      ${btn('abyss', '奈落の入口へ', 'big-button', 'data-focus')}`;
    return `
      <div class="m-side-label">世界の中心</div>
      <h3>最後のルートコーズ</h3>
      <div class="m-side-place">バグの大元</div>
      <dl class="m-dl"><dt>出題</dt><dd>8つの分野の全部（書庫の用語は出ない）</dd><dt>開く条件</dt><dd>ランクで開く6地域のボスを倒す（${mainBeaten} / 6）</dd></dl>
      ${/* 残りの地域は、縦持ちでも出る1行で名前を並べる（縦持ちでは上の表を出さない） */ ''}
      ${finalLeft.length ? `<p class="m-maphint">残りは${finalLeft.join('・')}のボス</p>` : ''}
      ${finalOpen ? btn('final', '挑む', 'big-button', 'data-focus') : ''}`;
  };
  render('map', `
    <div class="m-mapscroll"><div class="m-map">
    <img class="m-bg" src="${asset(mapArt())}" alt="">
    <img class="m-landmark" src="${asset('landmark_library.webp')}" style="left:${LIBRARY.x}%;top:${LIBRARY.y}%" alt="">
    ${REGIONS.map(pin).join('')}
    ${dOpen ? '' : `<i class="m-fog" style="left:${DUNGEON_PIN.x}%;top:${DUNGEON_PIN.y}%"></i>`}<button class="m-pin dungeon${dOpen ? '' : ' fog'}${selected === 'dungeon' ? ' selected' : ''}" style="left:${DUNGEON_PIN.x}%;top:${DUNGEON_PIN.y}%" data-act="pin" data-genre="dungeon"><span class="m-pin-genre">${dOpen ? '<i class="m-lv lv-hard">全</i>地下迷宮' : `${mark('lock')}地下への入口？`}</span><span class="m-pin-state">${dOpen ? (save.tally.dungeonBest ? `最深 地下${save.tally.dungeonBest}階` : 'まだもぐっていない') : '霧に包まれている'}</span></button>
    ${aOpen ? `<button class="m-pin abyss${selected === 'abyss' ? ' selected' : ''}" style="left:${ABYSS_PIN.x}%;top:${ABYSS_PIN.y}%" data-act="pin" data-genre="abyss"><span class="m-pin-genre"><i class="m-lv lv-hard">全</i>奈落の大迷宮</span><span class="m-pin-state">${abyssState}</span></button>` : ''}
    <button class="m-pin final${finalOpen ? ' open' : ''}${selected === 'final' ? ' selected' : ''}" style="left:50%;top:30%" data-act="pin" data-genre="final"><span class="m-pin-genre">最後のルートコーズ</span><span class="m-pin-state">${save.finalDefeated ? '✔ 撃破' : finalOpen ? '挑める！' : `${mark('lock')}${finalLeft.length === 1 ? `${finalLeft[0]}のボスを倒すと開く` : `あと${finalLeft.length}地域のボスを倒すと開く`}`}</span></button>
    </div></div>
    <button class="m-map-more left" type="button" hidden></button><button class="m-map-more right" type="button" hidden></button>
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">世界地図</div><div class="m-progress">ボス撃破 ${save.bosses.length} / ${REGIONS.length}</div></div>
    <div class="window m-side">${side()}</div>`, {
    back: () => guild(),
    pin: el => worldMap(el.dataset.genre as MapPin),
    go: () => r && open && route(r),
    final: () => bossIntro(null),
    // 一度踏破したら、誓約を選ぶ入口の画面を挟む
    // 入口の画面で、準備を買い、誓約を立て（一度踏破してから）、踏破者の石碑を見てから潜る
    dungeon: () => dungeonGate(),
    abyss: () => abyssGate(),
  }, () => {
    // スマホの地図は横に流すので、選んでいる地域が見える位置にしておく
    const scroller = screen.querySelector<HTMLElement>('.m-mapscroll');
    const pin = screen.querySelector<HTMLElement>('.m-pin.selected');
    if (scroller && pin) scroller.scrollLeft = pin.offsetLeft - scroller.clientWidth / 2;
    if (scroller) mapMore(scroller);
  });
}

/**
 * スマホの地図の左右の端に、画面の外にある場所の数を出す（「◀ 2か所」）。押すとその向きへ流す。
 * 地図が画面に収まっている（PC）か、その向きに場所が無ければ出さない
 */
function mapMore(scroller: HTMLElement) {
  const arrows = { left: screen.querySelector<HTMLButtonElement>('.m-map-more.left')!, right: screen.querySelector<HTMLButtonElement>('.m-map-more.right')! };
  const update = () => {
    // 地図を閉じたら、大きさの見張りもやめる
    if (!scroller.isConnected) return void watch.disconnect();
    const view = scroller.getBoundingClientRect();
    const pins = [...scroller.querySelectorAll<HTMLElement>('.m-pin')].map(p => {
      const r = p.getBoundingClientRect();
      return { x: r.left + r.width / 2, crown: !!p.querySelector('.m-pin-crown') };
    });
    const left = pins.filter(p => p.x < view.left);
    const right = pins.filter(p => p.x > view.right);
    arrows.left.hidden = !left.length;
    arrows.right.hidden = !right.length;
    // 昇格試験のボスに数える地域（王冠）が画面の外にあれば、その向きの案内にも王冠を付ける（61回目のプレイテスト）
    const crown = (ps: typeof pins) => (ps.some(p => p.crown) ? mark('crown') : '');
    arrows.left.innerHTML = `◀ ${crown(left)}${left.length}か所`;
    arrows.right.innerHTML = `${crown(right)}${right.length}か所 ▶`;
  };
  arrows.left.onclick = () => scroller.scrollBy({ left: -scroller.clientWidth * 0.8, behavior: 'smooth' });
  arrows.right.onclick = () => scroller.scrollBy({ left: scroller.clientWidth * 0.8, behavior: 'smooth' });
  scroller.addEventListener('scroll', update, { passive: true });
  // 画面の大きさが変わったら（縦持ち・横持ちの切り替えなど）数え直す。開いたときの大きさのまま、外にある場所の案内が出なかった（61回目のプレイテスト）
  const watch = new ResizeObserver(update);
  watch.observe(scroller);
  update();
}

/** 世界地図の絵。最後のルートコーズを倒したら、まん中のバグが消えた地図にする（34回目のプレイテストで、倒したあとも紫のままだった） */
export function mapArt() {
  return save.finalDefeated ? 'map_world_healed.webp' : 'map_world.png';
}
