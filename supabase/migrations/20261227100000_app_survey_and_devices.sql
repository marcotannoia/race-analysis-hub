-- Voti del sondaggio e dispositivi per le notifiche dell'app. Tabelle additive, accessibili solo dal server.
-- Il voto è legato a un codice casuale creato dall'app: nessun nome, email o indirizzo IP.
create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

create table app.survey_vote (
  season smallint not null check (season >= 2027),
  round smallint not null check (round between 1 and 30),
  participant uuid not null,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (season, round, participant)
);
create index survey_vote_participant_idx on app.survey_vote(participant);

create table app.device (
  token text primary key check (token ~ '^[0-9a-f]{64,200}$'),
  environment text not null check (environment in ('produzione', 'sviluppo')),
  language text not null check (language in ('it', 'en', 'fr', 'pt', 'es', 'de')),
  favourites text[] not null default '{}',
  topics text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table app.survey_vote enable row level security;
alter table app.device enable row level security;
revoke all on all tables in schema app from public, anon, authenticated;
