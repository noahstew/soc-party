package platform

import (
	"context"
	"errors"
	"time"

	"example.com/soc-party/backend/internal/store"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

type PostgresRepository struct {
	Pool interface {
		Begin(context.Context) (pgx.Tx, error)
	}
}

func (p PostgresRepository) Save(ctx context.Context, s Record, create bool) error {
	tx, err := p.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	if create {
		err = q.InsertRoom(ctx, store.InsertRoomParams{ID: s.ID, Code: s.Code, OwnerID: s.OwnerID, ExpiresAt: pgtype.Timestamptz{Time: s.Expires, Valid: true}})
		if err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.ConstraintName == "rooms_code_key" {
				return ErrConflict
			}
			return err
		}
	}
	existing, err := q.ListRoomPlayers(ctx, s.ID)
	if err != nil {
		return err
	}
	known := make(map[string]bool)
	for _, p := range existing {
		known[p.ID] = true
	}
	for _, p := range s.Members {
		if !known[p.ID] {
			if err = q.InsertPlayer(ctx, store.InsertPlayerParams{ID: p.ID, RoomID: s.ID, Name: p.Name, TokenHash: p.Hash[:]}); err != nil {
				return err
			}
		}
		if err = q.SavePlayer(ctx, store.SavePlayerParams{ID: p.ID, TokenHash: p.Hash[:], Connected: p.Connected, Status: p.Status, AvatarID: int32(p.AvatarID)}); err != nil {
			return err
		}
	}
	if err = q.SaveRoom(ctx, store.SaveRoomParams{SelectedPackSlugs: s.SelectedPackSlugs, GameID: s.GameID, ID: s.ID, OwnerID: s.OwnerID, MaxPlayers: int32(s.MaxPlayers), Status: s.Status, ExpiresAt: pgtype.Timestamptz{Time: s.Expires, Valid: true}}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Reset closes audit records from a prior process; no live state is recovered.
func (p PostgresRepository) Reset(ctx context.Context) error {
	tx, err := p.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	if err = q.CloseStaleRooms(ctx); err != nil {
		return err
	}
	if err = q.DisconnectStalePlayers(ctx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// PurgeClosedRooms deletes up to limit closed rooms created before createdBefore, and
// their players through the foreign-key cascade. See Purger.
func (p PostgresRepository) PurgeClosedRooms(ctx context.Context, createdBefore time.Time, limit int) (int64, error) {
	tx, err := p.Pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	n, err := store.New(tx).PurgeClosedRooms(ctx, store.PurgeClosedRoomsParams{CreatedBefore: pgtype.Timestamptz{Time: createdBefore, Valid: true}, MaxRooms: int32(limit)})
	if err != nil {
		return 0, err
	}
	return n, tx.Commit(ctx)
}

// SaveUsageMinute adds one save to its hour's totals and replaces the latest sample,
// in one transaction. See UsageWriter.
func (p PostgresRepository) SaveUsageMinute(ctx context.Context, m UsageMinute) error {
	tx, err := p.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := store.New(tx)
	samples := int32(boolInt(m.Sampled))
	if err = q.SaveUsageHour(ctx, store.SaveUsageHourParams{
		Hour: pgtype.Timestamptz{Time: m.Hour, Valid: true}, Samples: samples,
		PlayersPeak: int32(m.Players), PlayersSum: samples * int32(m.Players),
		RoomsPeak: int32(m.Rooms), RoomsSum: samples * int32(m.Rooms),
		GamesPeak: int32(m.Games), GamesSum: samples * int32(m.Games),
		RoomsCreated: int32(m.RoomsCreated), PlayersJoined: int32(m.PlayersJoined), RoomsRefused: int32(m.RoomsRefused),
	}); err != nil {
		return err
	}
	if err = q.SaveUsageNow(ctx, store.SaveUsageNowParams{SampledAt: pgtype.Timestamptz{Time: m.SampledAt, Valid: true}, Players: int32(m.Players), Rooms: int32(m.Rooms), Games: int32(m.Games), RoomLimit: int32(m.RoomLimit)}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// StartUsageGame saves the anonymous record of a game that started.
func (p PostgresRepository) StartUsageGame(ctx context.Context, g UsageGameStart) error {
	return p.exec(ctx, func(q *store.Queries) error {
		return q.StartUsageGame(ctx, store.StartUsageGameParams{ID: g.ID, GameID: g.GameID, StartedHour: pgtype.Timestamptz{Time: g.StartedHour, Valid: true}, Players: int32(g.Players), PackSlugs: append([]string{}, g.PackSlugs...), Replay: g.Replay})
	})
}

// FinishUsageGame marks a game record finished, once.
func (p PostgresRepository) FinishUsageGame(ctx context.Context, f UsageGameFinish) error {
	return p.exec(ctx, func(q *store.Queries) error {
		return q.FinishUsageGame(ctx, store.FinishUsageGameParams{ID: f.ID, LengthSeconds: pgtype.Int4{Int32: int32(f.Length / time.Second), Valid: true}})
	})
}

func (p PostgresRepository) exec(ctx context.Context, run func(*store.Queries) error) error {
	tx, err := p.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err = run(store.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
