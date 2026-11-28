-- Wishlist Manager schema. Safe to run repeatedly.
create table if not exists seed_offers (id text primary key, pos integer not null, data jsonb not null);
create table if not exists seed_uploads (pos integer primary key, data jsonb not null);
create table if not exists seed_review (id text primary key, pos integer not null, data jsonb not null);

create table if not exists uploads (id text primary key, created_at timestamptz not null default now(), data jsonb not null);
create table if not exists requests (id text primary key, upload_id text not null, seq bigserial, data jsonb not null);
create index if not exists requests_upload_idx on requests (upload_id);
create table if not exists review (id text primary key, upload_id text, seq bigserial, data jsonb not null);
create table if not exists review_closed (id text primary key);
create table if not exists vertical_overrides (offer_id text primary key, vertical text not null);

create table if not exists users (username text primary key, password_hash text not null, role text not null default 'admin', created_at timestamptz not null default now());
create table if not exists sessions (token_hash text primary key, username text not null, created_at timestamptz not null default now(), expires_at timestamptz not null, ip text, user_agent text);
create index if not exists sessions_expiry_idx on sessions (expires_at);
create table if not exists login_attempts (id bigserial primary key, key text not null, at timestamptz not null default now());
create index if not exists login_attempts_idx on login_attempts (key, at);
create table if not exists audit_log (id bigserial primary key, at timestamptz not null default now(), username text, action text not null, detail text, ip text);

-- LinkedIn company pages. key is "dev:<developer>" (applies to every app of that developer) or "offer:<id>".
-- status: confirmed (set by a person), suggested (found automatically), none (looked for, or removed by a person).
create table if not exists linkedin_links (key text primary key, url text, status text not null, source text, updated_at timestamptz not null default now());

-- Advertiser (agency) offer lists. Each upload is one row; its offers are stored together.
create table if not exists advertiser_lists (id text primary key, advertiser text not null, created_at timestamptz not null default now(), active boolean not null default true, meta jsonb not null, offers jsonb not null);
create index if not exists advertiser_lists_adv_idx on advertiser_lists (lower(advertiser));

-- The sheet exactly as uploaded (cells and links), so lists can be re-read when the reading rules improve.
alter table advertiser_lists add column if not exists raw jsonb;

-- Publisher renames: every name in from_name is shown as to_name everywhere.
create table if not exists publisher_aliases (from_name text primary key, to_name text not null, updated_at timestamptz not null default now());
create table if not exists prts (id text primary key, prt text not null, linkedin text, date_added date not null default current_date, status text not null default 'Approaching', notes text);
create index if not exists prts_status_idx on prts (status);
