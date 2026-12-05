CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE membership_status AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
CREATE TYPE membership_role AS ENUM ('RESIDENT', 'SOCIETY_ADMIN', 'PLATFORM_ADMIN');
CREATE TYPE listing_type AS ENUM ('BORROW', 'RENT', 'SELL', 'GIVEAWAY', 'SERVICE');
CREATE TYPE listing_status AS ENUM ('AVAILABLE', 'INACTIVE');
CREATE TYPE reservation_state AS ENUM (
  'REQUESTED', 'ACCEPTED', 'CONFIRMED', 'PICKUP_SCHEDULED', 'ACTIVE',
  'RETURN_REQUESTED', 'COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'DISPUTED'
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(254) NOT NULL,
  display_name varchar(80) NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE societies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  invite_code varchar(80) NOT NULL UNIQUE,
  location geography(Point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX societies_location_gist ON societies USING gist (location);

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  society_id uuid NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  status membership_status NOT NULL DEFAULT 'PENDING',
  role membership_role NOT NULL DEFAULT 'RESIDENT',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memberships_user_society_unique UNIQUE (user_id, society_id)
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  society_id uuid NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title varchar(120) NOT NULL,
  description text NOT NULL DEFAULT '',
  category varchar(50) NOT NULL,
  type listing_type NOT NULL,
  price_paise integer NOT NULL DEFAULT 0 CHECK (price_paise >= 0),
  security_deposit_paise integer NOT NULL DEFAULT 0 CHECK (security_deposit_paise >= 0),
  status listing_status NOT NULL DEFAULT 'AVAILABLE',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX listings_society_status_idx ON listings (society_id, status);
CREATE INDEX listings_search_idx ON listings USING gin (
  to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(category, ''))
);

CREATE TABLE community_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  society_id uuid NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title varchar(120) NOT NULL,
  category varchar(50) NOT NULL,
  budget_paise integer NOT NULL DEFAULT 0 CHECK (budget_paise >= 0),
  needed_by timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX community_requests_society_idx ON community_requests (society_id, created_at DESC);

CREATE TABLE confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action varchar(40) NOT NULL,
  token_hash varchar(64) NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);

CREATE TABLE reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  society_id uuid NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
  borrower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  state reservation_state NOT NULL DEFAULT 'REQUESTED',
  idempotency_key varchar(128) NOT NULL,
  confirmation_token_hash varchar(64) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  CONSTRAINT reservations_borrower_idempotency_unique UNIQUE (borrower_id, idempotency_key),
  CONSTRAINT reservations_no_overlapping_active_windows
    EXCLUDE USING gist (
      listing_id WITH =,
      tstzrange(start_at, end_at, '[)') WITH &&
    )
    WHERE (state IN ('REQUESTED', 'ACCEPTED', 'CONFIRMED', 'PICKUP_SCHEDULED', 'ACTIVE', 'RETURN_REQUESTED'))
);
