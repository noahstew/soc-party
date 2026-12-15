//go:build integration

package platform

import (
	"context"
	"fmt"
	"os"
	"reflect"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/games/zinger"
	"example.com/soc-party/backend/internal/protocol"
	"example.com/soc-party/backend/internal/store"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresStartPersistsPlayingStatus(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	r := NewRegistry(PostgresRepository{Pool: tx}, testCatalog)
	defer r.Close()
	if err := r.RegisterGame(zinger.Module{Config: zinger.DefaultConfig()}, func(context.Context, []string) ([]zinger.Prompt, error) {
		prompts := make([]zinger.Prompt, 7)
		for i := range prompts {
			prompts[i] = zinger.Prompt{ID: fmt.Sprint(i), Text: fmt.Sprintf("Prompt %d", i)}
		}
		return prompts, nil
	}); err != nil {
		t.Fatal(err)
	}
	owner, err := r.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	sessions := []protocol.Session{owner}
	for _, name := range []string{"A", "B"} {
		session, err := r.Join(ctx, owner.Lobby.Code, name)
		if err != nil {
			t.Fatal(err)
		}
		sessions = append(sessions, session)
	}
	for _, session := range sessions {
		if _, _, err := r.Subscribe(ctx, owner.Lobby.Code, session.Token); err != nil {
			t.Fatal(err)
		}
	}
	if err := r.Command(ctx, owner.Lobby.Code, owner.Token, "start_game", &protocol.Empty{}); err != nil {
		t.Fatal(err)
	}
	record, err := store.New(tx).GetRoom(ctx, owner.Lobby.Code)
	if err != nil || record.Status != "playing" {
		t.Fatalf("status=%q err=%v", record.Status, err)
	}
}

func TestPostgresRoomMembershipAndRollback(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	url := os.Getenv("DATABASE_URL")
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	repo := PostgresRepository{Pool: tx}
	r := NewRegistry(repo, func(ctx context.Context) ([]protocol.Game, error) {
		games, err := testCatalog(ctx)
		return append(games, protocol.Game{ID: "future_game", Title: "Future Game", Packs: []protocol.Pack{{Slug: "alternate", Title: "Alternate"}}}), err
	})
	defer r.Close()
	owner, err := r.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	guest, err := r.Join(ctx, owner.Lobby.Code, "Guest")
	if err != nil {
		t.Fatal(err)
	}
	if err = r.Command(ctx, owner.Lobby.Code, owner.Token, "select_game", &protocol.GameSelection{GameID: "zinger"}); err != nil {
		t.Fatal(err)
	}
	if err := r.Command(ctx, owner.Lobby.Code, guest.Token, "select_avatar", &protocol.AvatarSelection{AvatarID: 7}); err != nil {
		t.Fatal(err)
	}
	q := store.New(tx)
	record, err := q.GetRoom(ctx, owner.Lobby.Code)
	if err != nil {
		t.Fatal(err)
	}
	players, err := q.ListRoomPlayers(ctx, record.ID)
	if err != nil {
		t.Fatal(err)
	}
	if record.GameID != "zinger" || record.OwnerID != owner.Lobby.YouID || len(players) != 2 {
		t.Fatal("membership/owner not persisted")
	}
	for _, p := range players {
		if p.AvatarID < 1 || p.AvatarID > protocol.AvatarCount {
			t.Fatal("invalid persisted avatar")
		}
		if p.ID == guest.Lobby.YouID && p.AvatarID != 7 {
			t.Fatal("avatar selection not persisted")
		}
		if len(p.TokenHash) != 32 || string(p.TokenHash) == guest.Token {
			t.Fatal("raw or missing token")
		}
	}
	if len(record.SelectedPackSlugs) != 1 || record.SelectedPackSlugs[0] != "og" {
		t.Fatal("default pack not persisted")
	}
	for _, selected := range []bool{false, true} {
		if err = r.Command(ctx, owner.Lobby.Code, owner.Token, "select_pack", packSelection(selected)); err != nil {
			t.Fatal(err)
		}
		record, err = q.GetRoom(ctx, owner.Lobby.Code)
		if err != nil || (len(record.SelectedPackSlugs) > 0) != selected {
			t.Fatalf("pack selection not persisted: selected=%v err=%v", selected, err)
		}
	}
	selected := true
	if err = r.Command(ctx, owner.Lobby.Code, owner.Token, "select_pack", &protocol.PackSelection{GameID: "zinger", PackSlug: "extended", Selected: &selected}); err != nil {
		t.Fatal(err)
	}
	record, err = q.GetRoom(ctx, owner.Lobby.Code)
	if err != nil || !reflect.DeepEqual(record.SelectedPackSlugs, []string{"og", "extended"}) {
		t.Fatalf("multiple packs not persisted: %v %v", record.SelectedPackSlugs, err)
	}
	if err = r.Command(ctx, owner.Lobby.Code, owner.Token, "select_game", &protocol.GameSelection{GameID: "future_game"}); err != nil {
		t.Fatal(err)
	}
	if err = r.Command(ctx, owner.Lobby.Code, owner.Token, "select_pack", &protocol.PackSelection{GameID: "future_game", PackSlug: "alternate", Selected: &selected}); err != nil {
		t.Fatal(err)
	}
	record, err = q.GetRoom(ctx, owner.Lobby.Code)
	if err != nil || record.GameID != "future_game" || !reflect.DeepEqual(record.SelectedPackSlugs, []string{"alternate"}) {
		t.Fatalf("registered game/pack not persisted: %+v %v", record, err)
	}
	if err = repo.Reset(ctx); err != nil {
		t.Fatal(err)
	}
	record, err = q.GetRoom(ctx, owner.Lobby.Code)
	if err != nil || record.Status != "closed" {
		t.Fatal("stale room remained active")
	}
}

func TestPostgresPurgeDeletesClosedRoomsAndPlayerNames(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	repo := PostgresRepository{Pool: tx}
	start := time.Now()
	save := func(status string, names ...string) Record {
		t.Helper()
		s := Record{GameID: "zinger", SelectedPackSlugs: []string{}, MaxPlayers: 8, Status: status, Expires: start.Add(Lifetime)}
		if s.ID, err = randomHex(16); err != nil {
			t.Fatal(err)
		}
		if s.Code, err = NewCode(); err != nil {
			t.Fatal(err)
		}
		for _, name := range names {
			m, _, err := newMember(name, start)
			if err != nil {
				t.Fatal(err)
			}
			s.Members = append(s.Members, m)
		}
		s.OwnerID = s.Members[0].ID
		if err := repo.Save(ctx, s, true); err != nil {
			t.Fatal(err)
		}
		return s
	}
	closed := save("closed", "Gone", "Also gone")
	open := save("lobby", "Still here")
	q := store.New(tx)
	purge := func(now time.Time) {
		t.Helper()
		p := Purger{Store: repo, Now: func() time.Time { return now }}
		for range 100 { // drain any older closed rooms already in the database
			n, err := p.PurgeOnce(ctx)
			if err != nil {
				t.Fatal(err)
			}
			if n == 0 {
				return
			}
		}
		t.Fatal("purge did not finish")
	}
	exists := func(s Record) (bool, int) {
		t.Helper()
		var rooms, players int
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM rooms WHERE id = $1", s.ID).Scan(&rooms); err != nil {
			t.Fatal(err)
		}
		list, err := q.ListRoomPlayers(ctx, s.ID)
		if err != nil {
			t.Fatal(err)
		}
		players = len(list)
		return rooms == 1, players
	}

	// Within the retention window nothing is deleted, closed or not.
	purge(start.Add(PurgeAfter - time.Hour))
	if ok, players := exists(closed); !ok || players != 2 {
		t.Fatalf("recent closed room purged early: room=%v players=%d", ok, players)
	}

	// After the window, the closed room and every player name in it are gone.
	purge(start.Add(PurgeAfter + time.Hour))
	if ok, players := exists(closed); ok || players != 0 {
		t.Fatalf("closed room kept: room=%v players=%d", ok, players)
	}
	var names int
	if err := tx.QueryRow(ctx, "SELECT count(*) FROM room_players WHERE name IN ('Gone', 'Also gone')").Scan(&names); err != nil {
		t.Fatal(err)
	}
	if names != 0 {
		t.Fatalf("%d player names kept", names)
	}
	// A room that is not closed is never purged, however old.
	if ok, players := exists(open); !ok || players != 1 {
		t.Fatalf("open room purged: room=%v players=%d", ok, players)
	}
	// The code of a purged room can be used again.
	reuse := closed
	reuse.ID, _ = randomHex(16)
	reuse.Members = nil
	m, _, _ := newMember("New", start)
	reuse.Members = append(reuse.Members, m)
	reuse.OwnerID = m.ID
	if err := repo.Save(ctx, reuse, true); err != nil {
		t.Fatalf("purged code not reusable: %v", err)
	}
}
