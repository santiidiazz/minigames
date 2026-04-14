package ws

import "encoding/json"

// MustMarshal es la versión exportada para uso desde otros paquetes (ej: handlers)
func MustMarshal(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}
