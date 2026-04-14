package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Player struct {
	ID     string `json:"id"`
	Nombre string `json:"nombre"`
	Edad   int    `json:"edad"`
	Pais   string `json:"pais"`
	Elo    int    `json:"elo"`
}

func CreatePlayer(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var p Player
		if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		if p.Nombre == "" {
			http.Error(w, "nombre requerido", http.StatusBadRequest)
			return
		}

		err := pool.QueryRow(r.Context(),
			`INSERT INTO players (nombre, edad, pais, elo)
			 VALUES ($1, $2, $3, 800)
			 RETURNING id`,
			p.Nombre, p.Edad, p.Pais,
		).Scan(&p.ID)

		if err != nil {
			http.Error(w, "Error guardando jugador: "+err.Error(), http.StatusInternalServerError)
			return
		}

		p.Elo = 800
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(p)
	}
}

func Leaderboard(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// ✅ Incluimos edad en el SELECT para que el campo esté disponible
		rows, err := pool.Query(r.Context(),
			`SELECT id, nombre, edad, pais, elo
			 FROM players
			 ORDER BY elo DESC
			 LIMIT 50`)
		if err != nil {
			http.Error(w, "Error obteniendo leaderboard: "+err.Error(), http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		players := []Player{} // ✅ slice vacío, no nil → JSON devuelve [] y no null
		for rows.Next() {
			var p Player
			if err := rows.Scan(&p.ID, &p.Nombre, &p.Edad, &p.Pais, &p.Elo); err != nil {
				continue
			}
			players = append(players, p)
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(players)
	}
}

// ListPlayers devuelve todos los jugadores (sin límite), útil para el panel admin
func ListPlayers(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := pool.Query(r.Context(),
			`SELECT id, nombre, edad, pais, elo
			 FROM players
			 ORDER BY elo DESC`)
		if err != nil {
			http.Error(w, "Error obteniendo jugadores: "+err.Error(), http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		players := []Player{}
		for rows.Next() {
			var p Player
			if err := rows.Scan(&p.ID, &p.Nombre, &p.Edad, &p.Pais, &p.Elo); err != nil {
				continue
			}
			players = append(players, p)
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(players)
	}
}
