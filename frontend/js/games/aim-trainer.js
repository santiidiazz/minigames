/**
 * @file games/aim-trainer.js
 * ✅ FIX: Eliminado "export" — ahora es una clase global accesible desde script.js
 */

const AIM_CONFIG = {
  duracion:   30,
  maxTargets: 6,
  colores:    ['#4FC3F7','#81C784','#FFB74D','#F06292','#CE93D8','#80CBC4'],
};

class Target {
  constructor(canvasW, canvasH, dpr) {
    this.r    = (22 + Math.random() * 18) * dpr;
    const vMax = 2.5 * dpr;
    this.x    = this.r + Math.random() * (canvasW - 2 * this.r);
    this.y    = this.r + Math.random() * (canvasH - 2 * this.r);
    this.vx   = (Math.random() * 2 - 1) * vMax;
    this.vy   = (Math.random() * 2 - 1) * vMax;
    this.ax   = (Math.random() * 0.4 - 0.2) * dpr;
    this.ay   = (Math.random() * 0.4 - 0.2) * dpr;
    this.maxVel  = vMax * 1.8;
    this.color   = AIM_CONFIG.colores[Math.floor(Math.random() * AIM_CONFIG.colores.length)];
    this.nacido  = performance.now();
    this.vida    = 1;
  }

  actualizar(w, h) {
    this.vx = Math.max(-this.maxVel, Math.min(this.maxVel, this.vx + this.ax));
    this.vy = Math.max(-this.maxVel, Math.min(this.maxVel, this.vy + this.ay));
    this.vx *= 0.995;
    this.vy *= 0.995;
    this.x  += this.vx;
    this.y  += this.vy;

    if (this.x - this.r < 0)  { this.x = this.r;     this.vx *= -1; this.ax *= -1; }
    if (this.x + this.r > w)  { this.x = w - this.r; this.vx *= -1; this.ax *= -1; }
    if (this.y - this.r < 0)  { this.y = this.r;     this.vy *= -1; this.ay *= -1; }
    if (this.y + this.r > h)  { this.y = h - this.r; this.vy *= -1; this.ay *= -1; }

    const edad = (performance.now() - this.nacido) / 1000;
    this.vida  = Math.max(0.1, 1 - edad / 8);
  }

  dibujar(ctx, ts) {
    const pulso = 0.85 + 0.15 * Math.sin(ts / 200 + this.nacido);
    ctx.save();
    ctx.globalAlpha = this.vida;
    ctx.strokeStyle = this.color;
    ctx.lineWidth   = 2;

    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r * pulso, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = this.vida * 0.15;
    ctx.fillStyle   = this.color;
    ctx.fill();

    ctx.globalAlpha = this.vida;
    ctx.lineWidth   = 1;
    const cr = this.r * 0.35;
    ctx.beginPath();
    ctx.moveTo(this.x - cr, this.y); ctx.lineTo(this.x + cr, this.y);
    ctx.moveTo(this.x, this.y - cr); ctx.lineTo(this.x, this.y + cr);
    ctx.stroke();
    ctx.restore();
  }

  fueGolpeado(sx, sy) {
    const dx = sx - this.x, dy = sy - this.y;
    return dx * dx + dy * dy <= this.r * this.r;
  }
}

// ✅ SIN "export" — clase global
class AimTrainer {
  #canvas; #ctx; #dpr;
  #targets   = [];
  #rafId     = null;
  #corriendo = false;
  #inicio    = 0;

  stats = { hits: 0, misses: 0, streak: 0, bestStreak: 0 };

  constructor(canvas) {
    this.#canvas = canvas;
    this.#ctx    = canvas.getContext('2d');
    this.#dpr    = devicePixelRatio || 1;
    this.#redimensionar();
    window.addEventListener('resize', () => this.#redimensionar());
    canvas.addEventListener('click', e => this.#onClick(e));
  }

  get restante() {
    return Math.max(0, AIM_CONFIG.duracion - (performance.now() - this.#inicio) / 1000);
  }

  iniciar() {
    this.stats    = { hits: 0, misses: 0, streak: 0, bestStreak: 0 };
    this.#targets = [];
    this.#inicio  = performance.now();
    this.#corriendo = true;
    this.#loop(performance.now());
  }

  detener() {
    this.#corriendo = false;
    cancelAnimationFrame(this.#rafId);
    return this.#calcularResultado();
  }

  #loop(ts) {
    if (!this.#corriendo) return;
    if (this.restante <= 0) {
      this.#corriendo = false;
      const resultado = this.#calcularResultado();
      this.#canvas.dispatchEvent(new CustomEvent('aim:fin', { detail: resultado }));
      return;
    }
    this.#actualizar();
    this.#dibujar(ts);
    this.#rafId = requestAnimationFrame(ts2 => this.#loop(ts2));
  }

  #actualizar() {
    const { width: w, height: h } = this.#canvas;
    while (this.#targets.length < AIM_CONFIG.maxTargets) {
      this.#targets.push(new Target(w, h, this.#dpr));
    }
    for (const t of this.#targets) t.actualizar(w, h);
  }

  #dibujar(ts) {
    const { width: w, height: h } = this.#canvas;
    const ctx = this.#ctx;
    ctx.clearRect(0, 0, w, h);

    // HUD: tiempo restante
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, w, 24 * this.#dpr);
    ctx.fillStyle = '#4FC3F7';
    ctx.font = `${12 * this.#dpr}px monospace`;
    ctx.fillText(
      `⏱ ${this.restante.toFixed(1)}s  |  🎯 ${this.stats.hits}  |  🔥 Streak: ${this.stats.streak}`,
      8 * this.#dpr, 16 * this.#dpr
    );
    ctx.restore();

    for (const t of this.#targets) t.dibujar(ctx, ts);
  }

  #onClick(e) {
    if (!this.#corriendo) return;
    const rect = this.#canvas.getBoundingClientRect();
    const sx   = (e.clientX - rect.left)  * this.#dpr;
    const sy   = (e.clientY - rect.top)   * this.#dpr;

    let golpeado = false;
    for (let i = this.#targets.length - 1; i >= 0; i--) {
      if (this.#targets[i].fueGolpeado(sx, sy)) {
        this.#targets.splice(i, 1);
        this.stats.hits++;
        this.stats.streak++;
        this.stats.bestStreak = Math.max(this.stats.bestStreak, this.stats.streak);
        golpeado = true;
        particleEngine?.explotar(e.clientX, e.clientY, 'ok', 18);
        break;
      }
    }
    if (!golpeado) {
      this.stats.misses++;
      this.stats.streak = 0;
      particleEngine?.explotar(e.clientX, e.clientY, 'error', 8);
    }

    this.#canvas.dispatchEvent(new CustomEvent('aim:stat', { detail: { ...this.stats } }));
  }

  #redimensionar() {
    this.#canvas.width  = this.#canvas.offsetWidth  * this.#dpr;
    this.#canvas.height = this.#canvas.offsetHeight * this.#dpr;
  }

  #calcularResultado() {
    const total     = this.stats.hits + this.stats.misses;
    const precision = total ? Math.round(this.stats.hits / total * 100) : 0;
    const score     = this.stats.hits * 100 + this.stats.bestStreak * 50 - this.stats.misses * 20;
    return { ...this.stats, precision, score };
  }
}