/* =============================================
   [SD] Arcade — script.js
   Main UI controller and event handler
   ============================================= */

let currentPlayer = null;

/* ── 1. TOAST NOTIFICATIONS ── */
let toastTimer;
function toast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.className = `toast toast-${type} show`;
  el.innerHTML = `<span class="toast-dot"></span>${msg}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

/* ── 2. SIDEBAR NAVIGATION ── */
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    const sectionId = e.currentTarget.dataset.section;

    if (sectionId === 'juegos' && !currentPlayer) {
      toast('Create or select a player first', 'warn');
      return;
    }

    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    e.currentTarget.classList.add('active');

    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    document.getElementById(sectionId).classList.add('active');

    const titles = {
      'datos':         'Player Management',
      'juegos':        'Arcade',
      'administrador': 'Server Panel (PostgreSQL)'
    };
    document.getElementById('topbarTitle').textContent = titles[sectionId];

    if (sectionId === 'administrador') {
      loadLeaderboard();
    }
  });
});

/* ── 3. PLAYER PROFILE ── */
const btnCreate = document.querySelector('[name="AgregarB"]');
if (btnCreate) {
  btnCreate.addEventListener('click', async () => {
    const name    = document.getElementById('idNombre').value.trim();
    const age     = document.getElementById('idEdad').value;
    const country = document.getElementById('idPais').value;

    if (!name || !age) {
      toast('Please fill in username and age', 'err');
      return;
    }

    btnCreate.textContent = 'Connecting to server...';
    btnCreate.disabled    = true;

    const newPlayer = await api.crearJugador(name, age, country);

    btnCreate.textContent = 'Create Profile';
    btnCreate.disabled    = false;

    if (newPlayer) {
      toast('Player saved to the database!', 'ok');
      document.getElementById('idNombre').value = '';
      document.getElementById('idEdad').value   = '';
      selectPlayer(newPlayer);
    } else {
      toast('Error: Make sure Docker and Go are running', 'err');
    }
  });
}

function selectPlayer(player) {
  currentPlayer = player;

  // Connect WebSocket when player is set
  sistemaMP.setJugadorActivo(player.nombre);
  sistemaMP.conectar(player.nombre, 'global');

  // Listen to bus events for live notifications
  sistemaMP.bus.on('ws:open', () => {
    toast(`Connected as ${player.nombre} 🟢`, 'ok');
    document.getElementById('playerCountNum').textContent = '1';
  });

  sistemaMP.bus.on('jugador:entro', ({ player: p }) => {
    toast(`${p} joined`, 'ok');
  });

  sistemaMP.bus.on('jugador:salio', ({ player: p }) => {
    toast(`${p} disconnected`, 'warn');
  });

  sistemaMP.bus.on('leaderboard:actualizado', () => {
    if (document.getElementById('administrador').classList.contains('active')) {
      loadLeaderboard();
    }
  });

  const ul   = document.getElementById('listaJugadores');
  const rank = SistemaMultijugador.ligaDesde(player.elo);

  ul.innerHTML = `
    <li style="
      background: var(--bg-input);
      padding: 1rem;
      border-radius: 8px;
      border-left: 4px solid ${rank.color};
    ">
      <div style="font-family: var(--font-mono); color: ${rank.color}; font-size: 0.8rem;">
        ${rank.icono} ACTIVE PLAYER — ${rank.nombre.toUpperCase()}
      </div>
      <strong style="font-size: 1.2rem;">${player.nombre}</strong>
      <span style="color: var(--text-muted); font-size: 0.9rem;"> · ${player.elo} ELO</span>
      <br>
      <small style="color: var(--text-muted);">${player.pais} · ${player.edad} years old</small>
      <div style="margin-top: 0.5rem; background: var(--border); border-radius: 4px; height: 6px; overflow: hidden;">
        <div style="width: ${rank.progreso}%; height: 100%; background: ${rank.color}; transition: width 0.5s;"></div>
      </div>
      <small style="color: var(--text-muted); font-family: var(--font-mono);">
        Progress to next rank: ${rank.progreso}%
      </small>
    </li>
  `;
}

/* ── 4. LEADERBOARD ── */
async function loadLeaderboard() {
  const tbody = document.querySelector('#idTablaResumenAdmin tbody');
  tbody.innerHTML = `
    <tr>
      <td colspan="5" style="text-align:center; padding: 2rem; color: var(--text-muted);">
        Loading data from PostgreSQL...
      </td>
    </tr>`;

  const players = await api.obtenerLeaderboard();

  tbody.innerHTML = '';

  if (!players || players.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center; padding: 2rem; color: var(--text-muted);">
          No players yet.
        </td>
      </tr>`;
    return;
  }

  players.forEach((p, index) => {
    const rank       = SistemaMultijugador.ligaDesde(p.elo);
    const pos        = index + 1;
    const medalEmoji = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : `#${pos}`;

    tbody.innerHTML += `
      <tr>
        <td style="font-family: var(--font-mono); color: var(--text-muted); font-size: 1.1rem;">
          ${medalEmoji}
        </td>
        <td style="font-weight: 600;">${p.nombre}</td>
        <td>${p.pais}</td>
        <td style="color: var(--accent); font-weight: bold; font-family: var(--font-mono);">
          ${p.elo}
        </td>
        <td>
          <span class="badge" style="
            background: ${rank.color}22;
            color: ${rank.color};
            border: 1px solid ${rank.color}55;
          ">
            ${rank.icono} ${rank.nombre}
          </span>
        </td>
      </tr>
    `;
  });
}

/* ── 5. GAMES INIT ── */
document.addEventListener('DOMContentLoaded', () => {

  /* ── Aim Trainer ── */
  const btnAim    = document.getElementById('btnStartAim');
  const canvasAim = document.getElementById('canvasAimTrainer');

  if (btnAim && canvasAim) {
    let aimGame  = null;
    let running  = false;

    btnAim.addEventListener('click', () => {
      if (!currentPlayer) {
        toast('Select a player first', 'warn');
        return;
      }

      if (!running) {
        aimGame  = new AimTrainer(canvasAim);
        running  = true;
        btnAim.textContent = 'Stop';
        aimGame.iniciar();

        canvasAim.addEventListener('aim:fin', async (e) => {
          running = false;
          btnAim.textContent = 'Start Session';
          const { hits, misses, precision, score } = e.detail;
          toast(`Done: ${hits} hits · ${precision}% accuracy · Score: ${score}`, 'ok');
          await api.registrarResultado(currentPlayer.id, 'aim', score, precision >= 60);
        }, { once: true });

      } else {
        const result = aimGame.detener();
        running = false;
        btnAim.textContent = 'Start Session';
        toast(`Stopped: ${result.hits} hits · ${result.precision}% accuracy`, 'warn');
      }
    });
  }

  /* ── Grid Roguelike ── */
  const btnRogue    = document.getElementById('btnStartRoguelike');
  const canvasRogue = document.getElementById('canvasRoguelike');

  if (btnRogue && canvasRogue) {
    btnRogue.addEventListener('click', () => {
      if (!currentPlayer) {
        toast('Select a player first', 'warn');
        return;
      }

      const rogueGame = new GridRoguelike(canvasRogue);
      rogueGame.iniciar();
      btnRogue.textContent = 'Restart';
      toast('Entering the dungeon! Use WASD or arrow keys', 'ok');

      canvasRogue.addEventListener('roguelike:fin', async (e) => {
        const { resultado, oleada } = e.detail;
        if (resultado === 'victoria') {
          toast('All 5 waves cleared! Victory 🏆', 'ok');
          await api.registrarResultado(currentPlayer.id, 'roguelike', oleada * 100, true);
        } else {
          toast(`Fell on wave ${oleada}. Try again.`, 'err');
          await api.registrarResultado(currentPlayer.id, 'roguelike', oleada * 50, false);
        }
        btnRogue.textContent = 'Enter the dungeon';
      }, { once: true });
    });
  }

  /* ── Mental Math ── */
  const btnMath = document.querySelector('[name="enviarB"]');
  if (btnMath) {
    let operation = generateOperation();

    function generateOperation() {
      const a   = Math.floor(Math.random() * 50) + 1;
      const b   = Math.floor(Math.random() * 50) + 1;
      const ops = ['+', '-', '*'];
      const op  = ops[Math.floor(Math.random() * ops.length)];
      const result = op === '+' ? a + b : op === '-' ? a - b : a * b;
      document.getElementById('idSumaTexto').textContent = `${a} ${op} ${b} = ?`;
      return { a, b, op, result };
    }

    btnMath.addEventListener('click', async () => {
      const input = parseInt(document.getElementById('idSuma').value);
      if (isNaN(input)) { toast('Enter a number', 'warn'); return; }

      if (input === operation.result) {
        toast('Correct! +5 ELO 🎉', 'ok');
        if (currentPlayer) await api.registrarResultado(currentPlayer.id, 'math', 5, true);
      } else {
        toast(`Wrong. The answer was ${operation.result} 😕`, 'err');
        if (currentPlayer) await api.registrarResultado(currentPlayer.id, 'math', 0, false);
      }

      document.getElementById('idSuma').value = '';
      operation = generateOperation();
    });

    document.getElementById('idSuma').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') btnMath.click();
    });
  }

  /* ── Odd One Out ── */
  startEmojiGame();
});

/* ── 6. ODD ONE OUT ── */
function startEmojiGame() {
  const grid = document.getElementById('idGrillaEmoji');
  if (!grid) return;

  const emojis = ['🎮','🕹️','👾','🎯','🏆','⚡','🔥','💎','🎲','🌟'];
  const size   = 5;

  const base    = emojis[Math.floor(Math.random() * emojis.length)];
  let different = emojis[Math.floor(Math.random() * emojis.length)];
  while (different === base) {
    different = emojis[Math.floor(Math.random() * emojis.length)];
  }

  const total      = size * size;
  const correctPos = Math.floor(Math.random() * total);
  const cells      = Array(total).fill(base);
  cells[correctPos] = different;

  grid.style.cssText = `
    display: grid;
    grid-template-columns: repeat(${size}, 1fr);
    gap: 0.4rem;
    padding: 1rem;
  `;

  grid.innerHTML = '';
  cells.forEach((emoji, i) => {
    const btn = document.createElement('button');
    btn.textContent = emoji;
    btn.style.cssText = `
      font-size: 1.8rem;
      background: var(--bg-input);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 0.4rem;
      cursor: pointer;
      transition: transform 0.1s;
    `;
    btn.addEventListener('click', async () => {
      if (i === correctPos) {
        toast('Found it! 🎯', 'ok');
        particleEngine?.explotar(
          btn.getBoundingClientRect().left + 20,
          btn.getBoundingClientRect().top  + 20,
          'gold', 30
        );
        if (currentPlayer) await api.registrarResultado(currentPlayer.id, 'emoji', 10, true);
      } else {
        toast('Not that one... try again', 'err');
      }
      setTimeout(startEmojiGame, 800);
    });
    grid.appendChild(btn);
  });
}