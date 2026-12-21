-- Gel Abor initial schema. Follows the data dictionary in Chapter Three of the proposal
-- (Tables 3.17 to 3.23). Differences are listed in the README.

CREATE TABLE roles (
  id          smallint PRIMARY KEY,
  name        varchar(20) NOT NULL UNIQUE CHECK (name IN ('reporter', 'county_authority', 'state_admin')),
  description text NOT NULL
);

INSERT INTO roles (id, name, description) VALUES
  (1, 'reporter', 'Community reporter: submits and tracks own reports'),
  (2, 'county_authority', 'County authority: verifies and responds to reports in one county'),
  (3, 'state_admin', 'State administrator: all counties, users, system health');

CREATE TABLE counties (
  id          smallint PRIMARY KEY,
  name        varchar(60) NOT NULL UNIQUE,
  payams      text[] NOT NULL,
  -- Approximate payam centres for the map: {"Kongor": [lat, lng], ...}
  payam_points jsonb NOT NULL DEFAULT '{}'::jsonb,
  centre_lat  numeric(8,5),
  centre_lng  numeric(8,5),
  status      varchar(12) NOT NULL DEFAULT 'not_set_up' CHECK (status IN ('live', 'test', 'not_set_up'))
);

CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id          smallint NOT NULL REFERENCES roles(id),
  county_id        smallint REFERENCES counties(id),
  name             varchar(100),
  home_payam       varchar(40),
  phone_encrypted  bytea NOT NULL,
  phone_hash       char(64) NOT NULL UNIQUE,
  phone_last3      char(3) NOT NULL,
  password_hash    varchar(100),
  language         varchar(3) NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ar', 'din', 'nus')),
  is_active        boolean NOT NULL DEFAULT true,
  failed_logins    smallint NOT NULL DEFAULT 0,
  locked_until     timestamptz,
  token_version    integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  -- Role and county rule (use case UC6): county authorities need a county,
  -- the state administrator must not have one.
  CONSTRAINT users_role_county CHECK (
    (role_id = 2 AND county_id IS NOT NULL) OR
    (role_id = 3 AND county_id IS NULL) OR
    (role_id = 1)
  )
);

CREATE TABLE flood_events (
  id          serial PRIMARY KEY,
  county_id   smallint NOT NULL REFERENCES counties(id),
  payam       varchar(40),
  title       varchar(120) NOT NULL,
  created_by  uuid NOT NULL REFERENCES users(id),
  opened_at   timestamptz NOT NULL DEFAULT now(),
  closed_at   timestamptz
);

CREATE SEQUENCE report_number_seq START 1000;

CREATE TABLE reports (
  id                varchar(12) PRIMARY KEY DEFAULT ('GA-' || nextval('report_number_seq')),
  reporter_id       uuid NOT NULL REFERENCES users(id),
  on_behalf         boolean NOT NULL DEFAULT false,
  county_id         smallint NOT NULL REFERENCES counties(id),
  payam             varchar(40) NOT NULL DEFAULT 'not given',
  place_text        varchar(120),
  lat               numeric(8,5),
  lng               numeric(8,5),
  severity          varchar(10) NOT NULL CHECK (severity IN ('Low', 'Moderate', 'High', 'Severe', 'not_given')),
  channel           varchar(5) NOT NULL CHECK (channel IN ('voice', 'sms', 'ussd', 'web')),
  description_text  varchar(1000),
  audio_key         text,
  audio_url         text,
  audio_seconds     smallint,
  photo_key         text,
  status            varchar(10) NOT NULL DEFAULT 'Awaiting'
                    CHECK (status IN ('Awaiting', 'Verified', 'Help sent', 'Resolved', 'Rejected')),
  held_for_review   boolean NOT NULL DEFAULT false,
  event_id          integer REFERENCES flood_events(id),
  gateway_ref       varchar(100) UNIQUE,
  device_ref        uuid UNIQUE,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reports_county_status_idx ON reports (county_id, status);
CREATE INDEX reports_created_idx ON reports (created_at DESC);
CREATE INDEX reports_reporter_idx ON reports (reporter_id);

CREATE TABLE status_changes (
  id           bigserial PRIMARY KEY,
  report_id    varchar(12) NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  actor_id     uuid REFERENCES users(id),
  from_status  varchar(10),
  to_status    varchar(10) NOT NULL,
  reason       varchar(30),
  note         text,
  changed_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rejected_needs_reason CHECK (to_status <> 'Rejected' OR reason IS NOT NULL)
);

CREATE INDEX status_changes_report_idx ON status_changes (report_id, changed_at);

CREATE TABLE receipts (
  id                 bigserial PRIMARY KEY,
  report_id          varchar(12) NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
  verification_code  char(8) NOT NULL UNIQUE CHECK (verification_code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$'),
  issued_at          timestamptz NOT NULL DEFAULT now(),
  lookup_count       integer NOT NULL DEFAULT 0
);

CREATE TABLE sms_messages (
  id                  bigserial PRIMARY KEY,
  report_id           varchar(12) REFERENCES reports(id) ON DELETE SET NULL,
  user_id             uuid REFERENCES users(id),
  direction           varchar(3) NOT NULL CHECK (direction IN ('in', 'out')),
  template            varchar(4),
  phone_encrypted     bytea NOT NULL,
  phone_last3         char(3),
  body                varchar(480) NOT NULL,
  gateway_message_id  varchar(100) UNIQUE,
  gateway_status      varchar(14) NOT NULL DEFAULT 'queued'
                      CHECK (gateway_status IN ('queued', 'sent', 'delivered', 'failed', 'undeliverable', 'received', 'needs_review')),
  attempts            smallint NOT NULL DEFAULT 0,
  max_attempts        smallint NOT NULL DEFAULT 6,
  last_error          text,
  next_attempt_at     timestamptz,
  first_attempt_at    timestamptz,
  queued_at           timestamptz NOT NULL DEFAULT now(),
  sent_at             timestamptz,
  delivered_at        timestamptz
);

CREATE INDEX sms_due_idx ON sms_messages (gateway_status, next_attempt_at);
CREATE INDEX sms_user_idx ON sms_messages (user_id, queued_at DESC);

CREATE TABLE audit_log (
  id           bigserial PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id),
  action       varchar(30) NOT NULL,
  target_type  varchar(30) NOT NULL,
  target_id    varchar(64) NOT NULL,
  detail       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_created_idx ON audit_log (created_at DESC);

-- The audit log is insert-only.
CREATE FUNCTION audit_log_no_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is insert-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_insert_only
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_no_change();

-- One-time codes for password reset and first sign-in (SMS template T8).
CREATE TABLE one_time_codes (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   char(64) NOT NULL,
  purpose     varchar(10) NOT NULL CHECK (purpose IN ('reset', 'signin')),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  attempts    smallint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Voice call (IVR) state between gateway callbacks.
CREATE TABLE voice_sessions (
  session_id     varchar(100) PRIMARY KEY,
  phone_encrypted bytea NOT NULL,
  phone_hash     char(64) NOT NULL,
  step           varchar(10) NOT NULL DEFAULT 'V1',
  retries        smallint NOT NULL DEFAULT 0,
  rerecorded     boolean NOT NULL DEFAULT false,
  payam          varchar(40),
  severity       varchar(10),
  recording_url  text,
  report_id      varchar(12) REFERENCES reports(id),
  outcome        varchar(20),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- Events shown on the System health page.
CREATE TABLE system_events (
  id          bigserial PRIMARY KEY,
  service     varchar(30) NOT NULL,
  level       varchar(8) NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
  message     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
