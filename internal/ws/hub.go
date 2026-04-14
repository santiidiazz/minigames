package ws

import (
	"encoding/json"
	"log"
	"sync"
)

const (
	MsgPlayerJoined    = "player_joined"
	MsgPlayerLeft      = "player_left"
	MsgRecordBroken    = "record_broken"
	MsgGameInvite      = "game_invite"
	MsgGameMove        = "game_move"
	MsgLeaderboardSync = "leaderboard_sync"
)

type Message struct {
	Type    string          `json:"type"`
	Room    string          `json:"room,omitempty"`
	Payload json.RawMessage `json:"payload"`
}

type Hub struct {
	Broadcast chan []byte

	rooms map[string]map[*Client]bool
	mu    sync.RWMutex

	Register   chan *Client
	unregister chan *Client
	broadcast  chan broadcastMsg
}

type broadcastMsg struct {
	room    string
	msg     *Message
	exclude *Client
}

func NewHub() *Hub {
	return &Hub{
		rooms:      make(map[string]map[*Client]bool),
		Register:   make(chan *Client, 64),
		unregister: make(chan *Client, 64),
		broadcast:  make(chan broadcastMsg, 256),
		Broadcast:  make(chan []byte, 256), // ✅ FIX: inicializado aquí
	}
}

// Run se ejecuta en su propia goroutine
func (h *Hub) Run() {
	for {
		select {
		case c := <-h.Register:
			h.mu.Lock()
			if h.rooms[c.Room] == nil {
				h.rooms[c.Room] = make(map[*Client]bool)
			}
			h.rooms[c.Room][c] = true
			h.mu.Unlock()

			h.BroadcastTo(c.Room, &Message{
				Type:    MsgPlayerJoined,
				Payload: mustMarshal(map[string]string{"player": c.PlayerName}),
			}, c)
			log.Printf("[hub] %s entró a room=%s", c.PlayerName, c.Room)

		case c := <-h.unregister:
			h.mu.Lock()
			if clients, ok := h.rooms[c.Room]; ok {
				delete(clients, c)
				if len(clients) == 0 {
					delete(h.rooms, c.Room)
				}
			}
			h.mu.Unlock()
			close(c.Send)
			log.Printf("[hub] %s salió de room=%s", c.PlayerName, c.Room)

		case bm := <-h.broadcast:
			h.mu.RLock()
			rooms := h.rooms
			if bm.room != "" {
				rooms = map[string]map[*Client]bool{bm.room: h.rooms[bm.room]}
			}
			for _, clients := range rooms {
				for c := range clients {
					if c == bm.exclude {
						continue
					}
					data, _ := json.Marshal(bm.msg)
					select {
					case c.Send <- data:
					default:
						close(c.Send)
						delete(clients, c)
					}
				}
			}
			h.mu.RUnlock()

		// ✅ FIX: manejamos el canal Broadcast público (usado por handlers)
		case data := <-h.Broadcast:
			h.mu.RLock()
			for _, clients := range h.rooms {
				for c := range clients {
					select {
					case c.Send <- data:
					default:
						close(c.Send)
						delete(clients, c)
					}
				}
			}
			h.mu.RUnlock()
		}
	}
}

func (h *Hub) BroadcastTo(room string, msg *Message, exclude *Client) {
	h.broadcast <- broadcastMsg{room: room, msg: msg, exclude: exclude}
}

func (h *Hub) BroadcastAll(msg *Message) {
	h.broadcast <- broadcastMsg{msg: msg}
}

func mustMarshal(v any) json.RawMessage {
	b, _ := json.Marshal(v)
	return b
}
