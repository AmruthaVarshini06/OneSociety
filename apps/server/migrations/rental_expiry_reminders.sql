-- ============================================================================
-- OneSociety Share & Rent: Smart Rental Expiry Reminder Notifications
-- Adds database-backed scheduling, deduplication, status tracking, and overdue
-- alert columns/tables without breaking any existing Share & Rent workflows.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Extend rental_bookings safely (including columns already written by rental-booking.service.js)
ALTER TABLE rental_bookings
    ADD COLUMN IF NOT EXISTS actual_end_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS extensions JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS early_refund_paise BIGINT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS overtime_charge_paise BIGINT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS condition_confirmed_by_owner VARCHAR(20),
    ADD COLUMN IF NOT EXISTS owner_condition_notes TEXT,
    ADD COLUMN IF NOT EXISTS final_charge_released_paise BIGINT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS deposit_refunded_paise BIGINT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS extra_charge_paise BIGINT DEFAULT 0,
    ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS rental_duration_minutes NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS reminder_rule VARCHAR(40),
    ADD COLUMN IF NOT EXISTS reminder_scheduled_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reminder_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS overdue_notified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_rental_bookings_active_expiry
    ON rental_bookings (effective_end_at)
    WHERE status IN ('IN_USE', 'OVERDUE');

CREATE INDEX IF NOT EXISTS idx_rental_bookings_reminder_due
    ON rental_bookings (reminder_scheduled_at)
    WHERE reminder_status = 'SCHEDULED';

-- 2. Persistent reminder schedule & deduplication log
CREATE TABLE IF NOT EXISTS rental_reminders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL REFERENCES rental_bookings(id) ON DELETE CASCADE,
    society_id UUID REFERENCES societies(id) ON DELETE CASCADE,
    renter_id UUID REFERENCES users(id) ON DELETE CASCADE,
    reminder_type VARCHAR(40) NOT NULL,
    schedule_version INTEGER NOT NULL DEFAULT 1,
    scheduled_for TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    sent_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_rental_reminder_booking_type_ver UNIQUE (booking_id, reminder_type, schedule_version)
);

CREATE INDEX IF NOT EXISTS idx_rental_reminders_pending_due
    ON rental_reminders (scheduled_for)
    WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_rental_reminders_booking_id
    ON rental_reminders (booking_id);

-- Row Level Security (consistent with other OneSociety R3 tables)
ALTER TABLE rental_reminders ENABLE ROW LEVEL SECURITY;
