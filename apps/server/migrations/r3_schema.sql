-- ============================================================================
-- OneSociety R3 Migration:
-- 1. Category-based service provider roles (plumber, electrician, security, housekeeping, other)
-- 2. AI-based automatic complaint classification & confidence
-- 3. Multi-recipient complaint provider requests & atomic first-response assignment
-- 4. Automatic Step 1 (Contact) completion metadata (preserving Step 2+ exactly)
-- 5. Category-based SLA configuration & deduplicated escalation history
-- 6. Working / resolution time tracking & resident 1-5 star ratings
-- 7. R3 Item Lending / Sharing Board with overlap prevention & 1-day return reminders
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------------
-- 1. Users & Service Providers: Category-based worker roles
-- ---------------------------------------------------------------------------
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS service_category VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_users_society_role_active
    ON users(society_id, role, is_active);

CREATE INDEX IF NOT EXISTS idx_users_society_service_cat
    ON users(society_id, service_category)
    WHERE service_category IS NOT NULL;

ALTER TABLE service_providers
    ADD COLUMN IF NOT EXISTS service_role VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_service_providers_soc_role_status
    ON service_providers(society_id, service_role, status, is_active);

-- ---------------------------------------------------------------------------
-- 2. Issue Clusters: AI classification, worker assignment, Step 1 auto-complete,
--    SLA tracking, working/resolution timestamps, Step 2-4 persistence fields
-- ---------------------------------------------------------------------------
ALTER TABLE issue_clusters
    ADD COLUMN IF NOT EXISTS ai_category VARCHAR(50),
    ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(5,4),
    ADD COLUMN IF NOT EXISTS ai_severity INTEGER,
    ADD COLUMN IF NOT EXISTS ai_reason TEXT,
    ADD COLUMN IF NOT EXISTS ai_corrected_category VARCHAR(50),
    ADD COLUMN IF NOT EXISTS ai_corrected_by UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS ai_corrected_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS scope_status VARCHAR(40),
    ADD COLUMN IF NOT EXISTS assigned_provider_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assigned_provider_name VARCHAR(255),
    ADD COLUMN IF NOT EXISTS assigned_provider_phone VARCHAR(50),
    ADD COLUMN IF NOT EXISTS assigned_provider_category VARCHAR(50),
    ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS assignment_mode VARCHAR(30) DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS step1_auto_completed BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS step1_completed_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS step1_completed_by_mode VARCHAR(40),
    ADD COLUMN IF NOT EXISTS sla_hours NUMERIC(10,4) DEFAULT 24,
    ADD COLUMN IF NOT EXISTS sla_minutes NUMERIC(10,2) DEFAULT 1440,
    ADD COLUMN IF NOT EXISTS sla_deadline_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS sla_status VARCHAR(30) DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS sla_approaching_notified_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS sla_escalated_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS work_started_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS work_completed_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS solved_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS active_work_minutes NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS total_resolution_minutes NUMERIC(12,2),
    ADD COLUMN IF NOT EXISTS progress_updates JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS after_photos JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS completion_note TEXT,
    ADD COLUMN IF NOT EXISTS payment_info JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS reopen_history JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS assigned_vendors_json JSONB DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_issue_clusters_soc_status
    ON issue_clusters(society_id, status);

CREATE INDEX IF NOT EXISTS idx_issue_clusters_sla_pending
    ON issue_clusters(sla_status, sla_deadline_at)
    WHERE assigned_provider_user_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_issue_clusters_ai_cat
    ON issue_clusters(society_id, ai_category);

CREATE INDEX IF NOT EXISTS idx_issue_clusters_assigned_provider
    ON issue_clusters(assigned_provider_user_id)
    WHERE assigned_provider_user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Complaints: title + AI prediction metadata per resident complaint
-- ---------------------------------------------------------------------------
ALTER TABLE complaints
    ADD COLUMN IF NOT EXISTS title VARCHAR(255),
    ADD COLUMN IF NOT EXISTS ai_category VARCHAR(50),
    ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(5,4),
    ADD COLUMN IF NOT EXISTS ai_severity INTEGER,
    ADD COLUMN IF NOT EXISTS ai_priority VARCHAR(20),
    ADD COLUMN IF NOT EXISTS scope_status VARCHAR(40);

CREATE INDEX IF NOT EXISTS idx_complaints_cluster_id ON complaints(cluster_id);
CREATE INDEX IF NOT EXISTS idx_complaints_resident_id ON complaints(resident_id);

-- ---------------------------------------------------------------------------
-- 4. Multi-recipient Complaint Provider Requests (ONE complaint, many workers)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_provider_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cluster_id UUID NOT NULL REFERENCES issue_clusters(id) ON DELETE CASCADE,
    complaint_id UUID REFERENCES complaints(id) ON DELETE SET NULL,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    provider_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_category VARCHAR(50) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'TAKEN_BY_OTHER', 'EXPIRED')),
    rejection_reason TEXT,
    responded_at TIMESTAMP WITH TIME ZONE,
    notified_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (cluster_id, provider_user_id)
);

CREATE INDEX IF NOT EXISTS idx_cpr_provider_status
    ON complaint_provider_requests(provider_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cpr_cluster_status
    ON complaint_provider_requests(cluster_id, status);

-- ---------------------------------------------------------------------------
-- 5. Category-Based SLA Configurations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_sla_configs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    category VARCHAR(50) NOT NULL
        CHECK (category IN ('Plumbing', 'Electrical', 'Security', 'Housekeeping', 'Other')),
    sla_hours NUMERIC(10,4) NOT NULL DEFAULT 24 CHECK (sla_hours > 0),
    sla_minutes NUMERIC(10,2) NOT NULL DEFAULT 1440 CHECK (sla_minutes > 0),
    warning_before_minutes NUMERIC(10,2) NOT NULL DEFAULT 120 CHECK (warning_before_minutes >= 0),
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (society_id, category)
);

CREATE INDEX IF NOT EXISTS idx_sla_configs_society
    ON complaint_sla_configs(society_id);

-- ---------------------------------------------------------------------------
-- 6. SLA Escalation History (deduplicated per cluster + event_type)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_sla_escalations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cluster_id UUID NOT NULL REFERENCES issue_clusters(id) ON DELETE CASCADE,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    event_type VARCHAR(40) NOT NULL
        CHECK (event_type IN ('APPROACHING', 'OVERDUE_ESCALATED')),
    triggered_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    notified_president_ids JSONB DEFAULT '[]'::jsonb,
    details JSONB DEFAULT '{}'::jsonb,
    UNIQUE (cluster_id, event_type)
);

CREATE INDEX IF NOT EXISTS idx_sla_escalations_society
    ON complaint_sla_escalations(society_id, triggered_at DESC);

-- ---------------------------------------------------------------------------
-- 7. Resident Complaint Ratings (1-5 stars after resolution, no duplicates)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_ratings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cluster_id UUID NOT NULL REFERENCES issue_clusters(id) ON DELETE CASCADE,
    complaint_id UUID REFERENCES complaints(id) ON DELETE SET NULL,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    resident_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    category VARCHAR(50) NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE (cluster_id, resident_id)
);

CREATE INDEX IF NOT EXISTS idx_complaint_ratings_cluster
    ON complaint_ratings(cluster_id);

CREATE INDEX IF NOT EXISTS idx_complaint_ratings_provider
    ON complaint_ratings(provider_user_id)
    WHERE provider_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_complaint_ratings_society_cat
    ON complaint_ratings(society_id, category);

-- ---------------------------------------------------------------------------
-- 8. R3 Item Lending / Sharing Board (Zero-fee peer borrowing with due dates)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lending_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    owner_name VARCHAR(255) NOT NULL,
    flat_id UUID REFERENCES flats(id) ON DELETE SET NULL,
    flat_number VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT,
    photo_url TEXT,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    available_from DATE,
    available_until DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lending_items_society_avail
    ON lending_items(society_id, is_available, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lending_items_owner
    ON lending_items(owner_id);

CREATE TABLE IF NOT EXISTS lending_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    item_id UUID NOT NULL REFERENCES lending_items(id) ON DELETE CASCADE,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    borrower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    borrower_name VARCHAR(255) NOT NULL,
    borrower_flat_number VARCHAR(50),
    start_date DATE NOT NULL,
    expected_return_date DATE NOT NULL,
    purpose TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'RETURNED', 'CANCELLED')),
    rejection_reason TEXT,
    approved_at TIMESTAMP WITH TIME ZONE,
    rejected_at TIMESTAMP WITH TIME ZONE,
    returned_at TIMESTAMP WITH TIME ZONE,
    return_confirmed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    return_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CHECK (expected_return_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_lending_requests_item_dates
    ON lending_requests(item_id, status, start_date, expected_return_date);

CREATE INDEX IF NOT EXISTS idx_lending_requests_borrower
    ON lending_requests(borrower_id, status);

CREATE INDEX IF NOT EXISTS idx_lending_requests_owner
    ON lending_requests(owner_id, status);

CREATE INDEX IF NOT EXISTS idx_lending_requests_due_date
    ON lending_requests(expected_return_date)
    WHERE status = 'APPROVED';

-- Deduplicated reminder log (prevents duplicate 1-day-before reminders)
CREATE TABLE IF NOT EXISTS lending_reminders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    request_id UUID NOT NULL REFERENCES lending_requests(id) ON DELETE CASCADE,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    reminder_type VARCHAR(40) NOT NULL
        CHECK (reminder_type IN ('ONE_DAY_BEFORE', 'OVERDUE')),
    sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    target_date DATE NOT NULL,
    UNIQUE (request_id, reminder_type)
);

-- ---------------------------------------------------------------------------
-- 9. Enable RLS on all newly exposed tables (Supabase best practice)
--    Server connects with service/postgres role via pg Pool.
--    Enabling RLS ensures direct anon/authenticated PostgREST access is locked
--    down unless explicit policies are granted.
-- ---------------------------------------------------------------------------
ALTER TABLE complaint_provider_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_sla_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_sla_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE lending_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE lending_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE lending_reminders ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 10. Seed default 24-hour SLA configurations for every existing society
-- ---------------------------------------------------------------------------
INSERT INTO complaint_sla_configs (society_id, category, sla_hours, sla_minutes, warning_before_minutes)
SELECT s.id, c.cat, 24, 1440, 120
FROM societies s
CROSS JOIN (
    VALUES ('Plumbing'), ('Electrical'), ('Security'), ('Housekeeping'), ('Other')
) AS c(cat)
ON CONFLICT (society_id, category) DO NOTHING;
