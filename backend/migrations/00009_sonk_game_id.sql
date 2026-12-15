-- +goose Up
-- The game ID changes from zinger to sonk (#71); see docs/DECISIONS.md, "Rename Zinger
-- to sonk". Backward compatible with the backend still serving during a deploy:
-- rooms_game_id_check accepts any registered-ID syntax (since 00005), so that backend
-- can keep saving 'zinger'. Rooms are never read back (startup closes them), and the
-- usage reports do not group by game, so rows it writes during the overlap are history
-- only. Re-running these statements is harmless.
ALTER TABLE rooms ALTER COLUMN game_id SET DEFAULT 'sonk';
UPDATE rooms SET game_id = 'sonk' WHERE game_id = 'zinger';
UPDATE usage_games SET game_id = 'sonk' WHERE game_id = 'zinger';

-- +goose Down
ALTER TABLE rooms ALTER COLUMN game_id SET DEFAULT 'zinger';
UPDATE rooms SET game_id = 'zinger' WHERE game_id = 'sonk';
UPDATE usage_games SET game_id = 'zinger' WHERE game_id = 'sonk';
