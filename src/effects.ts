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
export function popText(container: HTMLElement, text: string, x: number, y: number, className: string) {
  const el = document.createElement('div');
  el.className = `pop-text ${className}`;
  el.textContent = text;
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

/** 敵を斬る線のエフェクト */
export function slash(container: HTMLElement, x: number, y: number, size: number, critical: boolean) {
  const count = critical ? 3 : 1;
  const done: Promise<void>[] = [];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = `slash${critical ? ' critical' : ''}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.width = `${size}px`;
    const angle = -35 + i * 35;
    container.appendChild(el);
    const anim = el.animate(
      [
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(0)`, opacity: 1 },
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.45 },
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1.05)`, opacity: 0 },
      ],
      { duration: 320, delay: i * 90, easing: 'ease-out', fill: 'backwards' },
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
    octx.drawImage(img, 0, 0, off.width, off.height);
    let data: Uint8ClampedArray;
    try {
      data = octx.getImageData(0, 0, off.width, off.height).data;
    } catch {
      // 画像を読めない環境では、色を決めて散らす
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
