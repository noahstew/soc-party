//go:build integration

package platform

import (
	"context"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// usageSchema applies the usage migration (up, down, up) in a private schema inside tx,
// so the reports see only this test's rows.
func usageSchema(ctx context.Context, t *testing.T, tx pgx.Tx) {
	t.Helper()
	data, err := os.ReadFile("../../migrations/00008_usage_totals.sql")
	if err != nil {
		t.Fatal(err)
	}
	up, down, ok := strings.Cut(string(data), "-- +goose Down")
	if !ok {
		t.Fatal("migration has no Down section")
	}
	if _, err := tx.Exec(ctx, `CREATE SCHEMA usage_totals_test; SET LOCAL search_path TO usage_totals_test`); err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{up, down, up} {
		if _, err := tx.Exec(ctx, sql); err != nil {
			t.Fatal(err)
		}
	}
}

func TestPostgresUsageMigrationHoldsNoIdentifiers(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	// make migrate applied it to the platform database.
	var applied bool
	if err := pool.QueryRow(ctx, `SELECT to_regclass('public.usage_hours') IS NOT NULL AND to_regclass('public.usage_games') IS NOT NULL AND to_regclass('public.usage_now') IS NOT NULL`).Scan(&applied); err != nil || !applied {
		t.Fatalf("usage tables missing: %v", err)
	}
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	usageSchema(ctx, t, tx)

	rows, err := tx.Query(ctx, `SELECT table_name || '.' || column_name FROM information_schema.columns WHERE table_schema = 'usage_totals_test' ORDER BY 1`)
	if err != nil {
		t.Fatal(err)
	}
	columns, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		t.Fatal(err)
	}
	want := []string{
		"usage_games.finished", "usage_games.game_id", "usage_games.id", "usage_games.length_seconds", "usage_games.pack_slugs", "usage_games.players", "usage_games.replay", "usage_games.started_hour",
		"usage_hours.games_peak", "usage_hours.games_sum", "usage_hours.hour", "usage_hours.players_joined", "usage_hours.players_peak", "usage_hours.players_sum", "usage_hours.rooms_created", "usage_hours.rooms_peak", "usage_hours.rooms_refused", "usage_hours.rooms_sum", "usage_hours.samples",
		"usage_now.games", "usage_now.players", "usage_now.room_limit", "usage_now.rooms", "usage_now.sampled_at", "usage_now.singleton",
	}
	if !reflect.DeepEqual(columns, want) {
		t.Fatalf("columns changed; check they hold no names, answers, codes, room or player IDs or addresses:\n%v", columns)
	}
	// No foreign keys: the closed-room purge can never cascade into the totals.
	var foreign int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND connamespace = 'usage_totals_test'::regnamespace`).Scan(&foreign); err != nil || foreign != 0 {
		t.Fatalf("foreign keys=%d err=%v", foreign, err)
	}
	// Hours must be whole UTC hours, and a finished game needs its length.
	for _, bad := range []string{
		`INSERT INTO usage_hours (hour) VALUES ('2026-12-14 12:30:00+00')`,
		`INSERT INTO usage_games (id, game_id, started_hour, players, replay, finished) VALUES (repeat('a', 32), 'zinger', '2026-12-14 12:00:00+00', 3, false, true)`,
		`INSERT INTO usage_now (singleton, sampled_at, players, rooms, games, room_limit) VALUES (false, now(), 0, 0, 0, 256)`,
	} {
		if _, err := tx.Exec(ctx, "SAVEPOINT bad"); err != nil {
			t.Fatal(err)
		}
		if _, err := tx.Exec(ctx, bad); err == nil {
			t.Fatalf("accepted: %s", bad)
		}
		if _, err := tx.Exec(ctx, "ROLLBACK TO SAVEPOINT bad"); err != nil {
			t.Fatal(err)
		}
	}
}

func TestPostgresUsageSavesAndReports(t *testing.T) {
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
	usageSchema(ctx, t, tx)
	repo := PostgresRepository{Pool: tx}
	q := store.New(tx)
	var now time.Time
	if err := tx.QueryRow(ctx, `SELECT now()`).Scan(&now); err != nil {
		t.Fatal(err)
	}
	hour := now.UTC().Truncate(time.Hour).Add(-2 * time.Hour)
	save := func(m UsageMinute) {
		t.Helper()
		m.RoomLimit = maxRooms
		if err := repo.SaveUsageMinute(ctx, m); err != nil {
			t.Fatal(err)
		}
	}
	save(UsageMinute{Hour: hour, SampledAt: hour.Add(time.Minute), Sampled: true, Players: 6, Rooms: 2, Games: 1, RoomsCreated: 2, PlayersJoined: 4})
	save(UsageMinute{Hour: hour, SampledAt: hour.Add(2 * time.Minute), Sampled: true, Players: 2, Rooms: 1, RoomsRefused: 1})
	save(UsageMinute{Hour: hour, SampledAt: hour.Add(2*time.Minute + time.Second), Players: 7, Rooms: 1})
	// More than 60 samples in an hour (a restart within a minute) are capped.
	earlier := hour.Add(-time.Hour)
	for i := range 61 {
		save(UsageMinute{Hour: earlier, SampledAt: earlier.Add(time.Duration(i) * time.Second), Sampled: true})
	}
	var samples, peak, sum, roomsSum, created, joined, refused int
	if err := tx.QueryRow(ctx, `SELECT samples, players_peak, players_sum, rooms_sum, rooms_created, players_joined, rooms_refused FROM usage_hours WHERE hour = $1`, hour).Scan(&samples, &peak, &sum, &roomsSum, &created, &joined, &refused); err != nil {
		t.Fatal(err)
	}
	if samples != 2 || peak != 7 || sum != 8 || roomsSum != 3 || created != 2 || joined != 4 || refused != 1 {
		t.Fatalf("hour: samples=%d peak=%d sum=%d rooms_sum=%d created=%d joined=%d refused=%d", samples, peak, sum, roomsSum, created, joined, refused)
	}
	if err := tx.QueryRow(ctx, `SELECT samples FROM usage_hours WHERE hour = $1`, earlier).Scan(&samples); err != nil || samples != 60 {
		t.Fatalf("capped samples=%d err=%v", samples, err)
	}

	// The latest sample, and whether it is stale.
	save(UsageMinute{Hour: now.UTC().Truncate(time.Hour), SampledAt: now, Sampled: true, Players: 3, Rooms: 1, Games: 1})
	current, err := q.UsageNow(ctx)
	if err != nil || current.Players != 3 || current.Rooms != 1 || current.Games != 1 || current.RoomLimit != maxRooms || current.Stale {
		t.Fatalf("now=%+v err=%v", current, err)
	}
	save(UsageMinute{Hour: now.UTC().Truncate(time.Hour), SampledAt: now.Add(-10 * time.Minute)})
	if current, err = q.UsageNow(ctx); err != nil || !current.Stale || current.Players != 0 {
		t.Fatalf("now=%+v err=%v", current, err)
	}

	// Games: each start and finish counts once.
	start := func(g UsageGameStart) {
		t.Helper()
		if err := repo.StartUsageGame(ctx, g); err != nil {
			t.Fatal(err)
		}
	}
	finish := func(id string, length time.Duration) {
		t.Helper()
		if err := repo.FinishUsageGame(ctx, UsageGameFinish{ID: id, Length: length}); err != nil {
			t.Fatal(err)
		}
	}
	first := strings.Repeat("1", 32)
	second := strings.Repeat("2", 32)
	old := strings.Repeat("3", 32)
	start(UsageGameStart{ID: first, GameID: "zinger", StartedHour: hour, Players: 3, PackSlugs: []string{"original", "nsfw"}})
	start(UsageGameStart{ID: first, GameID: "zinger", StartedHour: hour, Players: 8, PackSlugs: []string{"nsfw"}})
	finish(first, 2*time.Minute)
	finish(first, time.Hour)
	start(UsageGameStart{ID: second, GameID: "zinger", StartedHour: hour, Players: 4, PackSlugs: []string{"original"}, Replay: true})
	start(UsageGameStart{ID: old, GameID: "zinger", StartedHour: hour.Add(-40 * 24 * time.Hour), Players: 5, PackSlugs: []string{"old"}})
	finish(strings.Repeat("9", 32), time.Minute) // unknown record: ignored
	var games, finished, length int
	if err := tx.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE finished), coalesce(max(length_seconds), 0) FROM usage_games WHERE id IN ($1, $2)`, first, second).Scan(&games, &finished, &length); err != nil {
		t.Fatal(err)
	}
	if games != 2 || finished != 1 || length != 120 {
		t.Fatalf("games=%d finished=%d length=%d", games, finished, length)
	}

	packs, err := q.UsageTopPacks(ctx)
	if err != nil {
		t.Fatal(err)
	}
	wantPacks := []store.UsageTopPacksRow{{PackSlug: "original", Games: 2, Finished: 1}, {PackSlug: "nsfw", Games: 1, Finished: 1}}
	if !reflect.DeepEqual(packs, wantPacks) {
		t.Fatalf("packs %+v", packs)
	}

	days, err := q.UsageLast30Days(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(days) != 30 || !slices.IsSortedFunc(days, func(a, b store.UsageLast30DaysRow) int { return a.Day.Time.Compare(b.Day.Time) }) {
		t.Fatalf("%d days", len(days))
	}
	var day time.Time
	if err := tx.QueryRow(ctx, `SELECT ($1::timestamptz AT TIME ZONE 'America/Vancouver')::date`, hour).Scan(&day); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, d := range days {
		if !d.Day.Time.Equal(day) {
			continue
		}
		found = true
		want := store.UsageLast30DaysRow{Day: d.Day, PlayersPeak: 7, PlayersAvg: 0.01, RoomsPeak: 2, RoomsAvg: 0, GamesPeak: 1, RoomsCreated: 2, PlayersJoined: 4, RoomsRefused: 1, GamesStarted: 2, GamesFinished: 1, Replays: 1, PlayersPerGame: 3.5, FinishedLengthSeconds: 120}
		if d != want {
			t.Fatalf("day:\n got %+v\nwant %+v", d, want)
		}
	}
	if !found {
		t.Fatalf("no row for %v in %+v", day, days)
	}

	week, err := q.UsagePlayersByHourOfWeek(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(week) != 7*24 {
		t.Fatalf("%d hours of the week", len(week))
	}
	var weekday, localHour int32
	if err := tx.QueryRow(ctx, `SELECT extract(isodow FROM $1::timestamptz AT TIME ZONE 'America/Vancouver')::integer, extract(hour FROM $1::timestamptz AT TIME ZONE 'America/Vancouver')::integer`, hour).Scan(&weekday, &localHour); err != nil {
		t.Fatal(err)
	}
	for _, h := range week {
		active := h.Weekday == weekday && h.LocalHour == localHour
		// That hour averaged 8/60 players; the other weeks of the window count as zero.
		if active && (h.PlayersPeak != 7 || h.PlayersAvg <= 0 || h.PlayersAvg >= 8.0/60) {
			t.Fatalf("active hour %+v", h)
		}
		if !active && (h.PlayersPeak != 0 || h.PlayersAvg != 0) {
			t.Fatalf("idle hour %+v", h)
		}
	}
}
