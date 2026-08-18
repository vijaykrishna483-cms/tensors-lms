# Tensors LMS

Examination platform built for Tensors, IIT Madras. Ran the KEAM engineering
entrance for 1000+ concurrent candidates across 3-hour exam windows.

## What it does

- Live exam sessions held across horizontally scaled workers via a Socket.IO
  Redis adapter, so session state survives a worker moving
- Server-authoritative timers — a refresh or a disconnect never extends a
  candidate's slot
- AI proctoring: multi-face detection and audio anomaly detection, with
  violations surfaced to invigilators live
- Question banks, candidate management, result processing

## Layout

    backend/    NestJS + TypeORM + PostgreSQL, Socket.IO with Redis adapter
    frontend/   React candidate and invigilator clients

## Running it

Each side has its own README. Copy `.env.example` to `.env` and supply your own
values — no credentials are committed to this repository.
