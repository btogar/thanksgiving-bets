CREATE TABLE IF NOT EXISTS picks (player TEXT NOT NULL, bet_id TEXT NOT NULL, choice TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (player, bet_id));
CREATE TABLE IF NOT EXISTS results (bet_id TEXT PRIMARY KEY, choice TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS custom_bets (id TEXT PRIMARY KEY, emoji TEXT NOT NULL, q TEXT NOT NULL, options TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT OR IGNORE INTO settings (key, value) VALUES ('locked', '0');
-- The commissioner PIN lives in settings under key 'pin' and is set directly in the database, not here.
