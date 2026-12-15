// Package database provisions and migrates the platform and game databases.
package database

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

// GameDatabase is the physical name of the game content database. It keeps the game's
// former name: the game is now sonk (game ID "sonk"), but renaming a PostgreSQL
// database needs every other connection to it closed, which the backend still serving
// during a deploy would block. See docs/DECISIONS.md, "Rename Zinger to sonk".
const GameDatabase = "zinger"

// GameURL uses the same PostgreSQL instance and credentials, with a distinct database.
func GameURL(platformURL string) (string, error) {
	u, err := url.Parse(platformURL)
	if err != nil || u == nil || u.Host == "" || (u.Scheme != "postgres" && u.Scheme != "postgresql") {
		return "", fmt.Errorf("invalid database URL")
	}
	u.Path = "/" + GameDatabase
	u.RawPath = ""
	return u.String(), nil
}

// Migrate needs CREATEDB on first startup only. Application queries remain in queries/.
func Migrate(ctx context.Context, platformURL, platformDir, gameDir string) error {
	gameURL, err := GameURL(platformURL)
	if err != nil {
		return err
	}
	conn, err := pgx.Connect(ctx, platformURL)
	if err != nil {
		return err
	}
	// Fixed identifiers (they match GameDatabase); these statements cannot run inside a
	// goose transaction. Existing installs keep their data by renaming the older
	// wit_parade database.
	var legacy, current bool
	err = conn.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'wit_parade'), EXISTS (SELECT 1 FROM pg_database WHERE datname = 'zinger')").Scan(&legacy, &current)
	if err != nil {
		_ = conn.Close(ctx)
		return err
	}
	if legacy && !current {
		if _, err = conn.Exec(ctx, "ALTER DATABASE wit_parade RENAME TO zinger"); err != nil {
			_ = conn.Close(ctx)
			return err
		}
	}
	_, err = conn.Exec(ctx, "CREATE DATABASE zinger")
	_ = conn.Close(ctx)
	if err != nil {
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "42P04" {
			return err
		}
	}
	for _, item := range []struct{ url, dir string }{{platformURL, platformDir}, {gameURL, gameDir}} {
		db, err := sql.Open("pgx", item.url)
		if err != nil {
			return err
		}
		provider, err := goose.NewProvider(goose.DialectPostgres, db, os.DirFS(item.dir))
		if err == nil {
			_, err = provider.Up(ctx)
		}
		_ = db.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

// Apply runs bounded startup migrations.
func Apply(platformURL string) error {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	return Migrate(ctx, platformURL, "migrations", "game_migrations")
}
