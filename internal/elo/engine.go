package elo

import "math"

// Ligas y sus rangos de ELO
type Liga string

const (
	Hierro   Liga = "Hierro"
	Bronce   Liga = "Bronce"
	Plata    Liga = "Plata"
	Oro      Liga = "Oro"
	Platino  Liga = "Platino"
	Diamante Liga = "Diamante"
	Maestro  Liga = "Maestro"
	Retador  Liga = "Retador"
)

// LigaDesde devuelve la liga correspondiente al ELO
func LigaDesde(elo int) Liga {
	switch {
	case elo >= 2400:
		return Retador
	case elo >= 2100:
		return Maestro
	case elo >= 1800:
		return Diamante
	case elo >= 1500:
		return Platino
	case elo >= 1200:
		return Oro
	case elo >= 900:
		return Plata
	case elo >= 600:
		return Bronce
	default:
		return Hierro
	}
}

// kFactor devuelve el factor K dinámico (más volátil al inicio)
func kFactor(partidas int) float64 {
	switch {
	case partidas < 20:
		return 40
	case partidas < 100:
		return 28
	default:
		return 16
	}
}

// ResultadoELO contiene los nuevos ratings tras una partida
type ResultadoELO struct {
	NuevoELOGanador  int
	NuevoELOPerdedor int
	DeltaGanador     int
	DeltaPerdedor    int
}

// Calcular aplica la fórmula ELO estándar con K dinámico
func Calcular(eloA, eloB, partidasA, partidasB int, aGano bool) ResultadoELO {
	expectedA := 1.0 / (1.0 + math.Pow(10, float64(eloB-eloA)/400.0))
	expectedB := 1.0 - expectedA

	scoreA, scoreB := 0.0, 1.0
	if aGano {
		scoreA, scoreB = 1.0, 0.0
	}

	kA := kFactor(partidasA)
	kB := kFactor(partidasB)

	deltaA := int(math.Round(kA * (scoreA - expectedA)))
	deltaB := int(math.Round(kB * (scoreB - expectedB)))

	return ResultadoELO{
		NuevoELOGanador:  eloA + deltaA,
		NuevoELOPerdedor: eloB + deltaB,
		DeltaGanador:     deltaA,
		DeltaPerdedor:    deltaB,
	}
}
