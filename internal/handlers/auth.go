package handlers

import (
	"log"
	"net/http"

	"minijuegos/internal/ws"

	"github.com/gorilla/websocket"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Upgrader transforma la conexión HTTP en WebSocket
var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	// Permitimos conexiones desde cualquier origen
	CheckOrigin: func(r *http.Request) bool { return true },
}

// Asegúrate de que la función recibe hub *ws.Hub como primer parámetro
func ServeWS(hub *ws.Hub, pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			log.Println("Error actualizando a WebSocket:", err)
			return
		}

		// Creamos el cliente
		client := &ws.Client{
			Hub:  hub, // Aquí usamos el hub que pasamos por parámetro
			Conn: conn,
			Send: make(chan []byte, 256),
		}

		// Lo registramos en el Hub
		client.Hub.Register <- client

		// Lanzamos las goroutines
		go client.WritePump()
		go client.ReadPump()
	}
}
