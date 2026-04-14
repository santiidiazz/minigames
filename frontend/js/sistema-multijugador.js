/**
 * @file sistema-multijugador.js
 * @description Núcleo del frontend multijugador.
 *              Gestiona estado local, WebSocket y ELO.
 */

/* ─── EventBus (pub/sub desacoplado) ─────────────────── */

class EventBus {
  #listeners = new Map();

  /** @param {string} event @param {Function} fn */
  on(event, fn) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, new Set());
    this.#listeners.get(event).add(fn);
    return () => this.#listeners.get(event).delete(fn); // retorna unsub
  }

  /** @param {string} event @param {*} data */
  emit(event, data) {
    this.#listeners.get(event)?.forEach(fn => fn(data));
  }
}

/* ─── Constantes de ligas ────────────────────────────── */

/** @readonly */
const LIGAS = [
  { nombre: 'Hierro',   min: 0,    color: '#8B6F5E', icono: '⛏️' },
  { nombre: 'Bronce',   min: 600,  color: '#C8824A', icono: '🥉' },
  { nombre: 'Plata',    min: 900,  color: '#A9B4C2', icono: '🥈' },
  { nombre: 'Oro',      min: 1200, color: '#F0B429', icono: '🥇' },
  { nombre: 'Platino',  min: 1500, color: '#4FC3F7', icono: '💎' },
  { nombre: 'Diamante', min: 1800, color: '#4DD0E1', icono: '💠' },
  { nombre: 'Maestro',  min: 2100, color: '#BA68C8', icono: '👑' },
  { nombre: 'Retador',  min: 2400, color: '#F44336', icono: '🔥' },
];

/* ─── SistemaMultijugador ────────────────────────────── */

class SistemaMultijugador extends Sistema {
  #ws        = null;
  #wsUrl     = '';
  #reconTimer = null;
  #jugadorActivo = null;

  /** @type {EventBus} */
  bus = new EventBus();

  /** @type {'connecting'|'open'|'closed'} */
  estadoConexion = 'closed';

  /**
   * @param {string} wsUrl  p.ej. 'ws://localhost:8080/ws'
   * @param {string} apiUrl p.ej. 'http://localhost:8080/api'
   */
  constructor(wsUrl, apiUrl = '/api') {
    super();           // hereda jugadores, comentarios, localStorage
    this.#wsUrl = wsUrl;
    this.apiUrl = apiUrl;
  }

  /* ── Conexión WS ───────────────────────────────────── */

  /**
   * Conecta al hub de Go.
   * @param {string} nombreJugador
   * @param {string} [room='global']
   */
  conectar(nombreJugador, room = 'global') {
    if (this.#ws?.readyState === WebSocket.OPEN) return;

    const url = `${this.#wsUrl}?player=${encodeURIComponent(nombreJugador)}&room=${room}`;
    this.#ws = new WebSocket(url);
    this.estadoConexion = 'connecting';
    this.bus.emit('ws:connecting', { nombreJugador, room });

    this.#ws.onopen = () => {
      this.estadoConexion = 'open';
      clearTimeout(this.#reconTimer);
      this.bus.emit('ws:open', { nombreJugador });
    };

    this.#ws.onmessage = ({ data }) => this.#procesarMensaje(data);

    this.#ws.onclose = () => {
      this.estadoConexion = 'closed';
      this.bus.emit('ws:closed', null);
      // Reconexión exponencial
      this.#reconTimer = setTimeout(
        () => this.conectar(nombreJugador, room),
        Math.min(30_000, 1_000 * 2 ** (this._intentos = (this._intentos ?? 0) + 1))
      );
    };

    this.#ws.onerror = err => this.bus.emit('ws:error', err);
  }

  desconectar() {
    clearTimeout(this.#reconTimer);
    this.#ws?.close();
  }

  /**
   * Envía un mensaje al hub (solo si la conexión está abierta).
   * @param {string} type
   * @param {object} payload
   * @param {string} [room]
   */
  enviar(type, payload, room) {
    if (this.#ws?.readyState !== WebSocket.OPEN) return;
    this.#ws.send(JSON.stringify({ type, room, payload }));
  }

  /* ── Procesamiento de mensajes entrantes ───────────── */

  #procesarMensaje(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {
      case 'player_joined':
        this.bus.emit('jugador:entro', msg.payload);
        break;
      case 'player_left':
        this.bus.emit('jugador:salio', msg.payload);
        break;
      case 'record_broken':
        this.bus.emit('record:nuevo', msg.payload);
        break;
      case 'game_move':
        this.bus.emit('juego:movimiento', msg.payload);
        break;
      case 'leaderboard_sync':
        this.bus.emit('leaderboard:actualizado', msg.payload);
        break;
      default:
        this.bus.emit(`ws:${msg.type}`, msg.payload);
    }
  }

  /* ── API REST ──────────────────────────────────────── */

  /** @returns {Promise<object[]>} */
  async fetchLeaderboard() {
    const res = await fetch(`${this.apiUrl}/leaderboard`);
    return res.json();
  }

  /**
   * Registra resultado de partida en el backend y actualiza ELO local.
   * @param {string} nombreGanador
   * @param {string} nombrePerdedor
   * @param {string} juego
   */
  async registrarPartida(nombreGanador, nombrePerdedor, juego) {
    const res = await fetch(`${this.apiUrl}/games/result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ganador: nombreGanador, perdedor: nombrePerdedor, juego }),
    });
    const data = await res.json();
    // Actualizar ELO local
    const g = this.buscarJugador(nombreGanador);
    const p = this.buscarJugador(nombrePerdedor);
    if (g) g.elo = data.nuevoELOGanador;
    if (p) p.elo = data.nuevoELOPerdedor;
    this.guardarEnLocalStorage();
    this.bus.emit('elo:actualizado', data);
    return data;
  }

  /* ── ELO local (preview sin backend) ──────────────── */

  /**
   * Calcula el ELO esperado sin persistirlo.
   * Implementación cliente del algoritmo del servidor.
   * @param {number} eloA @param {number} eloB @param {boolean} aGano
   */
  static calcularELO(eloA, eloB, aGano) {
    const K = 28;
    const exp = 1 / (1 + 10 ** ((eloB - eloA) / 400));
    const delta = Math.round(K * ((aGano ? 1 : 0) - exp));
    return { nuevoA: eloA + delta, nuevoB: eloB - delta, delta };
  }

  /* ── Ligas ─────────────────────────────────────────── */

  /**
   * @param {number} elo
   * @returns {{ nombre: string, color: string, icono: string, progreso: number }}
   */
  static ligaDesde(elo) {
    let liga = LIGAS[0];
    for (const l of LIGAS) {
      if (elo >= l.min) liga = l;
    }
    const idx     = LIGAS.indexOf(liga);
    const next    = LIGAS[idx + 1];
    const progreso = next
      ? Math.round(((elo - liga.min) / (next.min - liga.min)) * 100)
      : 100;
    return { ...liga, progreso };
  }

  /* ── Override: agregar jugador con ELO inicial ─────── */

  /** @param {Jugador} jugador */
  agregarJugador(jugador) {
    jugador.elo = jugador.elo ?? 800; // ELO inicial en Bronce bajo
    return super.agregarJugador(jugador);
  }

  /* ── Jugador activo para los juegos ────────────────── */

  setJugadorActivo(nombre) {
    this.#jugadorActivo = this.buscarJugador(nombre);
    this.bus.emit('jugador:activo', this.#jugadorActivo);
  }

  getJugadorActivo() {
    return this.#jugadorActivo;
  }
}

/* ─── Instancia global ───────────────────────────────── */
const sistemaMP = new SistemaMultijugador(
  `ws://${location.host}/ws`,
  `${location.origin}/api`
);