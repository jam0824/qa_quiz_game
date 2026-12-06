// 画面の演出（揺れ・フラッシュ・ダメージ数字・パーティクルなど）

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** 要素を揺らす */
export function shake(el: HTMLElement, strength = 10, duration = 400) {
  const s = reducedMotion() ? strength / 4 : strength;
  const frames = [0, -1, 1, -0.8, 0.8, -0.5, 0.5, -0.2, 0].map(k => ({ transform: `translate(${k * s}px, ${(k * s) / 3}px)` }));
  return el.animate(frames, { duration, easing: 'linear' }).finished;
}

/** 画面全体を一瞬染める */
export function screenFlash(container: HTMLElement, color: string, duration = 350) {
  const flash = document.createElement('div');
  flash.className = 'screen-flash';
  flash.style.background = color;
  container.appendChild(flash);
  const anim = flash.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration, easing: 'ease-out' });
  return anim.finished.then(() => flash.remove());
}

/** ダメージ数字などを跳ねさせて出す */
/** 文字の代わりに出す絵（戦闘の書き文字）。登録されていれば、popText・slamText・setText は文字を絵にする（絵が無ければ null で、文字のまま） */
let textArt: ((text: string, className: string) => string | null) | null = null;
export const useTextArt = (fn: (text: string, className: string) => string | null) => {
  textArt = fn;
};
/** 文字を入れる。絵があれば絵を並べ（.art）、読み上げには文字を渡す */
export function setText(el: HTMLElement, text: string, className = '') {
  const html = textArt?.(text, className);
  if (!html) {
    el.textContent = text;
    return;
  }
  el.innerHTML = html;
  el.classList.add('art');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', text);
}
export function popText(container: HTMLElement, text: string, x: number, y: number, className: string) {
  const el = document.createElement('div');
  el.className = `pop-text ${className}`;
  setText(el, text, className);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  container.appendChild(el);
  const rise = reducedMotion() ? 10 : 60;
  const anim = el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 },
      { transform: 'translate(-50%, -80%) scale(1.25)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%, -70%) scale(1)', opacity: 1, offset: 0.35 },
      { transform: `translate(-50%, calc(-70% - ${rise}px)) scale(1)`, opacity: 0 },
    ],
    { duration: 1100, easing: 'ease-out' },
  );
  return anim.finished.then(() => el.remove());
}

/** 一時的な飾りの要素を置き、アニメーションが終わったら消す */
function fx(container: HTMLElement, className: string, x: number, y: number, size: number, frames: Keyframe[], o: KeyframeAnimationOptions) {
  const el = document.createElement('div');
  el.className = className;
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
  container.appendChild(el);
  return el.animate(frames, o).finished.then(() => el.remove());
}

/**
 * 大きな文字を上から叩きつける（「正解！」など）。
 * landed は文字が着地した瞬間に解決する（そこで揺れや衝撃波を合わせる）。done は文字が消えたとき
 */
export function slamText(container: HTMLElement, text: string, x: number, y: number, className: string, hold = 420) {
  const el = document.createElement('div');
  el.className = `slam-text ${className}`;
  setText(el, text, className);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  container.appendChild(el);
  const LAND = 130;
  const total = LAND + hold + 220;
  const at = (ms: number) => ms / total;
  const anim = el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(3.4) rotate(-10deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(.92) rotate(-4deg)', opacity: 1, offset: at(LAND), easing: 'ease-out' },
      { transform: 'translate(-50%, -50%) scale(1.08) rotate(-4deg)', opacity: 1, offset: at(LAND + 70) },
      { transform: 'translate(-50%, -50%) scale(1) rotate(-4deg)', opacity: 1, offset: at(LAND + hold) },
      { transform: 'translate(-50%, -80%) scale(1.25) rotate(-4deg)', opacity: 0 },
    ],
    { duration: total, easing: 'ease-in' },
  );
  return { landed: wait(LAND), done: anim.finished.then(() => el.remove()) };
}

/** 衝撃波の輪を広げる */
export function shockwave(container: HTMLElement, x: number, y: number, size: number, color = 'rgba(255, 240, 160, .95)') {
  if (reducedMotion()) return Promise.resolve();
  return fx(container, 'shockwave', x, y, size, [
    { transform: 'translate(-50%, -50%) scale(.1)', opacity: 1, borderColor: color },
    { transform: 'translate(-50%, -50%) scale(1)', opacity: 0, borderColor: color },
  ], { duration: 480, easing: 'cubic-bezier(.1, .7, .3, 1)' });
}

/** 集中線（中心へ向かう放射状の線）を一瞬出す */
export function speedLines(container: HTMLElement, x: number, y: number, size: number) {
  if (reducedMotion()) return Promise.resolve();
  return fx(container, 'speed-lines', x, y, size, [
    { transform: 'translate(-50%, -50%) scale(1.25) rotate(0deg)', opacity: 0 },
    { transform: 'translate(-50%, -50%) scale(1) rotate(4deg)', opacity: 1, offset: 0.2 },
    { transform: 'translate(-50%, -50%) scale(.95) rotate(8deg)', opacity: 0 },
  ], { duration: 520, easing: 'ease-out' });
}

/** 攻撃が当たった所を光らせる（星形の閃光） */
export function impact(container: HTMLElement, x: number, y: number, size: number, critical = false) {
  return fx(container, `impact${critical ? ' critical' : ''}`, x, y, size, [
    { transform: 'translate(-50%, -50%) scale(.2) rotate(0deg)', opacity: 1 },
    { transform: 'translate(-50%, -50%) scale(1) rotate(25deg)', opacity: 1, offset: 0.35 },
    { transform: 'translate(-50%, -50%) scale(1.3) rotate(40deg)', opacity: 0 },
  ], { duration: 300, easing: 'ease-out' });
}

/** 敵を斬る線のエフェクト */
export function slash(container: HTMLElement, x: number, y: number, size: number, critical: boolean, count = critical ? 3 : 1, gap = 90) {
  const done: Promise<void>[] = [];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = `slash${critical ? ' critical' : ''}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = `${size}px`;
    const angle = count === 1 ? -30 : -40 + (i * 80) / (count - 1);
    container.appendChild(el);
    const anim = el.animate(
      [
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(0)`, opacity: 1 },
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1.05)`, opacity: 0 },
      ],
      { duration: 320, delay: i * gap, easing: 'ease-out', fill: 'backwards' },
    );
    done.push(anim.finished.then(() => el.remove()));
  }
  return Promise.all(done);
}

/** 文字を1文字ずつ出す。クリックかキーで全文を一気に出せる */
export function typewriter(el: HTMLElement, text: string, msPerChar = 28): Promise<void> {
  return new Promise(resolve => {
    if (reducedMotion() || msPerChar <= 0) {
      el.textContent = text;
      resolve();
      return;
    }
    let i = 0;
    el.textContent = '';
    const finish = () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', finish);
      window.removeEventListener('keydown', finish);
      el.textContent = text;
      resolve();
    };
    const timer = setInterval(() => {
      i++;
      el.textContent = text.slice(0, i);
      if (i >= text.length) finish();
    }, msPerChar);
    window.addEventListener('pointerdown', finish, { once: true });
    window.addEventListener('keydown', finish, { once: true });
  });
}

// ===== パーティクル（キャンバスに四角いドットを飛ばす） =====
type Particle = { x: number; y: number; vx: number; vy: number; size: number; color: string; life: number; maxLife: number; gravity: number; round?: boolean };

export class ParticleLayer {
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private running = false;
  private lastTime = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** 1点から四方に散らす */
  burst(x: number, y: number, colors: string[], count: number, speed = 6) {
    const n = reducedMotion() ? Math.ceil(count / 4) : count;
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random());
      this.add({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 2, size: 3 + Math.random() * 5, color: colors[i % colors.length], life: 0, maxLife: 35 + Math.random() * 25, gravity: 0.25, round: true });
    }
  }

  /** 画像の見た目どおりにドットへ分解して、上へ散らす（敵を倒したとき） */
  dissolve(img: HTMLImageElement, rect: { x: number; y: number; width: number; height: number }) {
    const step = reducedMotion() ? 24 : 6;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(rect.width));
    off.height = Math.max(1, Math.round(rect.height));
    const octx = off.getContext('2d', { willReadFrequently: true })!;
    let data: Uint8ClampedArray;
    try {
      // 絵が読みこめていない（壊れた画像）ときは drawImage が例外を投げる
      octx.drawImage(img, 0, 0, off.width, off.height);
      data = octx.getImageData(0, 0, off.width, off.height).data;
    } catch {
      // 画像を読めないときは、色を決めて散らす
      this.burst(rect.x + rect.width / 2, rect.y + rect.height / 2, ['#f08a4b', '#9b5de5', '#7bd389'], 120, 8);
      return;
    }
    for (let py = 0; py < off.height; py += step) {
      for (let px = 0; px < off.width; px += step) {
        const k = (py * off.width + px) * 4;
        if (data[k + 3] < 128) continue;
        const delay = (off.height - py) / off.height; // 下から順に崩れる
        this.add({
          x: rect.x + px, y: rect.y + py,
          vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 3,
          size: step, color: `rgb(${data[k]},${data[k + 1]},${data[k + 2]})`,
          life: -delay * 40, maxLife: 60 + Math.random() * 30, gravity: -0.03,
        });
      }
    }
  }

  private add(p: Particle) {
    this.particles.push(p);
    if (!this.running) {
      this.running = true;
      this.lastTime = performance.now();
      requestAnimationFrame(t => this.tick(t));
    }
  }

  private tick(now: number) {
    const { ctx } = this;
    // 60fps の1フレームを1として進める。画面の更新が遅い・速い環境でも同じ速さで動く
    const dt = Math.min(Math.max((now - this.lastTime) / (1000 / 60), 0), 10);
    this.lastTime = now;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    this.particles = this.particles.filter(p => p.life < p.maxLife);
    for (const p of this.particles) {
      p.life += dt;
      if (p.life < 0) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
    if (this.particles.length > 0) requestAnimationFrame(t => this.tick(t));
    else this.running = false;
  }
}
