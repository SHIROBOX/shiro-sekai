ALTER TABLE swiss_tournaments
    ADD COLUMN allow_self_report BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN allow_self_register BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN payment_qr_image TEXT;

CREATE INDEX idx_swiss_tournaments_session_code
    ON swiss_tournaments (session_code, updated_at DESC, id DESC);

CREATE TABLE swiss_tournament_registrations (
    id                 BIGSERIAL PRIMARY KEY,
    tournament_id      BIGINT       NOT NULL REFERENCES swiss_tournaments(id) ON DELETE CASCADE,
    player_name        VARCHAR(100) NOT NULL,
    player_note        VARCHAR(120),
    payment_slip_image TEXT,
    status             VARCHAR(20)  NOT NULL DEFAULT 'pending',
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    reviewed_at        TIMESTAMPTZ
);

CREATE INDEX idx_swiss_registrations_tournament
    ON swiss_tournament_registrations (tournament_id, created_at DESC, id DESC);
