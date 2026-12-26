-- Archivio per gara 2023+, valutazione dei set di gomme 2025+ e prospetto dei circuiti 2027.
-- Tabelle additive: catalogo GP, analisi e API esistenti non cambiano.
create table catalog.season_calendar (
  season smallint not null check (season >= 1950),
  round smallint not null check (round between 1 and 30),
  circuit_id varchar(100) not null references f1db.circuit(id),
  name text not null,
  start_date date not null,
  race_date date not null,
  source_url text not null check (source_url ~ '^https://'),
  verified_at timestamptz not null,
  primary key (season, round),
  unique (season, circuit_id),
  check (race_date >= start_date)
);
create index season_calendar_circuit_idx on catalog.season_calendar(circuit_id);

create table catalog.season_lineup (
  season smallint not null check (season >= 1950),
  driver_id bigint not null references catalog.driver(id),
  team_id bigint not null references catalog.team(id),
  source_url text not null check (source_url ~ '^https://'),
  verified_at timestamptz not null,
  primary key (season, driver_id)
);
create index season_lineup_team_idx on catalog.season_lineup(team_id);
create index season_lineup_driver_idx on catalog.season_lineup(driver_id);

create table ratings.driver_race_rating (
  race_id integer not null references f1db.race(id),
  driver_id varchar(100) not null references f1db.driver(id),
  constructor_id varchar(100) not null references f1db.constructor(id),
  grid_position integer,
  qualifying_position integer,
  race_position integer,
  race_position_text varchar(4) not null,
  points numeric(8,2) not null check (points >= 0),
  laps integer,
  pit_stops integer,
  time_penalty_ms integer,
  retirement_reason text,
  race_score numeric(5,2) check (race_score between 0 and 100),
  qualifying_score numeric(5,2) check (qualifying_score between 0 and 100),
  race_pace_score numeric(5,2) check (race_pace_score between 0 and 100),
  race_pace_laps integer not null default 0 check (race_pace_laps >= 0),
  race_pace_delta_percent numeric(8,3),
  tyre_management_score numeric(5,2) check (tyre_management_score between 0 and 100),
  tyre_management_stints integer not null default 0 check (tyre_management_stints >= 0),
  tyre_duration_score numeric(5,2) check (tyre_duration_score between 0 and 100),
  tyre_performance_score numeric(5,2) check (tyre_performance_score between 0 and 100),
  overall_score numeric(5,2) check (overall_score between 0 and 100),
  weight_coverage smallint not null check (weight_coverage between 0 and 100),
  method_version text not null,
  sources text[] not null check (cardinality(sources) > 0),
  calculated_at timestamptz not null default now(),
  primary key (race_id, driver_id)
);
create index driver_race_rating_driver_idx on ratings.driver_race_rating(driver_id);
create index driver_race_rating_constructor_idx on ratings.driver_race_rating(constructor_id);

create table ratings.tyre_nomination (
  race_id integer not null references f1db.race(id),
  compound text not null check (compound in ('SOFT','MEDIUM','HARD')),
  pirelli_code varchar(2) not null check (pirelli_code ~ '^C[0-6]$'),
  source_url text not null check (source_url ~ '^https://'),
  primary key (race_id, compound),
  unique (race_id, pirelli_code)
);

create table ratings.tyre_stint (
  race_id integer not null references f1db.race(id),
  driver_id varchar(100) not null references f1db.driver(id),
  constructor_id varchar(100) not null references f1db.constructor(id),
  stint_number smallint not null check (stint_number > 0),
  label text not null,
  compound text check (compound in ('SOFT','MEDIUM','HARD','INTERMEDIATE','WET')),
  pirelli_code varchar(2) check (pirelli_code ~ '^C[0-6]$'),
  lap_start smallint not null check (lap_start > 0),
  lap_end smallint not null,
  laps_completed smallint generated always as (lap_end - lap_start + 1) stored,
  tyre_age_at_start smallint check (tyre_age_at_start >= 0),
  end_reason text not null check (end_reason in ('pit','pit_neutralizzazione','bandiera_rossa','ritiro','arrivo')),
  boundaries_verified boolean not null,
  duration_score numeric(5,2) check (duration_score between 0 and 100),
  performance_score numeric(5,2) check (performance_score between 0 and 100),
  relative_degradation_percent_per_lap numeric(8,4),
  standard_error numeric(8,4) check (standard_error >= 0),
  clean_laps smallint not null check (clean_laps >= 0),
  missing_reason text,
  method_version text not null,
  sources text[] not null check (cardinality(sources) > 0),
  calculated_at timestamptz not null default now(),
  primary key (race_id, driver_id, stint_number),
  check (lap_end >= lap_start),
  check (performance_score is null or clean_laps > 0),
  check (boundaries_verified or (duration_score is null and performance_score is null))
);
create index tyre_stint_driver_idx on ratings.tyre_stint(driver_id);
create index tyre_stint_constructor_idx on ratings.tyre_stint(constructor_id);

create table ratings.tyre_usage (
  race_id integer not null references f1db.race(id),
  session_type text not null check (session_type in ('RACE','QUALIFYING')),
  driver_id varchar(100) not null references f1db.driver(id),
  constructor_id varchar(100) not null references f1db.constructor(id),
  compound text not null check (compound in ('SOFT','MEDIUM','HARD','INTERMEDIATE','WET')),
  pirelli_code varchar(2) check (pirelli_code ~ '^C[0-6]$'),
  sets_used smallint not null check (sets_used > 0),
  laps smallint not null check (laps > 0),
  best_time_ms integer check (best_time_ms > 0),
  segments jsonb not null default '[]'::jsonb check (jsonb_typeof(segments) = 'array'),
  duration_score numeric(5,2) check (duration_score between 0 and 100),
  performance_score numeric(5,2) check (performance_score between 0 and 100),
  overall_score numeric(5,2) check (overall_score between 0 and 100),
  method_version text not null,
  sources text[] not null check (cardinality(sources) > 0),
  calculated_at timestamptz not null default now(),
  primary key (race_id, session_type, driver_id, compound)
);
create index tyre_usage_driver_idx on ratings.tyre_usage(driver_id);
create index tyre_usage_constructor_idx on ratings.tyre_usage(constructor_id);

create table ratings.compound_performance (
  race_id integer not null references f1db.race(id),
  session_type text not null check (session_type in ('RACE','QUALIFYING')),
  compound text not null check (compound in ('SOFT','MEDIUM','HARD','INTERMEDIATE','WET')),
  pirelli_code varchar(2) check (pirelli_code ~ '^C[0-6]$'),
  drivers smallint not null check (drivers > 0),
  sets_used smallint not null check (sets_used > 0),
  laps integer not null check (laps > 0),
  longest_stint smallint,
  duration_score numeric(5,2) check (duration_score between 0 and 100),
  performance_score numeric(5,2) check (performance_score between 0 and 100),
  overall_score numeric(5,2) check (overall_score between 0 and 100),
  rated_sample smallint not null check (rated_sample >= 0),
  method_version text not null,
  calculated_at timestamptz not null default now(),
  primary key (race_id, session_type, compound)
);

create table ratings.driver_circuit_outlook (
  season smallint not null,
  circuit_id varchar(100) not null,
  driver_id bigint not null,
  history_races smallint not null check (history_races >= 0),
  race_score numeric(5,2) check (race_score between 0 and 100),
  qualifying_score numeric(5,2) check (qualifying_score between 0 and 100),
  race_pace_score numeric(5,2) check (race_pace_score between 0 and 100),
  tyre_management_score numeric(5,2) check (tyre_management_score between 0 and 100),
  completion_score numeric(5,2) check (completion_score between 0 and 100),
  reliability_score numeric(5,2) check (reliability_score between 0 and 100),
  overall_score numeric(5,2) check (overall_score between 0 and 100),
  weight_coverage smallint not null check (weight_coverage between 0 and 100),
  basis text not null check (basis in ('storico_circuito_e_stagione','solo_stagione','dati_insufficienti')),
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  method_version text not null,
  calculated_at timestamptz not null default now(),
  primary key (season, circuit_id, driver_id),
  foreign key (season, circuit_id) references catalog.season_calendar(season, circuit_id),
  foreign key (season, driver_id) references catalog.season_lineup(season, driver_id)
);
create index driver_circuit_outlook_driver_idx on ratings.driver_circuit_outlook(season, driver_id);

alter table catalog.season_calendar enable row level security;
alter table catalog.season_lineup enable row level security;
alter table ratings.driver_race_rating enable row level security;
alter table ratings.tyre_nomination enable row level security;
alter table ratings.tyre_stint enable row level security;
alter table ratings.tyre_usage enable row level security;
alter table ratings.compound_performance enable row level security;
alter table ratings.driver_circuit_outlook enable row level security;
revoke all on catalog.season_calendar, catalog.season_lineup, ratings.driver_race_rating, ratings.tyre_nomination,
  ratings.tyre_stint, ratings.tyre_usage, ratings.compound_performance, ratings.driver_circuit_outlook
  from public, anon, authenticated;

comment on table ratings.driver_race_rating is 'Dati e indici osservati nella singola gara. NULL = non misurabile, mai zero. Ritiri e squalifiche non hanno race_score.';
comment on column ratings.tyre_stint.duration_score is '100 = stint più lungo della gara con la stessa mescola; richiede almeno tre stint verificati.';
comment on column ratings.tyre_stint.performance_score is 'Degrado cronometrico relativo alla media della gara: 50 = medio, sopra 50 = meno degrado. Non misura l''usura fisica.';
comment on column ratings.tyre_stint.label is 'Mescola Pirelli e giri effettuati, per esempio C3-27G.';
comment on column ratings.tyre_usage.performance_score is 'Gara: media dei degradi pesata per giri. Qualifica: distacco dalla mediana del Q1 corretta per l''evoluzione della pista.';
comment on table ratings.driver_circuit_outlook is 'Indici per i circuiti 2027 dai dati osservati 2023-2026, non risultati 2027. basis distingue i circuiti senza storico.';
