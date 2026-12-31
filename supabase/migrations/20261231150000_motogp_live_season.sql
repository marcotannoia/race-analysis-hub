-- MotoGP: soltanto la stagione in corso. Le stagioni concluse (1949-2026) stanno in backend/data/motogp/archivio.json.gz
-- e non occupano il database. Tabella additiva, separata dalla Formula 1, accessibile solo dal server.
create schema if not exists motogp;
revoke all on schema motogp from public, anon, authenticated;

create table motogp.live_season (
  season smallint primary key check (season >= 2027),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 2000000),
  update_state jsonb not null default '{}' check (jsonb_typeof(update_state) = 'object'),
  updated_at timestamptz not null default now()
);

alter table motogp.live_season enable row level security;
revoke all on all tables in schema motogp from public, anon, authenticated;
