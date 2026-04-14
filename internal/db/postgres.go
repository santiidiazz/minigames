package db

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Connect inicializa el pool de conexiones a PostgreSQL
func Connect(databaseURL string) (*pgxpool.Pool, error) {
	if databaseURL == "" {
		// Valor por defecto para desarrollo local en Docker
		databaseURL = "postgres://postgres:password@localhost:5432/minijuegos?sslmode=disable"
	}

	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("error parseando URL de base de datos: %v", err)
	}

	// Optimizaciones nivel Senior
	config.MaxConns = 25
	config.MinConns = 5
	config.MaxConnLifetime = time.Hour

	pool, err := pgxpool.NewWithConfig(context.Background(), config)
	if err != nil {
		return nil, fmt.Errorf("error creando el pool de conexiones: %v", err)
	}

	// Verificar que la conexión realmente funciona
	if err := pool.Ping(context.Background()); err != nil {
		return nil, fmt.Errorf("la base de datos no responde: %v", err)
	}

	return pool, nil
}
