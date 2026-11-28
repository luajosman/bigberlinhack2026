-- Site Visit Copilot event store. Append-only; current state is derived with argMax.
CREATE DATABASE IF NOT EXISTS site_visit;

-- Observe: one row per model call
CREATE TABLE IF NOT EXISTS site_visit.llm_calls (
  ts DateTime64(3),
  visit_id String,
  run_id String,
  stage LowCardinality(String),
  model LowCardinality(String),
  latency_ms UInt32,
  input_tokens UInt32,
  output_tokens UInt32,
  cache_hit UInt8,
  ok UInt8,
  error String,
  cache_key String
) ENGINE = MergeTree ORDER BY (stage, ts);

-- Observe: pipeline stage timings and incremental re-runs
CREATE TABLE IF NOT EXISTS site_visit.pipeline_events (
  ts DateTime64(3),
  visit_id String,
  run_id String,
  stage LowCardinality(String),
  event LowCardinality(String),
  duration_ms UInt32,
  details String
) ENGINE = MergeTree ORDER BY (visit_id, ts);

-- Every version of every checklist answer (audit trail; latest = argMax(..., ts))
CREATE TABLE IF NOT EXISTS site_visit.item_results (
  ts DateTime64(3),
  visit_id String,
  run_id String,
  item_id String,
  segment LowCardinality(String),
  status LowCardinality(String),
  value String,
  confidence Float32,
  origin LowCardinality(String),
  evidence_count UInt16,
  photo_evidence UInt16,
  segment_evidence UInt16
) ENGINE = MergeTree ORDER BY (visit_id, item_id, ts);

CREATE TABLE IF NOT EXISTS site_visit.flags (
  ts DateTime64(3),
  visit_id String,
  run_id String,
  flag_id String,
  level LowCardinality(String),
  kind LowCardinality(String),
  origin LowCardinality(String),
  text String,
  item_ids Array(String)
) ENGINE = MergeTree ORDER BY (visit_id, ts);

-- User corrections, photo uploads, voice segments
CREATE TABLE IF NOT EXISTS site_visit.user_actions (
  ts DateTime64(3),
  visit_id String,
  user String,
  action LowCardinality(String),
  item_id String,
  details String
) ENGINE = MergeTree ORDER BY (visit_id, ts);

-- Secure: login, 2FA, rejected uploads, rate limits
CREATE TABLE IF NOT EXISTS site_visit.security_events (
  ts DateTime64(3),
  event LowCardinality(String),
  user String,
  ip_hash String,
  ok UInt8,
  details String
) ENGINE = MergeTree ORDER BY (event, ts);

-- Quality: eval metrics per case and run
CREATE TABLE IF NOT EXISTS site_visit.eval_metrics (
  ts DateTime64(3),
  eval_run_id String,
  case_id String,
  metric LowCardinality(String),
  value Float64,
  details String
) ENGINE = MergeTree ORDER BY (metric, ts);
