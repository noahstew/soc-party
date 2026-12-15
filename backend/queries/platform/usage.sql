-- Anonymous usage totals (#35). The writes are used by platform.UsageWriter. The
-- reports below take no parameters, so each one can also be pasted into psql or the
-- Neon SQL editor as it is (see docs/DEPLOYMENT.md, "Usage totals"). Reports use the
-- owner's time zone, America/Vancouver.

-- name: SaveUsageHour :exec
-- Adds one save to the hour's totals. samples is 1 for the first save in a minute and 0
-- otherwise; the sums then grow by that minute's gauges. Peaks keep the largest value.
INSERT INTO usage_hours (
    hour, samples, players_peak, players_sum, rooms_peak, rooms_sum, games_peak, games_sum,
    rooms_created, players_joined, rooms_refused
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
ON CONFLICT (hour) DO UPDATE SET
    samples = LEAST(usage_hours.samples + EXCLUDED.samples, 60),
    players_peak = GREATEST(usage_hours.players_peak, EXCLUDED.players_peak),
    players_sum = usage_hours.players_sum + EXCLUDED.players_sum,
    rooms_peak = GREATEST(usage_hours.rooms_peak, EXCLUDED.rooms_peak),
    rooms_sum = usage_hours.rooms_sum + EXCLUDED.rooms_sum,
    games_peak = GREATEST(usage_hours.games_peak, EXCLUDED.games_peak),
    games_sum = usage_hours.games_sum + EXCLUDED.games_sum,
    rooms_created = usage_hours.rooms_created + EXCLUDED.rooms_created,
    players_joined = usage_hours.players_joined + EXCLUDED.players_joined,
    rooms_refused = usage_hours.rooms_refused + EXCLUDED.rooms_refused;

-- name: SaveUsageNow :exec
INSERT INTO usage_now (singleton, sampled_at, players, rooms, games, room_limit)
VALUES (true, $1, $2, $3, $4, $5)
ON CONFLICT (singleton) DO UPDATE SET
    sampled_at = EXCLUDED.sampled_at,
    players = EXCLUDED.players,
    rooms = EXCLUDED.rooms,
    games = EXCLUDED.games,
    room_limit = EXCLUDED.room_limit;

-- name: StartUsageGame :exec
-- A repeated start of the same record is ignored, so it is counted once.
INSERT INTO usage_games (id, game_id, started_hour, players, pack_slugs, replay)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (id) DO NOTHING;

-- name: FinishUsageGame :exec
-- Only the first finish of a record counts.
UPDATE usage_games SET finished = true, length_seconds = $2 WHERE id = $1 AND NOT finished;

-- name: UsageNow :one
-- The latest sample. stale means it is more than three minutes old: no rooms are open
-- or the backend is asleep, so the numbers are not current.
SELECT sampled_at, players, rooms, games, room_limit,
    (now() - sampled_at > interval '3 minutes')::boolean AS stale
FROM usage_now;

-- name: UsageLast30Days :many
-- One row per local day for the last 30 days, including days with no activity.
-- Averages divide by every minute of the day, so minutes with no open rooms count as
-- zero (a daylight-saving day is still divided by 1,440).
WITH days AS (
    SELECT (now() AT TIME ZONE 'America/Vancouver')::date - i AS day
    FROM generate_series(0, 29) AS i
), hours AS (
    SELECT (hour AT TIME ZONE 'America/Vancouver')::date AS day,
        max(players_peak) AS players_peak, sum(players_sum) AS players_sum,
        max(rooms_peak) AS rooms_peak, sum(rooms_sum) AS rooms_sum,
        max(games_peak) AS games_peak,
        sum(rooms_created) AS rooms_created, sum(players_joined) AS players_joined,
        sum(rooms_refused) AS rooms_refused
    FROM usage_hours
    WHERE hour >= now() - interval '31 days'
    GROUP BY 1
), games AS (
    SELECT (started_hour AT TIME ZONE 'America/Vancouver')::date AS day,
        count(*) AS started,
        count(*) FILTER (WHERE finished) AS finished,
        count(*) FILTER (WHERE replay) AS replays,
        avg(players) AS players,
        avg(length_seconds) FILTER (WHERE finished) AS length_seconds
    FROM usage_games
    WHERE started_hour >= now() - interval '31 days'
    GROUP BY 1
)
SELECT days.day::date AS day,
    coalesce(hours.players_peak, 0)::integer AS players_peak,
    round(coalesce(hours.players_sum, 0) / 1440.0, 2)::float8 AS players_avg,
    coalesce(hours.rooms_peak, 0)::integer AS rooms_peak,
    round(coalesce(hours.rooms_sum, 0) / 1440.0, 2)::float8 AS rooms_avg,
    coalesce(hours.games_peak, 0)::integer AS games_peak,
    coalesce(hours.rooms_created, 0)::integer AS rooms_created,
    coalesce(hours.players_joined, 0)::integer AS players_joined,
    coalesce(hours.rooms_refused, 0)::integer AS rooms_refused,
    coalesce(games.started, 0)::integer AS games_started,
    coalesce(games.finished, 0)::integer AS games_finished,
    coalesce(games.replays, 0)::integer AS replays,
    round(coalesce(games.players, 0), 1)::float8 AS players_per_game,
    round(coalesce(games.length_seconds, 0))::integer AS finished_length_seconds
FROM days
LEFT JOIN hours ON hours.day = days.day
LEFT JOIN games ON games.day = days.day
ORDER BY days.day;

-- name: UsagePlayersByHourOfWeek :many
-- Average and peak connected players for each local weekday (1 = Monday) and hour,
-- over the last 28 full days. Hours with no open rooms count as zero.
WITH hours AS (
    SELECT date_trunc('hour', now()) - i * interval '1 hour' AS hour
    FROM generate_series(1, 28 * 24) AS i
)
SELECT extract(isodow FROM hours.hour AT TIME ZONE 'America/Vancouver')::integer AS weekday,
    extract(hour FROM hours.hour AT TIME ZONE 'America/Vancouver')::integer AS local_hour,
    round(avg(coalesce(usage_hours.players_sum, 0) / 60.0), 2)::float8 AS players_avg,
    coalesce(max(usage_hours.players_peak), 0)::integer AS players_peak
FROM hours
LEFT JOIN usage_hours ON usage_hours.hour = hours.hour
GROUP BY 1, 2
ORDER BY 1, 2;

-- name: UsageTopPacks :many
-- How many games picked each pack in the last 30 days, most picked first. A game with
-- several packs counts once for each.
SELECT pack_slug::text AS pack_slug,
    count(*)::integer AS games,
    count(*) FILTER (WHERE finished)::integer AS finished
FROM usage_games CROSS JOIN LATERAL unnest(pack_slugs) AS pack_slug
WHERE started_hour >= now() - interval '30 days'
GROUP BY pack_slug
ORDER BY games DESC, pack_slug;
