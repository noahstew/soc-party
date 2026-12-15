//go:build integration

package platform

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

// migrationSections returns the Up and Down SQL of a platform migration.
func migrationSections(t *testing.T, name string) (string, string) {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("../../migrations", name))
	if err != nil {
		t.Fatal(err)
	}
	up, down, ok := strings.Cut(string(data), "-- +goose Down")
	if !ok {
		t.Fatalf("%s has no Down section", name)
	}
	return up, down
}

// TestSonkGameIDMigration upgrades a private schema holding rows written under the old
// game ID, and checks that the backend still serving during a deploy keeps working.
func TestSonkGameIDMigration(t *testing.T) {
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
	if _, err := tx.Exec(ctx, `CREATE SCHEMA sonk_rename_test; SET LOCAL search_path TO sonk_rename_test`); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{
		"00001_prompt_packs.sql", "00002_rooms.sql", "00003_zinger_name.sql", "00004_room_pack_selection.sql",
		"00005_room_pack_catalog.sql", "00006_player_avatar.sql", "00007_original_pack_selection.sql", "00008_usage_totals.sql",
	} {
		up, _ := migrationSections(t, name)
		if _, err := tx.Exec(ctx, up); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
	}
	q := store.New(tx)
	expires := pgtype.Timestamptz{Time: time.Now().Add(time.Hour), Valid: true}
	// room inserts a room the way the backend does, then saves it with gameID.
	room := func(n int, gameID string) string {
		t.Helper()
		id, owner := strings.Repeat(fmt.Sprint(n), 32), strings.Repeat(fmt.Sprint(n+1), 32)
		if err := q.InsertRoom(ctx, store.InsertRoomParams{ID: id, Code: strings.Repeat("A", 5) + fmt.Sprint(n+2), OwnerID: owner, ExpiresAt: expires}); err != nil {
			t.Fatal(err)
		}
		if err := q.InsertPlayer(ctx, store.InsertPlayerParams{ID: owner, RoomID: id, Name: "Ada", TokenHash: bytes.Repeat([]byte{byte(n)}, 32)}); err != nil {
			t.Fatal(err)
		}
		if gameID != "" {
			if err := q.SaveRoom(ctx, store.SaveRoomParams{ID: id, OwnerID: owner, MaxPlayers: 8, ExpiresAt: expires, Status: "lobby", GameID: gameID, SelectedPackSlugs: []string{"original"}}); err != nil {
				t.Fatal(err)
			}
		}
		return id
	}
	usage := func(id, gameID string) {
		t.Helper()
		if err := q.StartUsageGame(ctx, store.StartUsageGameParams{ID: strings.Repeat(id, 32), GameID: gameID, StartedHour: pgtype.Timestamptz{Time: time.Now().UTC().Truncate(time.Hour), Valid: true}, Players: 3, PackSlugs: []string{"original"}}); err != nil {
			t.Fatal(err)
		}
	}
	gameIDs := func(query string) map[string]int {
		t.Helper()
		rows, err := tx.Query(ctx, query)
		if err != nil {
			t.Fatal(err)
		}
		ids, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			t.Fatal(err)
		}
		counts := map[string]int{}
		for _, id := range ids {
			counts[id]++
		}
		return counts
	}
	check := func(when string, rooms, games map[string]int) {
		t.Helper()
		if got := gameIDs(`SELECT game_id FROM rooms`); fmt.Sprint(got) != fmt.Sprint(rooms) {
			t.Fatalf("%s: room game IDs %v, want %v", when, got, rooms)
		}
		if got := gameIDs(`SELECT game_id FROM usage_games`); fmt.Sprint(got) != fmt.Sprint(games) {
			t.Fatalf("%s: usage game IDs %v, want %v", when, got, games)
		}
	}

	// Rows from before the rename, including one left at the column default.
	room(1, "zinger")
	room(3, "")
	usage("a", "zinger")
	check("before", map[string]int{"zinger": 2}, map[string]int{"zinger": 1})

	up, down := migrationSections(t, "00009_sonk_game_id.sql")
	// Each migration runs in its own transaction in production, so settle the deferred
	// owner-membership checks first; ALTER TABLE refuses pending trigger events.
	migrate := func(sql string) error {
		if _, err := tx.Exec(ctx, `SET CONSTRAINTS ALL IMMEDIATE; SET CONSTRAINTS ALL DEFERRED`); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, sql)
		return err
	}
	if err := migrate(up); err != nil {
		t.Fatal(err)
	}
	check("after up", map[string]int{"sonk": 2}, map[string]int{"sonk": 1})

	// The old backend keeps running during a deploy and still writes "zinger"; the new
	// one writes "sonk". Both must be accepted, and new rooms default to sonk.
	room(5, "zinger")
	room(7, "sonk")
	room(2, "")
	usage("b", "zinger")
	usage("c", "sonk")
	check("during deploy", map[string]int{"sonk": 4, "zinger": 1}, map[string]int{"sonk": 2, "zinger": 1})

	// Running the migration again (for example after the overlap) tidies those rows.
	if err := migrate(up); err != nil {
		t.Fatal(err)
	}
	check("re-run", map[string]int{"sonk": 5}, map[string]int{"sonk": 3})

	if err := migrate(down); err != nil {
		t.Fatal(err)
	}
	check("after down", map[string]int{"zinger": 5}, map[string]int{"zinger": 3})
	var def string
	if err := tx.QueryRow(ctx, `SELECT column_default FROM information_schema.columns WHERE table_schema = 'sonk_rename_test' AND table_name = 'rooms' AND column_name = 'game_id'`).Scan(&def); err != nil || def != "'zinger'::text" {
		t.Fatalf("default after down %q err=%v", def, err)
	}
	if err := migrate(up); err != nil {
		t.Fatal(err)
	}
	if err := tx.QueryRow(ctx, `SELECT column_default FROM information_schema.columns WHERE table_schema = 'sonk_rename_test' AND table_name = 'rooms' AND column_name = 'game_id'`).Scan(&def); err != nil || def != "'sonk'::text" {
		t.Fatalf("default after up %q err=%v", def, err)
	}
	check("up again", map[string]int{"sonk": 5}, map[string]int{"sonk": 3})
}
