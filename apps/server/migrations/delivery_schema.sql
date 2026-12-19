CREATE TABLE IF NOT EXISTS delivery_manifests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_order_id UUID NOT NULL REFERENCES group_orders(id) ON DELETE CASCADE,
    society_id UUID NOT NULL REFERENCES societies(id) ON DELETE CASCADE,
    supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
    delivery_type VARCHAR(40) NOT NULL DEFAULT 'GATE_PICKUP',
    storage_location TEXT NOT NULL DEFAULT 'Society Gate',
    promised_delivery_date TIMESTAMP WITH TIME ZONE,
    total_items INTEGER NOT NULL DEFAULT 1,
    total_packages_received INTEGER,
    delivered_items INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(40) NOT NULL DEFAULT 'DISPATCHED',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delivery_manifests_order_society
    ON delivery_manifests(group_order_id, society_id);

ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS society_id UUID REFERENCES societies(id) ON DELETE CASCADE;
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS resident_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS commitment_id UUID REFERENCES commitments(id) ON DELETE SET NULL;
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS delivery_type VARCHAR(40) DEFAULT 'GATE_PICKUP';
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS items JSONB DEFAULT '[]'::jsonb;
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS package_count INTEGER DEFAULT 1;
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS storage_location TEXT DEFAULT 'Society Gate';
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS otp_code VARCHAR(10);
ALTER TABLE delivery_passes ADD COLUMN IF NOT EXISTS otp_expires_at TIMESTAMP WITH TIME ZONE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_delivery_passes_order_flat
    ON delivery_passes(group_order_id, flat_id);
