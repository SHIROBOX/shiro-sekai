CREATE TABLE swiss_tournaments (
    id                   BIGSERIAL PRIMARY KEY,
    owner_user_id        BIGINT       NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    session_code         VARCHAR(32)  NOT NULL,
    name                 VARCHAR(150) NOT NULL,
    phase                VARCHAR(20)  NOT NULL DEFAULT 'setup',
    total_rounds         INT          NOT NULL DEFAULT 3,
    round_minutes        INT          NOT NULL DEFAULT 45,
    shuffle_round1       BOOLEAN      NOT NULL DEFAULT TRUE,
    active_tab           VARCHAR(20)  NOT NULL DEFAULT 'current',
    remaining_seconds    INT          NOT NULL DEFAULT 2700,
    timer_running        BOOLEAN      NOT NULL DEFAULT FALSE,
    deadline_ms          BIGINT,
    sound_alert          BOOLEAN      NOT NULL DEFAULT TRUE,
    current_round_number INT          NOT NULL DEFAULT 0,
    champion_name        VARCHAR(100),
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_swiss_tournament_owner_session UNIQUE (owner_user_id, session_code)
);

CREATE INDEX idx_swiss_tournaments_owner_updated ON swiss_tournaments (owner_user_id, updated_at DESC);

CREATE TABLE swiss_tournament_players (
    id               BIGSERIAL PRIMARY KEY,
    tournament_id    BIGINT       NOT NULL REFERENCES swiss_tournaments(id) ON DELETE CASCADE,
    client_player_id VARCHAR(40)  NOT NULL,
    name             VARCHAR(100) NOT NULL,
    note             VARCHAR(120),
    seed             INT          NOT NULL,
    dropped          BOOLEAN      NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_swiss_players_tournament ON swiss_tournament_players (tournament_id, seed);

CREATE TABLE swiss_rounds (
    id               BIGSERIAL PRIMARY KEY,
    tournament_id    BIGINT      NOT NULL REFERENCES swiss_tournaments(id) ON DELETE CASCADE,
    round_number     INT         NOT NULL,
    duration_minutes INT         NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'paired'
);

CREATE INDEX idx_swiss_rounds_tournament ON swiss_rounds (tournament_id, round_number);

CREATE TABLE swiss_matches (
    id                BIGSERIAL PRIMARY KEY,
    round_id          BIGINT      NOT NULL REFERENCES swiss_rounds(id) ON DELETE CASCADE,
    client_match_id   VARCHAR(40) NOT NULL,
    table_number      INT         NOT NULL,
    player1_client_id VARCHAR(40) NOT NULL,
    player2_client_id VARCHAR(40),
    score1            INT,
    score2            INT,
    outcome           VARCHAR(20) NOT NULL DEFAULT 'pending',
    is_rematch        BOOLEAN     NOT NULL DEFAULT FALSE
);

CREATE INDEX idx_swiss_matches_round ON swiss_matches (round_id, table_number);
