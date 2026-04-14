/**
 * @file games/roguelike.js
 * ✅ FIX: Eliminado "export" — clase global accesible desde script.js
 */

const TILE = { SUELO: 0, PARED: 1, ENTRADA: 2, SALIDA: 3 };
const DIR  = { UP: [0,-1], DOWN: [0,1], LEFT: [-1,0], RIGHT: [1,0] };

const COLORES_TILE = {
  [TILE.SUELO]:   '#111827',
  [TILE.PARED]:   '#374151',
  [TILE.ENTRADA]: '#1e3a5f',
  [TILE.SALIDA]:  '#14532d',
};

function generarMazmorra(cols, filas) {
  const grid = Array.from({ length: filas }, () => Array(cols).fill(TILE.PARED));

  function tallarRect(x, y, w, h) {
    for (let fy = y; fy < y + h; fy++)
      for (let fx = x; fx < x + w; fx++)
        grid[fy][fx] = TILE.SUELO;
  }

  function tallarCorredor(x1, y1, x2, y2) {
    let cx = x1, cy = y1;
    while (cx !== x2) { grid[cy][cx] = TILE.SUELO; cx += cx < x2 ? 1 : -1; }
    while (cy !== y2) { grid[cy][cx] = TILE.SUELO; cy += cy < y2 ? 1 : -1; }
  }

  const habitaciones = [];
  for (let i = 0; i < 12; i++) {
    const rw = 3 + Math.floor(Math.random() * 4);
    const rh = 3 + Math.floor(Math.random() * 3);
    const rx = 1 + Math.floor(Math.random() * (cols - rw - 2));
    const ry = 1 + Math.floor(Math.random() * (filas - rh - 2));
    const overlap = habitaciones.some(r =>
      rx < r.x+r.w+1 && rx+rw > r.x-1 && ry < r.y+r.h+1 && ry+rh > r.y-1
    );
    if (!overlap) {
      tallarRect(rx, ry, rw, rh);
      habitaciones.push({ x: rx, y: ry, w: rw, h: rh });
    }
  }

  for (let i = 1; i < habitaciones.length; i++) {
    const a = habitaciones[i-1], b = habitaciones[i];
    tallarCorredor(
      a.x + Math.floor(a.w/2), a.y + Math.floor(a.h/2),
      b.x + Math.floor(b.w/2), b.y + Math.floor(b.h/2)
    );
  }

  // Fallback: si no hay habitaciones suficientes, crear al menos 2
  if (habitaciones.length < 2) {
    tallarRect(1, 1, 4, 3);
    tallarRect(cols-5, filas-4, 4, 3);
    habitaciones.push({ x: 1, y: 1, w: 4, h: 3 });
    habitaciones.push({ x: cols-5, y: filas-4, w: 4, h: 3 });
    tallarCorredor(3, 2, cols-3, filas-2);
  }

  const primera = habitaciones[0];
  const ultima  = habitaciones[habitaciones.length - 1];
  grid[primera.y + 1][primera.x + 1] = TILE.ENTRADA;
  grid[ultima.y  + 1][ultima.x  + 1] = TILE.SALIDA;

  return { grid, habitaciones, primera, ultima };
}

class Entidad {
  constructor(x, y, tipo) {
    this.x = x; this.y = y;
    this.tipo = tipo;
    this.hp   = tipo === 'jugador' ? 10 : 2;
    this.maxHp = this.hp;
    this.vivo = true;
    this._tickTimer = 0;
    this._velocidad = tipo === 'enemigo' ? 800 : 0;
  }

  moverHacia(tx, ty, grid, cols, filas) {
    const dx = Math.sign(tx - this.x);
    const dy = Math.sign(ty - this.y);
    const candidatos = [];
    if (dx !== 0) candidatos.push([this.x + dx, this.y]);
    if (dy !== 0) candidatos.push([this.x, this.y + dy]);
    if (Math.random() < 0.2) candidatos.reverse();

    for (const [nx, ny] of candidatos) {
      if (nx >= 0 && nx < cols && ny >= 0 && ny < filas && grid[ny][nx] !== TILE.PARED) {
        this.x = nx; this.y = ny;
        return true;
      }
    }
    return false;
  }
}

// ✅ SIN "export" — clase global
class GridRoguelike {
  #canvas; #ctx;
  #cols = 20; #filas = 14;
  #ts   = 16;
  #estado = 'idle';

  #grid = []; #habitaciones = [];
  #jugador = null;
  #enemigos = [];
  #oleada   = 0;
  #rafId    = null;
  #ultimoTick = 0;
  #TICK = 120;

  constructor(canvas) {
    this.#canvas = canvas;
    this.#ctx    = canvas.getContext('2d');
    canvas.width  = this.#cols  * this.#ts;
    canvas.height = this.#filas * this.#ts;
    canvas.style.imageRendering = 'pixelated';

    window.addEventListener('keydown', e => this.#onKey(e));
    canvas.addEventListener('touchstart', e => this.#onTouch(e), { passive: false });
  }

  iniciar() {
    this.#oleada = 1;
    this.#generarNivel();
    this.#estado = 'corriendo';
    this.#loop(performance.now());
  }

  #generarNivel() {
    const { grid, habitaciones, primera } = generarMazmorra(this.#cols, this.#filas);
    this.#grid  = grid;
    this.#habitaciones = habitaciones;
    this.#jugador = new Entidad(primera.x + 1, primera.y + 1, 'jugador');
    this.#spawnEnemigos();
  }

  #spawnEnemigos() {
    this.#enemigos = [];
    const cantidad = 2 + this.#oleada * 2;
    const habs = this.#habitaciones.slice(1);
    if (habs.length === 0) return;

    for (let i = 0; i < cantidad; i++) {
      const h = habs[Math.floor(Math.random() * habs.length)];
      const e = new Entidad(
        h.x + 1 + Math.floor(Math.random() * Math.max(1, h.w - 1)),
        h.y + 1 + Math.floor(Math.random() * Math.max(1, h.h - 1)),
        'enemigo'
      );
      e._velocidad = Math.max(200, 800 - this.#oleada * 60);
      this.#enemigos.push(e);
    }
  }

  #loop(ts) {
    if (this.#estado !== 'corriendo') return;
    const delta = ts - this.#ultimoTick;
    if (delta >= this.#TICK) {
      this.#actualizarEnemigos(ts);
      this.#ultimoTick = ts;
    }
    this.#dibujar();
    this.#rafId = requestAnimationFrame(ts2 => this.#loop(ts2));
  }

  #actualizarEnemigos(ts) {
    const j = this.#jugador;
    for (const e of this.#enemigos) {
      if (!e.vivo) continue;
      e._tickTimer += this.#TICK;
      if (e._tickTimer < e._velocidad) continue;
      e._tickTimer = 0;

      if (e.x === j.x && e.y === j.y) {
        j.hp--;
      } else {
        e.moverHacia(j.x, j.y, this.#grid, this.#cols, this.#filas);
        if (e.x === j.x && e.y === j.y) j.hp--;
      }
    }
    if (j.hp <= 0) { this.#estado = 'muerto'; this.#terminar(); }
  }

  #onKey(e) {
    if (this.#estado !== 'corriendo') return;
    const map = {
      ArrowUp:'UP', ArrowDown:'DOWN', ArrowLeft:'LEFT', ArrowRight:'RIGHT',
      w:'UP', s:'DOWN', a:'LEFT', d:'RIGHT',
      W:'UP', S:'DOWN', A:'LEFT', D:'RIGHT',
    };
    const dir = map[e.key];
    if (!dir) return;
    e.preventDefault();
    this.#moverJugador(...DIR[dir]);
  }

  #onTouch(e) {
    e.preventDefault();
    if (!this._touchStart) {
      this._touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      return;
    }
    const dx = e.touches[0].clientX - this._touchStart.x;
    const dy = e.touches[0].clientY - this._touchStart.y;
    this._touchStart = null;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.#moverJugador(Math.sign(dx), 0);
    } else {
      this.#moverJugador(0, Math.sign(dy));
    }
  }

  #moverJugador(dx, dy) {
    const j = this.#jugador;
    const nx = j.x + dx, ny = j.y + dy;
    if (nx < 0 || nx >= this.#cols || ny < 0 || ny >= this.#filas) return;
    if (this.#grid[ny][nx] === TILE.PARED) return;

    const enemigo = this.#enemigos.find(e => e.vivo && e.x === nx && e.y === ny);
    if (enemigo) {
      enemigo.hp--;
      if (enemigo.hp <= 0) enemigo.vivo = false;
      const rect = this.#canvas.getBoundingClientRect();
      particleEngine?.explotar(
        rect.left + nx * this.#ts,
        rect.top  + ny * this.#ts,
        enemigo.vivo ? 'error' : 'gold', 15
      );
      return;
    }

    j.x = nx; j.y = ny;

    if (this.#grid[ny][nx] === TILE.SALIDA) {
      this.#oleada++;
      if (this.#oleada > 5) { this.#estado = 'victoria'; this.#terminar(); return; }
      j.hp = Math.min(j.maxHp, j.hp + 2);
      this.#generarNivel();
      particleEngine?.explotar(window.innerWidth/2, window.innerHeight/2, 'gold', 50);
    }
  }

  #dibujar() {
    const ctx = this.#ctx;
    const ts  = this.#ts;
    ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height);

    for (let fy = 0; fy < this.#filas; fy++) {
      for (let fx = 0; fx < this.#cols; fx++) {
        ctx.fillStyle = COLORES_TILE[this.#grid[fy][fx]] ?? '#000';
        ctx.fillRect(fx*ts, fy*ts, ts, ts);
      }
    }

    for (const e of this.#enemigos) {
      if (!e.vivo) continue;
      const pct = e.hp / e.maxHp;
      ctx.fillStyle = `rgba(239,68,68,${0.4 + 0.6*pct})`;
      ctx.fillRect(e.x*ts+2, e.y*ts+2, ts-4, ts-4);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(e.x*ts+1, e.y*ts+ts-4, ts-2, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(e.x*ts+1, e.y*ts+ts-4, (ts-2)*pct, 3);
    }

    const j = this.#jugador;
    ctx.fillStyle = '#34d399';
    ctx.fillRect(j.x*ts+2, j.y*ts+2, ts-4, ts-4);

    // HUD
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(2, 2, 82, 10);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(2, 2, 82 * (j.hp / j.maxHp), 10);
    ctx.fillStyle = '#fff';
    ctx.font      = '8px monospace';
    ctx.fillText(`HP ${j.hp}/${j.maxHp}  Oleada ${this.#oleada}/5`, 4, 11);
  }

  #terminar() {
    cancelAnimationFrame(this.#rafId);
    this.#dibujar();
    this.#canvas.dispatchEvent(new CustomEvent('roguelike:fin', {
      detail: { resultado: this.#estado, oleada: this.#oleada }
    }));
  }
}