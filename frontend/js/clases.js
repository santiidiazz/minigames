/*
 * clases.js — Base classes + API client
 */

/* ── Clase base Sistema (requerida por SistemaMultijugador) ── */
class Sistema {
  constructor() {
    this.jugadores = [];
  }

  agregarJugador(jugador) {
    this.jugadores.push(jugador);
    return jugador;
  }

  buscarJugador(nombre) {
    return this.jugadores.find(j => j.nombre === nombre) ?? null;
  }

  guardarEnLocalStorage() {
    try {
      localStorage.setItem('jugadores', JSON.stringify(this.jugadores));
    } catch (e) {}
  }

  cargarDesdeLocalStorage() {
    try {
      const data = localStorage.getItem('jugadores');
      if (data) this.jugadores = JSON.parse(data);
    } catch (e) {}
  }
}

/* ── Jugador ── */
class Jugador {
  constructor(id, nombre, edad, pais, elo = 800) {
    this.id     = id;
    this.nombre = nombre;
    this.edad   = edad;
    this.pais   = pais;
    this.elo    = elo;
  }
}

/* ── APIClient ── */
class APIClient {
  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  async crearJugador(nombre, edad, pais) {
    try {
      const res = await fetch(`${this.baseUrl}/api/players`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, edad: parseInt(edad), pais })
      });

      if (!res.ok) {
        const txt = await res.text();
        console.error('Error del servidor:', txt);
        return null;
      }

      const data = await res.json();
      return new Jugador(data.id, data.nombre, data.edad, data.pais, data.elo);
    } catch (error) {
      console.error('crearJugador error:', error);
      return null;
    }
  }

  async obtenerLeaderboard() {
    try {
      const res = await fetch(`${this.baseUrl}/api/leaderboard`);
      if (!res.ok) return [];
      const data = await res.json();
      return data.map(j => new Jugador(j.id, j.nombre, j.edad, j.pais, j.elo));
    } catch (error) {
      console.error('obtenerLeaderboard error:', error);
      return [];
    }
  }

  async registrarResultado(playerId, gameType, score, won) {
    try {
      await fetch(`${this.baseUrl}/api/games/result`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_id: playerId, game_type: gameType, score, won })
      });
    } catch (error) {
      console.error('registrarResultado error:', error);
    }
  }
}

/* ── Instancia global ── */
const api = new APIClient('http://localhost:8080');