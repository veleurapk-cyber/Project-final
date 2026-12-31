/*
# VELEURA Phase 2 — email_logs sending status

1. Plain-English explanation
   Adds an intermediate 'sending' status to email_logs so the mailer can
   atomically claim a job before delivering it (preventing duplicate
   emails when multiple workers run concurrently).

2. Changes
   - email_logs.status CHECK now allows 'pending', 'sending', 'sent',
     'failed'.

3. Security
   None; internal status workflow only.
*/

ALTER TABLE public.email_logs DROP CONSTRAINT IF EXISTS email_logs_kind_check;
ALTER TABLE public.email_logs ADD CONSTRAINT email_logs_kind_check
  CHECK (kind IN ('owner_new_order','customer_confirmation','order_status_update'));
ALTER TABLE public.email_logs DROP CONSTRAINT IF EXISTS email_logs_status_check;
ALTER TABLE public.email_logs ADD CONSTRAINT email_logs_status_check
  CHECK (status IN ('pending','sending','sent','failed'));
