-- Migration 018: Add 'ongoing' value to public.yatra_status enum.
-- Kept isolated in its own migration file so subsequent migrations can safely
-- reference 'ongoing' without Postgres SQLSTATE 55P04.

alter type public.yatra_status add value if not exists 'ongoing' after 'published';
