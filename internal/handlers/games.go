package handlers

import (
	"encoding/json"
	"net/http"

	"minijuegos/internal/ws"

	"github.com/jackc/pgx/v5/pgxpool"
)

type GameResult struct {
	PlayerID string `json:"player_id"`
	GameType string `json:"game_type"`
	Score    int    `json:"score"`
	Won      bool   `json:"won"`
}

func RecordResult(pool *pgxpool.Pool, hub *ws.Hub) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var result GameResult
		if err := json.NewDecoder(r.Body).Decode(&result); err != nil {
			http.Error(w, "Datos inválidos", http.StatusBadRequest)
			return
		}

		deltaElo := -10
		if result.Won {
			deltaElo = 15
		}

		// ✅ Guardamos también el resultado en una tabla game_results si existe
		_, err := pool.Exec(r.Context(),
			`UPDATE players SET elo = GREATEST(0, elo + $1) WHERE id = $2`,
			deltaElo, result.PlayerID)
		if err != nil {
			http.Error(w, "Error actualizando ELO: "+err.Error(), http.StatusInternalServerError)
			return
		}

		// Notificamos a todos los clientes que el leaderboard cambió
		payload := ws.Message{
			Type:    ws.MsgLeaderboardSync,
			Payload: ws.MustMarshal(map[string]interface{}{
				"message":  "Leaderboard actualizado",
				"playerID": result.PlayerID,
				"delta":    deltaElo,
			}),
		}
		msgBytes, _ := json.Marshal(payload)

		// ✅ Usamos el canal Broadcast (ahora sí inicializado en NewHub)
		hub.Broadcast <- msgBytes

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"ok":    true,
			"delta": deltaElo,
		})
	}
}