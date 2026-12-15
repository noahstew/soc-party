-- +goose Up
-- Anonymous usage totals (#35). They hold no names, answers, room codes, room or player
-- IDs or IP addresses, and have no foreign keys to rooms, so the closed-room purge never
-- touches them. Hours are UTC; see docs/DECISIONS.md ("Anonymous usage totals").

-- One row per UTC hour in which a room was open. Gauges are sampled once a minute while
-- rooms are open; minutes with no open rooms write nothing and count as zero, so the
-- hour's average is the sum divided by 60.
CREATE TABLE usage_hours (
    hour timestamptz PRIMARY KEY CHECK (extract(epoch FROM hour) % 3600 = 0),
    samples integer NOT NULL DEFAULT 0 CHECK (samples BETWEEN 0 AND 60),
    players_peak integer NOT NULL DEFAULT 0 CHECK (players_peak >= 0),
    players_sum integer NOT NULL DEFAULT 0 CHECK (players_sum >= 0),
    rooms_peak integer NOT NULL DEFAULT 0 CHECK (rooms_peak >= 0),
    rooms_sum integer NOT NULL DEFAULT 0 CHECK (rooms_sum >= 0),
    games_peak integer NOT NULL DEFAULT 0 CHECK (games_peak >= 0),
    games_sum integer NOT NULL DEFAULT 0 CHECK (games_sum >= 0),
    rooms_created integer NOT NULL DEFAULT 0 CHECK (rooms_created >= 0),
    players_joined integer NOT NULL DEFAULT 0 CHECK (players_joined >= 0),
    rooms_refused integer NOT NULL DEFAULT 0 CHECK (rooms_refused >= 0)
);

-- One row per game started. id is random and links only the start and finish of this
-- record; it is not a room or player ID.
CREATE TABLE usage_games (
    id text PRIMARY KEY CHECK (length(id) = 32),
    game_id text NOT NULL CHECK (length(game_id) BETWEEN 1 AND 40),
    started_hour timestamptz NOT NULL CHECK (extract(epoch FROM started_hour) % 3600 = 0),
    players integer NOT NULL CHECK (players BETWEEN 1 AND 64),
    pack_slugs text[] NOT NULL DEFAULT '{}',
    replay boolean NOT NULL,
    finished boolean NOT NULL DEFAULT false,
    length_seconds integer CHECK (length_seconds >= 0),
    CHECK (finished = (length_seconds IS NOT NULL))
);
CREATE INDEX usage_games_started ON usage_games (started_hour);

-- The latest sample, kept in a single row. A sample older than a few minutes means no
-- current data (no rooms open, or the backend is asleep), not live numbers.
CREATE TABLE usage_now (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    sampled_at timestamptz NOT NULL,
    players integer NOT NULL CHECK (players >= 0),
    rooms integer NOT NULL CHECK (rooms >= 0),
    games integer NOT NULL CHECK (games >= 0),
    room_limit integer NOT NULL CHECK (room_limit > 0)
);

-- +goose Down
DROP TABLE usage_now;
DROP TABLE usage_games;
DROP TABLE usage_hours;
