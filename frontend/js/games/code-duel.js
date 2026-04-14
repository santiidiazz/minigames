/**
 * Mini Juegos - Code Duel (Duelo de Código)
 * Requiere la clase SistemaMultijugador para comunicarse vía WebSockets.
 */

class CodeDuel {
  constructor(sistemaMultijugador, contenedorDOM) {
    this.network = sistemaMultijugador; // Instancia de la conexión WebSocket
    this.contenedor = contenedorDOM;
    
    // Estado del juego
    this.codigoObjetivo = "";
    this.miProgreso = 0;     // Porcentaje 0-100
    this.rivalProgreso = 0;  // Porcentaje 0-100
    this.enPartida = false;

    // Referencias al DOM (que crearemos en initUI)
    this.ui = {};

    this.initUI();
    this.escucharServidor();
  }

  // 1. Construimos la interfaz del juego dinámicamente
  initUI() {
    this.contenedor.innerHTML = `
      <div class="code-duel-container fade-in">
        <div class="duel-header">
          <span class="badge badge-warning">En vivo 🔴</span>
          <h3>Duelo de Código</h3>
        </div>

        <div class="progress-section">
          <div class="player-progress">
            <label>Tú</label>
            <div class="progress-bar"><div id="mi-barra" style="width: 0%; background: var(--success);"></div></div>
          </div>
          <div class="player-progress">
            <label>Rival</label>
            <div class="progress-bar"><div id="rival-barra" style="width: 0%; background: var(--danger);"></div></div>
          </div>
        </div>

        <div class="code-area">
          <pre><code id="codigo-objetivo">Esperando rival...</code></pre>
          <textarea id="codigo-input" class="code-input" disabled placeholder="El juego comenzará pronto..."></textarea>
        </div>
      </div>
    `;

    this.ui.codigoObjetivo = document.getElementById('codigo-objetivo');
    this.ui.inputArea = document.getElementById('codigo-input');
    this.ui.miBarra = document.getElementById('mi-barra');
    this.ui.rivalBarra = document.getElementById('rival-barra');

    // Escuchar cada tecla que presiona el jugador
    this.ui.inputArea.addEventListener('input', (e) => this.evaluarInput(e.target.value));
  }

  // 2. Escuchamos los eventos que vienen del backend (Go)
  escucharServidor() {
    this.network.on('GAME_START', (data) => {
      this.codigoObjetivo = data.snippet; // El servidor envía el código a copiar
      this.ui.codigoObjetivo.textContent = this.codigoObjetivo;
      this.ui.inputArea.disabled = false;
      this.ui.inputArea.focus();
      this.enPartida = true;
      toast('¡Empieza el duelo!', 'ok');
    });

    // Cuando el rival avanza, actualizamos su barra visualmente
    this.network.on('OPPONENT_PROGRESS', (data) => {
      this.rivalProgreso = data.porcentaje;
      this.ui.rivalBarra.style.width = `${this.rivalProgreso}%`;
    });

    this.network.on('GAME_OVER', (data) => {
      this.enPartida = false;
      this.ui.inputArea.disabled = true;
      if (data.ganador === this.network.miId) {
        toast('¡Ganaste el duelo! +15 LP', 'ok');
      } else {
        toast('Perdiste el duelo. -10 LP', 'err');
      }
    });
  }

  // 3. Lógica principal: evaluar lo que escribe el usuario
  evaluarInput(textoActual) {
    if (!this.enPartida) return;

    // Verificar si el texto escrito coincide exactamente con la porción del objetivo
    let porcionObjetivo = this.codigoObjetivo.substring(0, textoActual.length);
    
    if (textoActual === porcionObjetivo) {
      // Va bien, el texto está en verde
      this.ui.inputArea.style.color = "var(--success)";
      
      // Calcular porcentaje completado
      let nuevoProgreso = Math.floor((textoActual.length / this.codigoObjetivo.length) * 100);
      
      // Si el progreso avanzó, actualizar UI y avisar al servidor
      if (nuevoProgreso > this.miProgreso) {
        this.miProgreso = nuevoProgreso;
        this.ui.miBarra.style.width = `${this.miProgreso}%`;
        
        // ¡Magia del tiempo real! Enviamos el progreso al backend en Go
        this.network.enviarMensaje('UPDATE_PROGRESS', { porcentaje: this.miProgreso });
      }

      // Condición de victoria
      if (this.miProgreso === 100) {
        this.network.enviarMensaje('FINISHED', { tiempo: Date.now() });
        this.enPartida = false;
      }

    } else {
      // Se equivocó en un caracter, se pone en rojo indicando error
      this.ui.inputArea.style.color = "var(--danger)";
    }
  }
}