/**
 * @file particle-engine.js
 * @description Motor de partículas en canvas, tiempo real, 60fps.
 *   Escucha eventos del bus para explosiones contextuales.
 *   Insertar ANTES de cerrar </body>.
 */

class Particula {
  /**
   * @param {number} x @param {number} y
   * @param {string} color @param {'spark'|'trail'|'burst'} tipo
   */
  constructor(x, y, color, tipo = 'spark') {
    this.x  = x;
    this.y  = y;
    this.vx = (Math.random() - 0.5) * (tipo === 'burst' ? 8 : 3);
    this.vy = (Math.random() - 0.5) * (tipo === 'burst' ? 8 : 3) - (tipo === 'spark' ? 2 : 0);
    this.alpha   = 1;
    this.radio   = tipo === 'burst' ? Math.random() * 4 + 2 : Math.random() * 2 + 1;
    this.color   = color;
    this.decay   = tipo === 'trail' ? 0.04 : 0.02 + Math.random() * 0.02;
    this.gravedad = tipo === 'burst' ? 0.15 : 0.05;
    this.friccion = 0.97;
    this.vivo    = true;
  }

  actualizar() {
    this.vy  += this.gravedad;
    this.vx  *= this.friccion;
    this.vy  *= this.friccion;
    this.x   += this.vx;
    this.y   += this.vy;
    this.alpha -= this.decay;
    if (this.alpha <= 0) this.vivo = false;
  }

  /** @param {CanvasRenderingContext2D} ctx */
  dibujar(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.alpha);
    ctx.fillStyle   = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radio, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* ─────────────────────────────────────────────── */

class ParticleEngine {
  #canvas = null;
  #ctx    = null;
  #particulas = [];
  #rafId  = null;
  #mouse  = { x: 0, y: 0, activo: false };
  #ultimoTrail = 0;

  // Paleta por contexto
  static COLORES = {
    ok:      ['#4FC3F7', '#81D4FA', '#B3E5FC'],
    error:   ['#EF9A9A', '#E57373', '#EF5350'],
    gold:    ['#FFD54F', '#FFCA28', '#FFB300'],
    purple:  ['#CE93D8', '#BA68C8', '#AB47BC'],
    neutral: ['#90A4AE', '#78909C', '#607D8B'],
  };

  /**
   * @param {HTMLElement} [contenedor=document.body]
   * @param {EventBus}    [bus]
   */
  constructor(contenedor = document.body, bus = null) {
    this.#canvas = document.createElement('canvas');
    Object.assign(this.#canvas.style, {
      position:      'fixed',
      top:           '0',
      left:          '0',
      width:         '100%',
      height:        '100%',
      pointerEvents: 'none',
      zIndex:        '0',
      opacity:       '0.75',
    });
    contenedor.prepend(this.#canvas);
    this.#ctx = this.#canvas.getContext('2d');

    this.#redimensionar();
    window.addEventListener('resize', () => this.#redimensionar());
    window.addEventListener('mousemove', e => this.#onMouseMove(e));
    window.addEventListener('click',     e => this.#onClick(e));

    // Integración con EventBus
    if (bus) {
      bus.on('record:nuevo',      ({ x, y }) => this.explotar(x ?? innerWidth/2, y ?? innerHeight/3, 'gold',   60));
      bus.on('jugador:entro',     ()           => this.explotar(40,  80,           'ok',     20));
      bus.on('elo:actualizado',   ({ delta })  => {
        if (delta > 0) this.explotar(innerWidth - 60, 80, 'purple', 30);
      });
    }

    this.#loop();
  }

  /* ── API pública ───────────────────────────── */

  /**
   * Explosión controlada en coordenadas de pantalla.
   * @param {number} x @param {number} y
   * @param {'ok'|'error'|'gold'|'purple'|'neutral'} paleta
   * @param {number} cantidad
   */
  explotar(x, y, paleta = 'ok', cantidad = 40) {
    const colores = ParticleEngine.COLORES[paleta] ?? ParticleEngine.COLORES.neutral;
    for (let i = 0; i < cantidad; i++) {
      const color = colores[Math.floor(Math.random() * colores.length)];
      this.#particulas.push(new Particula(x, y, color, 'burst'));
    }
  }

  destruir() {
    cancelAnimationFrame(this.#rafId);
    this.#canvas.remove();
  }

  /* ── Privados ──────────────────────────────── */

  #redimensionar() {
    this.#canvas.width  = innerWidth  * devicePixelRatio;
    this.#canvas.height = innerHeight * devicePixelRatio;
    this.#ctx.scale(devicePixelRatio, devicePixelRatio);
  }

  #onMouseMove(e) {
    this.#mouse = { x: e.clientX, y: e.clientY, activo: true };
    const ahora = performance.now();
    if (ahora - this.#ultimoTrail > 40) {
      const color = ParticleEngine.COLORES.neutral[0];
      for (let i = 0; i < 3; i++) {
        this.#particulas.push(new Particula(e.clientX, e.clientY, color, 'trail'));
      }
      this.#ultimoTrail = ahora;
    }
  }

  #onClick(e) {
    this.explotar(e.clientX, e.clientY, 'ok', 25);
  }

  #loop() {
    this.#rafId = requestAnimationFrame(() => this.#loop());
    const ctx = this.#ctx;
    ctx.clearRect(0, 0, innerWidth, innerHeight);

    // Actualizar y dibujar, eliminar muertas en O(n)
    let i = this.#particulas.length;
    while (i--) {
      const p = this.#particulas[i];
      p.actualizar();
      p.dibujar(ctx);
      if (!p.vivo) this.#particulas.splice(i, 1);
    }
  }
}

const particleEngine = new ParticleEngine(
  document.body,
  typeof sistemaMP !== 'undefined' ? sistemaMP.bus : null
);