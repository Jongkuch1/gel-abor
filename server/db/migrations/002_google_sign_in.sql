-- Google sign-in (FR25). A user can sign in with a password, a Google account, or both.
ALTER TABLE users
  ADD COLUMN google_id varchar(64) UNIQUE,
  ADD COLUMN email     varchar(255);
