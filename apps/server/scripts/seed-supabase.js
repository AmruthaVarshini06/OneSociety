"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const argon2_1 = __importDefault(require("argon2"));
const supabase_1 = require("../src/config/supabase");
async function seedSupabase() {
    console.info('[SUPABASE SEED] Starting full society seed into Supabase...');
    console.info('[SUPABASE SEED] Cleaning existing tables...');
    const tblRes = await (0, supabase_1.query)(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`);
    const existingTables = new Set(tblRes.rows.map(r => r.table_name));
    const candidateTables = [
        'service_payments', 'service_reviews', 'service_complaints', 'service_chats', 'service_visits',
        'service_agreements', 'service_requests', 'service_providers', 'rental_ratings', 'rental_disputes',
        'rental_bookings', 'item_offers', 'item_requests', 'rental_items', 'group_buy_ratings',
        'group_buy_issues', 'delivery_manifests', 'delivery_passes', 'commitments', 'demand_items',
        'supplier_offers', 'suppliers', 'group_orders', 'escrow_entries', 'emergency_alerts',
        'community_events', 'expense_queries', 'maintenance_ledgers', 'maintenance_dues',
        'manual_visitor_logs', 'gate_events', 'qr_passes', 'vendors', 'complaints',
        'issue_clusters', 'notifications', 'users', 'flats', 'blocks', 'societies',
    ].filter(t => existingTables.has(t));
    if (candidateTables.length > 0) {
        await (0, supabase_1.query)(`TRUNCATE TABLE ${candidateTables.join(', ')} CASCADE;`);
    }
    console.info('[SUPABASE SEED] Creating society: Green Valley Apartments...');
    const socRes = await (0, supabase_1.query)(`
    INSERT INTO societies (name, address, city, pincode)
    VALUES ('Green Valley Apartments', 'Plot 42, Hitech City Main Road, Madhapur', 'Hyderabad', '500081')
    RETURNING id;
  `);
    const societyId = socRes.rows[0].id;
    console.info('[SUPABASE SEED] Creating blocks A, B, C, D...');
    const blockIds = {};
    for (const b of ['A', 'B', 'C', 'D']) {
        const bRes = await (0, supabase_1.query)(`INSERT INTO blocks (society_id, name) VALUES ($1, $2) RETURNING id;`, [societyId, b]);
        blockIds[b] = bRes.rows[0].id;
    }
    console.info('[SUPABASE SEED] Creating 24 flats across 4 blocks...');
    const flatNumbers = ['101', '102', '201', '202', '301', '302'];
    const nobodyHomeFlats = new Set(['A-102', 'A-302', 'B-201', 'C-101', 'C-302', 'D-202']);
    const flatIds = {};
    for (const b of ['A', 'B', 'C', 'D']) {
        for (const num of flatNumbers) {
            const code = `${b}-${num}`;
            const isHome = !nobodyHomeFlats.has(code);
            const floor = parseInt(num[0], 10);
            const fRes = await (0, supabase_1.query)(`
        INSERT INTO flats (society_id, block_id, number, floor, is_at_home)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id;
      `, [societyId, blockIds[b], num, floor, isHome]);
            flatIds[code] = fRes.rows[0].id;
        }
    }
    console.info('[SUPABASE SEED] Hashing passwords and creating users...');
    const residentHash = await argon2_1.default.hash('Demo@1234');
    const guardHash = await argon2_1.default.hash('Guard@1234');
    const providerHash = await argon2_1.default.hash('Provider#123');
    const deliveryHash = await argon2_1.default.hash('Delivery@1');
    const supplierHash = await argon2_1.default.hash('Supplier@1234');
    const userIds = {};
    const presRes = await (0, supabase_1.query)(`
    INSERT INTO users (username, email, password_hash, role, society_id, flat_id)
    VALUES ('ramesh.naidu', 'ramesh@greenvalley.local', $1, 'president', $2, $3)
    RETURNING id;
  `, [residentHash, societyId, flatIds['A-101']]);
    userIds['ramesh.naidu'] = presRes.rows[0].id;
    const residentsList = [
        { u: 'suresh.kumar', f: 'A-102', e: 'suresh@greenvalley.local' },
        { u: 'vijay.reddy', f: 'A-201', e: 'vijay@greenvalley.local' },
        { u: 'ananya.rao', f: 'A-202', e: 'ananya@greenvalley.local' },
        { u: 'srinivas.rao', f: 'A-301', e: 'srinivas@greenvalley.local' },
        { u: 'lakshmi.devi', f: 'A-302', e: 'lakshmi@greenvalley.local' },
        { u: 'rajan.pillai', f: 'B-101', e: 'rajan@greenvalley.local' },
        { u: 'nandini.shah', f: 'B-102', e: 'nandini@greenvalley.local' },
        { u: 'meena.iyer', f: 'B-201', e: 'meena@greenvalley.local' },
        { u: 'priya.sharma', f: 'B-202', e: 'priya@greenvalley.local' },
        { u: 'arun.nair', f: 'B-301', e: 'arun@greenvalley.local' },
        { u: 'deepa.menon', f: 'B-302', e: 'deepa@greenvalley.local' },
        { u: 'gopal.krishna', f: 'C-101', e: 'gopal@greenvalley.local' },
        { u: 'divya.menon', f: 'C-102', e: 'divya@greenvalley.local' },
        { u: 'rohit.verma', f: 'C-201', e: 'rohit@greenvalley.local' },
        { u: 'sunita.bai', f: 'C-202', e: 'sunita@greenvalley.local' },
        { u: 'harish.goud', f: 'C-301', e: 'harish@greenvalley.local' },
        { u: 'kavitha.rao', f: 'C-302', e: 'kavitha@greenvalley.local' },
        { u: 'prasad.babu', f: 'D-101', e: 'prasad@greenvalley.local' },
        { u: 'fatima.begum', f: 'D-102', e: 'fatima@greenvalley.local' },
        { u: 'karthik.reddy', f: 'D-201', e: 'karthik@greenvalley.local' },
        { u: 'pooja.nair', f: 'D-202', e: 'pooja@greenvalley.local' },
        { u: 'sunil.khanna', f: 'D-301', e: 'sunil@greenvalley.local' },
        { u: 'rekha.joshi', f: 'D-302', e: 'rekha@greenvalley.local' },
    ];
    for (const r of residentsList) {
        const res = await (0, supabase_1.query)(`
      INSERT INTO users (username, email, password_hash, role, society_id, flat_id)
      VALUES ($1, $2, $3, 'resident', $4, $5)
      RETURNING id;
    `, [r.u, r.e, residentHash, societyId, flatIds[r.f]]);
        userIds[r.u] = res.rows[0].id;
    }
    for (const g of ['guard.gate1', 'guard.gate2']) {
        const res = await (0, supabase_1.query)(`
      INSERT INTO users (username, password_hash, role, society_id)
      VALUES ($1, $2, 'guard', $3)
      RETURNING id;
    `, [g, guardHash, societyId]);
        userIds[g] = res.rows[0].id;
    }
    for (const d of ['delivery.1', 'delivery.2']) {
        const res = await (0, supabase_1.query)(`
      INSERT INTO users (username, password_hash, role, society_id)
      VALUES ($1, $2, 'delivery_partner', $3)
      RETURNING id;
    `, [d, deliveryHash, societyId]);
        userIds[d] = res.rows[0].id;
    }
    const providers = [
        { u: 'sunita_maid', role: 'provider_external', cat: 'Domestic Help (Permanent)', exp: 6 },
        { u: 'lakshmi_maid', role: 'provider_external', cat: 'Domestic Help (Temporary)', exp: 2 },
        { u: 'kavita_cook', role: 'provider_external', cat: 'Domestic Help & Cooking (Permanent)', exp: 5 },
        { u: 'suresh_repair', role: 'provider_external', cat: 'Home Repair & Electrician', exp: 8 },
        { u: 'karthik_c201', role: 'provider_internal', cat: 'Electrician & Appliance Repair', exp: 5, flat: 'C-201' },
        { u: 'ravi_electric', role: 'provider_external', cat: 'Electrician & Wiring Repair (Temporary)', exp: 4 },
        { u: 'ramesh_plumber', role: 'provider_external', cat: 'Plumbing & Pipe Repair (Temporary)', exp: 7 },
        { u: 'vikram_b102', role: 'provider_internal', cat: 'Plumbing & Tap Fixing', exp: 3, flat: 'B-102' },
        { u: 'manoj_plumbing', role: 'provider_external', cat: 'Plumber & Drain Cleaning (Permanent)', exp: 6 },
        { u: 'priya_a202', role: 'provider_internal', cat: 'School Tuition (Classes 1-10)', exp: 4, flat: 'A-202' },
        { u: 'arjun_b301', role: 'provider_internal', cat: 'Education & Coding Tuition (Classes 6-12)', exp: 5, flat: 'B-301' },
        { u: 'meera_tutor', role: 'provider_external', cat: 'External Home Tutor (Math & Science)', exp: 6 },
    ];
    const providerProfileIds = {};
    for (const p of providers) {
        const res = await (0, supabase_1.query)(`
      INSERT INTO users (username, password_hash, role, society_id, flat_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id;
    `, [p.u, providerHash, p.role, societyId, p.flat ? (flatIds[p.flat] || null) : null]);
        userIds[p.u] = res.rows[0].id;
        const profRes = await (0, supabase_1.query)(`
      INSERT INTO service_providers (society_id, user_id, account_type, name, phone, category, status, hourly_rate_paise, daily_rate_paise, monthly_rate_paise)
      VALUES ($1, $2, $3, $4, '9849012345', $5, 'VERIFIED', 25000, 150000, 350000)
      RETURNING id;
    `, [societyId, userIds[p.u], p.role === 'provider_internal' ? 'INTERNAL' : 'EXTERNAL', p.u.replace('_', ' ').toUpperCase(), p.cat]);
        providerProfileIds[p.u] = profRes.rows[0].id;
    }
    const extraSuppliers = [
        { u: 'supplier.fresh', biz: 'Krishna Fresh Agro & Groceries', contact: 'Krishna Murthy', phone: '9876543210', gst: '36AAAAA0000A1Z5', gstV: true, status: 'APPROVED' },
        { u: 'supplier.dairy', biz: 'Deccan Dairy & Organics', contact: 'Padma Reddy', phone: '9876543211', gst: '36BBBBB1111B2Z6', gstV: true, status: 'APPROVED' },
        { u: 'supplier.essentials', biz: 'Metro Home Essentials', contact: 'Arvind Gupta', phone: '9876543212', gst: '36CCCCC2222C3Z7', gstV: false, status: 'PENDING' },
    ];
    const supplierIds = {};
    for (const s of extraSuppliers) {
        const suppRes = await (0, supabase_1.query)(`
      INSERT INTO users (username, password_hash, role, society_id, must_change_password)
      VALUES ($1, $2, 'supplier', $3, FALSE)
      ON CONFLICT (username) DO NOTHING
      RETURNING id;
    `, [s.u, supplierHash, societyId]);
        if (suppRes.rows[0]) {
            userIds[s.u] = suppRes.rows[0].id;
            const sRow = await (0, supabase_1.query)(`
        INSERT INTO suppliers (business_name, contact_name, phone, gstin, status)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id;
      `, [s.biz, s.contact, s.phone, s.gst, s.status]);
            supplierIds[s.u] = sRow.rows[0].id;
        }
    }
    console.info('[SUPABASE SEED] Seeding QR Passes and Gate Logs...');
    const passA102 = await (0, supabase_1.query)(`
    INSERT INTO qr_passes (society_id, pass_type, pass_code, owner_name, flat_code, expected_people, people_currently_inside, people_entered_total)
    VALUES ($1, 'FAMILY', 'PASS-FAM-A102', 'Suresh Kumar Family', 'A-102', 4, 2, 4)
    RETURNING id;
  `, [societyId]);
    await (0, supabase_1.query)(`
    INSERT INTO qr_passes (society_id, pass_type, pass_code, owner_name, service_category, expected_people, people_currently_inside)
    VALUES ($1, 'SERVICE_PROVIDER', 'PASS-PRV-SUNITA', 'Sunita Bai', 'Domestic Help', 1, 1);
  `, [societyId]);
    await (0, supabase_1.query)(`
    INSERT INTO qr_passes (society_id, pass_type, pass_code, owner_name, flat_code, visitor_name, visitor_phone, purpose, expected_people, people_currently_inside, valid_from, valid_until, status)
    VALUES
    ($1, 'VISITOR', 'PASS-VIS-RAHUL', 'Suresh Kumar', 'A-102', 'Rahul Verma', '9848011223', 'Family Dinner', 2, 0, NOW(), NOW() + INTERVAL '1 day', 'ACTIVE'),
    ($1, 'VISITOR', 'PASS-VIS-SNEHA', 'Suresh Kumar', 'A-102', 'Sneha Reddy', '9848044556', 'Weekend Visit', 1, 0, NOW(), NOW() + INTERVAL '2 days', 'ACTIVE'),
    ($1, 'VISITOR', 'PASS-VIS-ANJALI', 'Priya Sharma', 'B-202', 'Anjali Rao', '9848099887', 'Weekend Visit', 1, 1, NOW(), NOW() + INTERVAL '3 days', 'ACTIVE');
  `, [societyId]);
    await (0, supabase_1.query)(`
    INSERT INTO gate_events (society_id, pass_id, pass_code, pass_type, direction, count, guard_name, flat_code, owner_name)
    VALUES
    ($1, $2, 'PASS-FAM-A102', 'FAMILY', 'ENTRY', 2, 'Ramu Guard', 'A-102', 'Suresh Kumar Family'),
    ($1, $2, 'PASS-PRV-SUNITA', 'SERVICE_PROVIDER', 'ENTRY', 1, 'Ramu Guard', 'B-101', 'Sunita Bai'),
    ($1, $2, 'PASS-VIS-ANJALI', 'VISITOR', 'ENTRY', 1, 'Shyam Guard', 'B-202', 'Anjali Rao');
  `, [societyId, passA102.rows[0].id]);
    await (0, supabase_1.query)(`
    INSERT INTO manual_visitor_logs (society_id, visitor_type, visitor_name, flat_code, purpose, guard_name, status, accepted_parcel_at_gate)
    VALUES 
    ($1, 'DELIVERY', 'Amazon Logistics', 'A-102', 'Parcel Delivery', 'Ramu Guard', 'DENIED', TRUE),
    ($1, 'VISITOR', 'Vikram Malhotra', 'B-101', 'Friend Visit', 'Ramu Guard', 'ALLOWED', FALSE),
    ($1, 'DELIVERY', 'Swiggy Instamart', 'B-202', 'Grocery Delivery', 'Shyam Guard', 'ALLOWED', FALSE);
  `, [societyId]);
    console.info('[SUPABASE SEED] Seeding 6 Months of Maintenance Dues & Ledger...');
    const flatToUserId = { 'A-101': userIds['ramesh.naidu'] };
    for (const r of residentsList) {
        flatToUserId[r.f] = userIds[r.u];
    }
    const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
    for (const m of months) {
        for (const [code, fId] of Object.entries(flatIds)) {
            const isNovA102 = m === '2026-11' && code === 'A-102';
            const status = isNovA102 ? 'PENDING' : 'PAID';
            const paidAmount = isNovA102 ? null : 250000;
            const receiptNo = isNovA102 ? null : `REC-${m.replace('-', '')}-${code.replace('-', '')}`;
            const resUser = flatToUserId[code] || userIds['suresh.kumar'];
            await (0, supabase_1.query)(`
        INSERT INTO maintenance_dues (society_id, resident_user_id, flat_code, billing_month, amount_paise, status, paid_amount_paise, receipt_number)
        VALUES ($1, $2, $3, $4, 250000, $5, $6, $7)
        ON CONFLICT (flat_code, billing_month) DO NOTHING;
      `, [societyId, resUser, code, m, status, paidAmount, receiptNo]);
        }
    }
    const ledgerRes = await (0, supabase_1.query)(`
    INSERT INTO maintenance_ledgers (society_id, entry_number, entry_type, transaction_date, category, amount_paise, payee_or_payer, description, proof_photos, balance_after_paise)
    VALUES
    ($1, 'TXN-202611-001', 'INCOME', '2026-11-01', 'MAINTENANCE_DUES', 6000000, 'Society Residents', 'Monthly Maintenance Collection for 24 flats', '["/proofs/maintenance-collection.png"]'::jsonb, 16000000),
    ($1, 'TXN-202611-002', 'EXPENSE', '2026-11-03', 'SECURITY', 3200000, 'Security Agency (Ramu & Shyam)', 'Watchman Monthly Payroll with Slips', '["/proofs/security-payroll.png"]'::jsonb, 12800000),
    ($1, 'TXN-202611-003', 'EXPENSE', '2026-11-05', 'ELECTRICITY', 1850000, 'TSSPDCL Common Area Power', 'Common Corridor, Gate & Lift Power Bill', '["/proofs/electricity-bill.png"]'::jsonb, 10950000),
    ($1, 'TXN-202611-004', 'EXPENSE', '2026-11-10', 'LIFT_AMC', 1200000, 'Schindler Elevators AMC', 'Quarterly Preventive Lift Inspection & Lubrication', '["/proofs/lift-amc-invoice.png"]'::jsonb, 9750000)
    RETURNING id;
  `, [societyId]);
    await (0, supabase_1.query)(`
    INSERT INTO expense_queries (society_id, ledger_entry_id, resident_user_id, resident_flat_code, question, president_reply, replied_at)
    VALUES
    ($1, $2, $3, 'A-102', 'Does the lift AMC include emergency battery backup replacement?', 'Yes, battery and sensor checks are covered under the quarterly AMC.', NOW()),
    ($1, $4, $5, 'B-202', 'Why was the common power bill higher this month?', NULL, NULL),
    ($1, $6, $3, 'A-102', 'Are night-shift gate guards included in this monthly payroll?', NULL, NULL),
    ($1, $4, $7, 'A-201', 'Can we switch corridor lights to motion-sensor LEDs to reduce this bill?', 'Good suggestion — we are getting a quote from PowerGrid Electricals this week.', NOW());
  `, [societyId, ledgerRes.rows[3].id, userIds['suresh.kumar'], ledgerRes.rows[2].id, userIds['priya.sharma'], ledgerRes.rows[1].id, userIds['vijay.reddy']]);
    console.info('[SUPABASE SEED] Seeding Vendors, Complaints & Issue Clusters...');
    const vendorRows = await (0, supabase_1.query)(`
    INSERT INTO vendors (society_id, name, service_type, phone, rating, visit_rate_paise, notes, is_active)
    VALUES
    ($1, 'Schindler Lift Services', 'LIFT', '9849055511', 4.6, 50000, 'AMC & emergency lift rescue technician', TRUE),
    ($1, 'Kone Elevator Care', 'LIFT', '9849055555', 4.7, 45000, 'Multi-brand lift preventive maintenance & door sensor calibration', TRUE),
    ($1, 'Sri Sai Plumbing Works', 'WATER', '9849055522', 4.4, 25000, 'Overhead tank, motor, and common pipeline repairs', TRUE),
    ($1, 'AquaFlow Plumbing & Pumps', 'WATER', '9849055566', 4.7, 35000, 'Sump pump servicing, valve replacement & terrace leak sealing', TRUE),
    ($1, 'PowerGrid Electricals', 'ELECTRICAL', '9849055533', 4.8, 30000, '24x7 emergency electrical fault & panel support', TRUE),
    ($1, 'VoltCare Common Electricals', 'ELECTRICAL', '9849055544', 4.4, 20000, 'Budget panel inspection, corridor LEDs & MCB replacement', TRUE)
    RETURNING id;
  `, [societyId]);
    const liftCluster = await (0, supabase_1.query)(`
    INSERT INTO issue_clusters (society_id, title, category, location, priority, status, assigned_vendor_id)
    VALUES ($1, 'Lift 2 Jerking and Stopping between 2nd & 3rd Floor', 'LIFT', 'Block B, Lift 2', 'HIGH', 'IN_PROGRESS', $2)
    RETURNING id;
  `, [societyId, vendorRows.rows[0].id]);
    const waterCluster = await (0, supabase_1.query)(`
    INSERT INTO issue_clusters (society_id, title, category, location, priority, status)
    VALUES ($1, 'Overhead Tank Pipe Leakage near Block A Terrace', 'WATER', 'Block A Terrace', 'MEDIUM', 'NEW')
    RETURNING id;
  `, [societyId]);
    const elecCluster = await (0, supabase_1.query)(`
    INSERT INTO issue_clusters (society_id, title, category, location, priority, status, assigned_vendor_id)
    VALUES ($1, 'Basement Parking LED Floodlight Flickering', 'ELECTRICAL', 'Basement Bay 3', 'LOW', 'SOLVED', $2)
    RETURNING id;
  `, [societyId, vendorRows.rows[2].id]);
    const extraClusters = await (0, supabase_1.query)(`
    INSERT INTO issue_clusters (society_id, title, category, location, priority, status)
    VALUES
    ($1, 'Block A Service Lift Door Sensor Delay', 'LIFT', 'Block A, Service Lift', 'MEDIUM', 'NEW'),
    ($1, 'Block C Sump Pump Pressure Drop', 'WATER', 'Block C Pump Room', 'HIGH', 'IN_PROGRESS'),
    ($1, 'Main Gate Streetlight Pole 2 Outage', 'ELECTRICAL', 'Main Gate Driveway', 'MEDIUM', 'CONTACTED'),
    ($1, 'Rear Gate Boom Barrier Not Closing', 'SECURITY', 'Rear Gate', 'HIGH', 'NEW'),
    ($1, 'Basement CCTV Camera 4 Offline', 'SECURITY', 'Basement Entry Ramp', 'MEDIUM', 'IN_PROGRESS'),
    ($1, 'Block C Garbage Chute Overflowing', 'CLEANLINESS', 'Block C Ground Floor', 'HIGH', 'NEW'),
    ($1, 'Clubhouse Courtyard Sweeping Needed', 'CLEANLINESS', 'Clubhouse Lawn', 'LOW', 'SOLVED'),
    ($1, 'Visitor Parking Slot 3 Blocked by Debris', 'PARKING', 'Visitor Parking Bay', 'LOW', 'NEW'),
    ($1, 'Block D Basement Drain Clogged', 'DRAINAGE', 'Block D Basement', 'HIGH', 'IN_PROGRESS')
    RETURNING id;
  `, [societyId]);
    await (0, supabase_1.query)(`
    INSERT INTO complaints (society_id, cluster_id, resident_id, flat_code, category, location, description, photos)
    VALUES
    ($1, $2, $3, 'B-202', 'LIFT', 'Block B, Lift 2', 'Lift 2 made grinding noise and stopped with lights flickering.', '["/proofs/complaint-lift.png"]'::jsonb),
    ($1, $4, $5, 'A-102', 'WATER', 'Block A Terrace', 'Continuous water dripping near Block A stairwell wall from terrace pipe.', '["/proofs/complaint-water.png"]'::jsonb),
    ($1, $6, $7, 'C-102', 'ELECTRICAL', 'Basement Bay 3', 'Two LED lights near Pillar 4 are flickering at night.', '["/proofs/complaint-electrical.png"]'::jsonb),
    ($1, $8, $5, 'A-102', 'LIFT', 'Block A, Service Lift', 'Door takes 15 seconds to close on 3rd floor.', '[]'::jsonb),
    ($1, $9, $3, 'B-202', 'WATER', 'Block C Pump Room', 'Low water pressure on upper floors since morning.', '[]'::jsonb),
    ($1, $10, $7, 'C-102', 'ELECTRICAL', 'Main Gate Driveway', 'Streetlight pole near exit is completely dark.', '[]'::jsonb),
    ($1, $11, $5, 'A-102', 'SECURITY', 'Rear Gate', 'Boom barrier arm stays raised after vehicle exit.', '[]'::jsonb),
    ($1, $12, $3, 'B-202', 'CLEANLINESS', 'Block C Ground Floor', 'Bins near chute are full and need clearance.', '[]'::jsonb),
    ($1, $13, $7, 'C-102', 'PARKING', 'Visitor Parking Bay', 'Old construction bags left in visitor slot 3.', '[]'::jsonb),
    ($1, $14, $5, 'A-102', 'DRAINAGE', 'Block D Basement', 'Standing water near pillar D2 after rain.', '[]'::jsonb);
  `, [societyId, liftCluster.rows[0].id, userIds['priya.sharma'], waterCluster.rows[0].id, userIds['suresh.kumar'], elecCluster.rows[0].id, userIds['divya.menon'], extraClusters.rows[0].id, extraClusters.rows[1].id, extraClusters.rows[2].id, extraClusters.rows[3].id, extraClusters.rows[5].id, extraClusters.rows[7].id, extraClusters.rows[8].id]);
    console.info('[SUPABASE SEED] Seeding Community Events...');
    await (0, supabase_1.query)(`
    INSERT INTO community_events (society_id, title, event_type, start_date, end_date, daily_time_from, daily_time_to, host_flat_code, estimated_visitors, has_loud_sound, is_quiet_hours_flagged, guest_pass_code)
    VALUES
    ($1, 'Aarav 5th Birthday Celebration', 'BIRTHDAY', CURRENT_DATE, CURRENT_DATE, '17:00', '22:30', 'D-101', 35, TRUE, TRUE, 'EVT-D101-BDAY'),
    ($1, 'Satyanarayana Swamy Puja', 'PUJA', CURRENT_DATE + 2, CURRENT_DATE + 2, '09:00', '13:00', 'A-101', 25, FALSE, FALSE, 'EVT-A101-PUJA'),
    ($1, 'Sunday Terrace Yoga & Breakfast', 'GATHERING', CURRENT_DATE + 5, CURRENT_DATE + 5, '07:00', '09:30', 'B-202', 18, FALSE, FALSE, 'EVT-B202-YOGA'),
    ($1, 'Visitor Management Briefing', 'VISITOR MANAGEMENT BRIEFING', CURRENT_DATE + 1, CURRENT_DATE + 1, '08:00', '09:00', 'Common', 0, FALSE, FALSE, 'EVT-GATE-BRIEFING'),
    ($1, 'Fire & Safety Inspection', 'FIRE & SAFETY INSPECTION', CURRENT_DATE + 3, CURRENT_DATE + 3, '10:00', '11:30', 'Common', 0, FALSE, FALSE, 'EVT-FIRE-INSPECTION');
  `, [societyId]);
    console.info('[SUPABASE SEED] Seeding Emergency Alerts...');
    await (0, supabase_1.query)(`
    INSERT INTO emergency_alerts (society_id, flat_code, resident_user_id, status, notes, acknowledged_by_guard_id, acknowledged_at)
    VALUES
    ($1, 'A-102', $2, 'ACKNOWLEDGED', 'Immediate security response required at Flat A-102', $3, NOW()),
    ($1, 'B-202', $4, 'OPEN', 'Medical emergency assistance requested in Block B', NULL, NULL),
    ($1, 'C-102', $5, 'RESOLVED', 'Gas smell checked in corridor - false alarm cleared', $3, NOW() - INTERVAL '1 day');
  `, [societyId, userIds['suresh.kumar'], userIds['guard.gate1'], userIds['priya.sharma'], userIds['divya.menon']]);
    console.info('[SUPABASE SEED] Seeding ServiceHub Requests, Agreements & Visits...');
    let sr1 = { rows: [{ id: null }, { id: null }] };
    if (existingTables.has('service_requests')) {
        sr1 = await (0, supabase_1.query)(`
    INSERT INTO service_requests (society_id, seeker_id, provider_user_id, provider_profile_id, flat_code, category, work_type, status, details, scheduled_date, expires_at)
    VALUES
    ($1, $2, $3, $4, 'A-102', 'Domestic Help (Permanent)', 'PERMANENT', 'ACTIVE', 'Morning cleaning and utensil washing at 8 AM daily.', CURRENT_DATE, NOW() + INTERVAL '1 day'),
    ($1, $5, $6, $7, 'B-202', 'Home Repair & Electrician', 'TEMPORARY', 'UNDER_DISCUSSION', 'Ceiling fan regulator replacement and kitchen socket check.', CURRENT_DATE + 1, NOW() + INTERVAL '1 day'),
    ($1, $2, $8, $9, 'A-102', 'School Tuition (Classes 1-10)', 'PERMANENT', 'PENDING', 'Class 7 Mathematics & Science evening tuition.', CURRENT_DATE + 2, NOW() + INTERVAL '1 day')
    RETURNING id;
  `, [societyId, userIds['suresh.kumar'], userIds['sunita_maid'], providerProfileIds['sunita_maid'], userIds['priya.sharma'], userIds['suresh_repair'], providerProfileIds['suresh_repair'], userIds['priya_a202'], providerProfileIds['priya_a202']]);
    }
    const ag1 = await (0, supabase_1.query)(`
    INSERT INTO service_agreements (society_id, seeker_id, provider_user_id, flat_code, category, rate_paise, frequency, status, schedule)
    VALUES
    ($1, $2, $3, 'A-102', 'Domestic Help (Permanent)', 350000, 'MONTHLY', 'ACTIVE', '{"days":["Mon","Tue","Wed","Thu","Fri","Sat"],"time":"08:00-09:30"}'::jsonb),
    ($1, $4, $5, 'B-202', 'Home Repair & Electrician', 45000, 'ONE_TIME', 'ACTIVE', '{"days":["Sat"],"time":"11:00-12:00"}'::jsonb)
    RETURNING id;
  `, [societyId, userIds['suresh.kumar'], userIds['sunita_maid'], userIds['priya.sharma'], userIds['suresh_repair']]);
    await (0, supabase_1.query)(`
    INSERT INTO service_visits (agreement_id, seeker_id, provider_user_id, flat_code, scheduled_date, time_slot, status)
    VALUES
    ($1, $2, $3, 'A-102', CURRENT_DATE, '{"from":"08:00","to":"09:30"}'::jsonb, 'SCHEDULED'),
    ($1, $2, $3, 'A-102', CURRENT_DATE - 1, '{"from":"08:00","to":"09:30"}'::jsonb, 'COMPLETED'),
    ($4, $5, $6, 'B-202', CURRENT_DATE + 1, '{"from":"11:00","to":"12:00"}'::jsonb, 'SCHEDULED');
  `, [ag1.rows[0].id, userIds['suresh.kumar'], userIds['sunita_maid'], ag1.rows[1].id, userIds['priya.sharma'], userIds['suresh_repair']]);
    if (existingTables.has('service_reviews') && sr1.rows[0]?.id) {
        await (0, supabase_1.query)(`
    INSERT INTO service_reviews (society_id, agreement_id, request_id, seeker_id, provider_profile_id, provider_user_id, review_type, overall_rating, punctuality_rating, quality_rating, behaviour_rating, comment, would_hire_again)
    VALUES
    ($1, $2, $3, $4, $5, $6, 'MID_SERVICE', 4.8, 5, 4.7, 5, 'Very punctual and thorough with daily kitchen cleaning.', TRUE),
    ($1, $2, $3, $12, $5, $6, 'FINAL', 4.6, 4.5, 4.7, 4.8, 'Reliable and polite, keeps utensils spotless.', TRUE),
    ($1, $7, $8, $9, $10, $11, 'FINAL', 4.9, 5, 5, 4.8, 'Fixed the fan regulator neatly in 20 minutes.', TRUE),
    ($1, $7, $8, $4, $10, $11, 'FINAL', 4.5, 4.4, 4.6, 4.6, 'Quick electrician response for inverter wiring check.', TRUE),
    ($1, $2, $3, $9, $13, $14, 'FINAL', 4.2, 4.0, 4.3, 4.4, 'Helped out for 3 days while our regular maid was on leave.', TRUE),
    ($1, $7, $8, $4, $15, $16, 'MID_SERVICE', 4.7, 4.8, 4.7, 5.0, 'Patient and clear Maths explanations for Class 7.', TRUE),
    ($1, $7, $8, $9, $17, $18, 'FINAL', 4.6, 4.5, 4.7, 4.6, 'Helped fix our kitchen MCB trip within 15 minutes.', TRUE),
    ($1, $7, $8, $4, $19, $20, 'FINAL', 4.4, 4.3, 4.5, 4.5, 'Replaced bathroom tap washer and cleared sink drain neatly.', TRUE),
    ($1, $7, $8, $12, $21, $22, 'FINAL', 4.5, 4.5, 4.6, 4.5, 'Quick evening help for leaking balcony tap.', TRUE),
    ($1, $7, $8, $9, $23, $24, 'FINAL', 4.8, 4.9, 4.8, 4.8, 'Structured Class 9 Physics & Maths coaching with weekly tests.', TRUE);
  `, [societyId, ag1.rows[0].id, sr1.rows[0].id, userIds['suresh.kumar'], providerProfileIds['sunita_maid'], userIds['sunita_maid'], ag1.rows[1].id, sr1.rows[1].id, userIds['priya.sharma'], providerProfileIds['suresh_repair'], userIds['suresh_repair'], userIds['divya.menon'], providerProfileIds['lakshmi_maid'], userIds['lakshmi_maid'], providerProfileIds['priya_a202'], userIds['priya_a202'], providerProfileIds['karthik_c201'], userIds['karthik_c201'], providerProfileIds['ramesh_plumber'], userIds['ramesh_plumber'], providerProfileIds['vikram_b102'], userIds['vikram_b102'], providerProfileIds['meera_tutor'], userIds['meera_tutor']]);
    }
    console.info('[SUPABASE SEED] Seeding Share & Rent Items, Bookings & Requests...');
    const rentalRows = await (0, supabase_1.query)(`
    INSERT INTO rental_items (society_id, owner_id, flat_id, name, category, description, photos, age_years, condition, hourly_rate_paise, daily_rate_paise, safe_deposit_paise, ai_verified, is_available, status)
    VALUES
    ($1, $2, $3, 'Bosch GSB 500W Impact Drill Kit', 'TOOLS', 'Includes masonry & wood drill bits, wall plugs, and carry case.', '["/proofs/rentals/drill.jpg"]'::jsonb, 1.5, 'GOOD', 5000, 20000, 100000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $4, $5, 'Bosch Cordless Screwdriver Set', 'TOOLS', 'Rechargeable 12V screwdriver with 24-piece bit kit.', '["/proofs/rentals/screwdriver.jpg"]'::jsonb, 1.0, 'LIKE_NEW', 3000, 12000, 60000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $6, $7, 'Digital Multimeter & Voltage Tester', 'TOOLS', 'Useful for checking home sockets, batteries, and appliances.', '["/proofs/rentals/multimeter.jpg"]'::jsonb, 2.0, 'GOOD', 2000, 8000, 40000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $4, $5, 'Epson Full HD Home Projector', 'ELECTRONICS', '3200 lumens HDMI projector great for cricket matches & movie nights.', '["/proofs/rentals/projector.jpg"]'::jsonb, 1.0, 'LIKE_NEW', 15000, 60000, 300000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $2, $3, 'JBL PartyBox Portable Speaker', 'ELECTRONICS', 'Bluetooth speaker with mic input for birthday & terrace events.', '["/proofs/rentals/speaker.jpg"]'::jsonb, 1.0, 'LIKE_NEW', 10000, 40000, 200000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $6, $7, 'Sony Mirrorless Camera Tripod & Ring Light', 'ELECTRONICS', '6ft sturdy tripod with 12-inch LED ring light for shoots.', '["/proofs/rentals/tripod.jpg"]'::jsonb, 1.5, 'GOOD', 6000, 22000, 100000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $6, $7, '10ft Folding Aluminium Ladder', 'HOME', 'Heavy duty non-slip steps for ceiling lights and curtain rods.', '["/proofs/rentals/ladder.jpg"]'::jsonb, 2.0, 'GOOD', 3000, 12000, 50000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $2, $3, 'Karcher High-Pressure Washer', 'HOME', 'Great for balcony, car, and bike pressure washing.', '["/proofs/rentals/washer.jpg"]'::jsonb, 1.5, 'GOOD', 8000, 30000, 150000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $4, $5, 'Large Hardshell Travel Suitcase (75cm)', 'HOME', 'TSA-lock 4-wheel spinner suitcase for family trips.', '["/proofs/rentals/suitcase.jpg"]'::jsonb, 1.0, 'LIKE_NEW', 4000, 15000, 100000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $2, $3, 'Yonex Badminton Racket Set (4 pcs)', 'SPORTS', '4 carbon-graphite rackets with shuttlecocks and carry bag.', '["/proofs/rentals/badminton.jpg"]'::jsonb, 0.5, 'LIKE_NEW', 4000, 15000, 50000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $4, $5, 'Decathlon 4-Person Camping Tent', 'SPORTS', 'Waterproof pop-up tent for weekend treks and kids lawn camp.', '["/proofs/rentals/tent.jpg"]'::jsonb, 1.0, 'GOOD', 8000, 35000, 150000, TRUE, TRUE, 'PUBLISHED'),
    ($1, $6, $7, 'Cosco Cricket Kit & Tennis Ball Pack', 'SPORTS', 'Full-size Kashmir willow bat, stumps, and 6 tennis balls.', '["/proofs/rentals/cricket.jpg"]'::jsonb, 1.0, 'GOOD', 3000, 12000, 50000, TRUE, TRUE, 'PUBLISHED')
    RETURNING id;
  `, [societyId, userIds['vijay.reddy'], flatIds['A-201'], userIds['priya.sharma'], flatIds['B-202'], userIds['rajan.pillai'], flatIds['B-101']]);
    await (0, supabase_1.query)(`
    INSERT INTO rental_bookings (society_id, item_id, renter_id, owner_id, renter_flat_id, owner_flat_id, status, billing_unit, booked_units, rate_per_unit_paise, charge_paise, safe_deposit_paise, total_escrow_paise, start_at, expected_end_at)
    VALUES
    ($1, $2, $3, $4, $5, $6, 'ACTIVE', 'DAILY', 2, 20000, 40000, 100000, 140000, NOW() - INTERVAL '4 hours', NOW() + INTERVAL '44 hours'),
    ($1, $7, $3, $8, $5, $9, 'PENDING', 'DAILY', 1, 60000, 60000, 300000, 360000, NOW() + INTERVAL '1 day', NOW() + INTERVAL '2 days'),
    ($1, $10, $11, $12, $13, $14, 'COMPLETED', 'HOURLY', 3, 3000, 9000, 50000, 59000, NOW() - INTERVAL '3 days', NOW() - INTERVAL '3 days' + INTERVAL '3 hours');
  `, [societyId, rentalRows.rows[0].id, userIds['suresh.kumar'], userIds['vijay.reddy'], flatIds['A-102'], flatIds['A-201'], rentalRows.rows[1].id, userIds['priya.sharma'], flatIds['B-202'], rentalRows.rows[2].id, userIds['divya.menon'], userIds['rajan.pillai'], flatIds['C-102'], flatIds['B-101']]);
    if (existingTables.has('item_requests')) {
        await (0, supabase_1.query)(`
    INSERT INTO item_requests (society_id, requester_id, flat_id, category, name, description, needed_date, status, budget_paise)
    VALUES
    ($1, $2, $3, 'HOME', 'Garment Steam Iron', 'Need a handheld steamer for 2 days for a family wedding.', CURRENT_DATE + 1, 'OPEN', 15000),
    ($1, $4, $5, 'ELECTRONICS', 'DSLR Camera Tripod', 'Looking for a sturdy 5ft tripod for weekend photoshoot.', CURRENT_DATE + 3, 'OPEN', 25000),
    ($1, $6, $7, 'TOOLS', 'Car Vacuum Cleaner', 'Need 12V car vacuum for 2 hours on Sunday morning.', CURRENT_DATE + 4, 'OPEN', 10000);
  `, [societyId, userIds['suresh.kumar'], flatIds['A-102'], userIds['priya.sharma'], flatIds['B-202'], userIds['divya.menon'], flatIds['C-102']]);
    }
    console.info('[SUPABASE SEED] Seeding Group Orders, Offers & Commitments...');
    await (0, supabase_1.query)(`ALTER TABLE group_orders ADD COLUMN IF NOT EXISTS product_image_url TEXT`);
    const goRows = await (0, supabase_1.query)(`
    INSERT INTO group_orders (society_id, title, category, description, product_image_url, unit_name, status, demand_close_at, offers_close_at, payment_close_at, pricing_tiers, selected_supplier_id, selected_tier_price_paise, total_demanded_quantity)
    VALUES
    ($1, 'Organic Sona Masoori Rice (25kg Bag)', 'GROCERY', 'Direct-from-mill aged Sona Masoori rice from Nalgonda.', '/proofs/group-orders/rice.jpg', '25kg Bag', 'DEMAND_OPEN', NOW() + INTERVAL '2 days', NOW() + INTERVAL '4 days', NOW() + INTERVAL '6 days', '[{"minQty":10,"pricePaise":135000},{"minQty":20,"pricePaise":125000}]'::jsonb, NULL, NULL, 12),
    ($1, 'Cold-Pressed Groundnut Oil (5L Tin)', 'GROCERY', 'Wood-pressed pure groundnut cooking oil without preservatives.', '/proofs/group-orders/oil.jpg', '5L Tin', 'OFFERS_OPEN', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '2 days', NOW() + INTERVAL '4 days', '[{"minQty":15,"pricePaise":95000}]'::jsonb, NULL, NULL, 18),
    ($1, 'Farm Fresh Alphonso Mangoes (5kg Box)', 'FRUITS', 'Naturally ripened Ratnagiri Alphonso mangoes, Grade A.', '/proofs/group-orders/mangoes.jpg', '5kg Box', 'DELIVERY_PENDING', NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 day', '[{"minQty":10,"pricePaise":75000}]'::jsonb, $2, 75000, 22),
    ($1, 'Nagpur Sweet Oranges (10kg Crate)', 'FRUITS', 'Freshly harvested juicy Nagpur oranges direct from orchard.', '/proofs/group-orders/oranges.jpg', '10kg Crate', 'DEMAND_OPEN', NOW() + INTERVAL '3 days', NOW() + INTERVAL '5 days', NOW() + INTERVAL '7 days', '[{"minQty":8,"pricePaise":55000},{"minQty":15,"pricePaise":48000}]'::jsonb, NULL, NULL, 9),
    ($1, 'A2 Desi Cow Ghee (1L Glass Jar)', 'DAIRY', 'Bilona-churned pure A2 Gir cow ghee from local dairy.', '/proofs/group-orders/ghee.jpg', '1L Jar', 'DEMAND_OPEN', NOW() + INTERVAL '2 days', NOW() + INTERVAL '4 days', NOW() + INTERVAL '6 days', '[{"minQty":10,"pricePaise":145000}]'::jsonb, NULL, NULL, 14),
    ($1, 'Farm Fresh Paneer & Curd Combo', 'DAIRY', '500g malai paneer + 1kg farm curd delivered every Saturday.', '/proofs/group-orders/paneer.jpg', 'Combo Pack', 'OFFERS_OPEN', NOW() - INTERVAL '2 hours', NOW() + INTERVAL '2 days', NOW() + INTERVAL '3 days', '[{"minQty":12,"pricePaise":28000}]'::jsonb, NULL, NULL, 16),
    ($1, 'Eco Laundry Liquid Detergent (5L Can)', 'HOUSEHOLD', 'Plant-based low-foam liquid suitable for front & top load.', '/proofs/group-orders/detergent.jpg', '5L Can', 'DEMAND_OPEN', NOW() + INTERVAL '4 days', NOW() + INTERVAL '6 days', NOW() + INTERVAL '8 days', '[{"minQty":10,"pricePaise":62000}]'::jsonb, NULL, NULL, 11)
    RETURNING id;
  `, [societyId, supplierIds['supplier.fresh']]);
    await (0, supabase_1.query)(`
    INSERT INTO demand_items (group_order_id, flat_id, user_id, quantity)
    VALUES
    ($1, $2, $3, 2),
    ($1, $4, $5, 1),
    ($6, $2, $3, 2),
    ($7, $2, $3, 2);
  `, [goRows.rows[0].id, flatIds['A-102'], userIds['suresh.kumar'], flatIds['B-202'], userIds['priya.sharma'], goRows.rows[1].id, goRows.rows[2].id]);
    if (existingTables.has('supplier_offers')) {
        await (0, supabase_1.query)(`
    INSERT INTO supplier_offers (group_order_id, supplier_id, society_id, tiers, delivery_days, note, status)
    VALUES
    ($1, $2, $3, '[{"minQty":10,"pricePaise":94000},{"minQty":20,"pricePaise":89000}]'::jsonb, 2, 'Fresh batch pressed this week, free gate unloading.', 'SUBMITTED'),
    ($1, $4, $3, '[{"minQty":10,"pricePaise":96000},{"minQty":20,"pricePaise":91000}]'::jsonb, 1, 'Same-day delivery available.', 'SUBMITTED'),
    ($5, $2, $3, '[{"minQty":10,"pricePaise":75000}]'::jsonb, 1, 'Delivered in cushioned crates.', 'ACCEPTED');
  `, [goRows.rows[1].id, supplierIds['supplier.fresh'], societyId, supplierIds['supplier.dairy'], goRows.rows[2].id]);
    }
    const commRes = await (0, supabase_1.query)(`
    INSERT INTO commitments (group_order_id, flat_id, user_id, quantity, total_amount_paise, status, payment_method, receipt_number)
    VALUES
    ($1, $2, $3, 2, 150000, 'PAID', 'UPI', 'GO-REC-2026-001'),
    ($1, $4, $5, 1, 75000, 'PAID', 'UPI', 'GO-REC-2026-002'),
    ($1, $6, $7, 3, 225000, 'PENDING', NULL, NULL)
    RETURNING id;
  `, [goRows.rows[2].id, flatIds['A-102'], userIds['suresh.kumar'], flatIds['B-202'], userIds['priya.sharma'], flatIds['C-102'], userIds['divya.menon']]);
    await (0, supabase_1.query)(`
    INSERT INTO delivery_passes (group_order_id, flat_id, qr_token, status)
    VALUES
    ($1, $2, 'GO-PICKUP-A102-001', 'ACTIVE'),
    ($1, $3, 'GO-PICKUP-B202-002', 'ACTIVE'),
    ($1, $4, 'GO-PICKUP-C102-003', 'ACTIVE');
  `, [goRows.rows[2].id, flatIds['A-102'], flatIds['B-202'], flatIds['C-102']]);
    await (0, supabase_1.query)(`
    INSERT INTO escrow_entries (society_id, owner_id, type, amount_paise, purpose, reference_id, idempotency_key, status)
    VALUES
    ($1, $2, 'RENTAL_DEPOSIT', 100000, 'Safe deposit for Bosch Impact Drill', $3, 'esc-demo-1', 'HELD'),
    ($1, $2, 'GROUP_ORDER_HOLD', 150000, 'Group order escrow for Alphonso Mangoes', $4, 'esc-demo-2', 'HELD'),
    ($1, $5, 'RENTAL_DEPOSIT', 300000, 'Safe deposit for Epson Projector', $3, 'esc-demo-3', 'RELEASED');
  `, [societyId, userIds['suresh.kumar'], rentalRows.rows[0].id, goRows.rows[2].id, userIds['priya.sharma']]);
    console.info('[SUPABASE SEED] Seeding Notifications...');
    await (0, supabase_1.query)(`
    INSERT INTO notifications (user_id, society_id, title, body, type, reference_id, is_read, data)
    VALUES
    ($1, $2, 'Maintenance Due for November', 'Monthly maintenance of ₹2,500 is pending for Flat A-102.', 'MAINTENANCE_DUE', $3, FALSE, '{"module":"society-help"}'::jsonb),
    ($1, $2, 'Alphonso Mangoes Ready for Gate Pickup', 'Your group order pickup QR pass (OTP: 4829) is ready at Main Gate.', 'GROUP_ORDER_DELIVERY', $4, FALSE, '{"module":"group-orders"}'::jsonb),
    ($1, $2, 'Overhead Tank Pipe Leakage Logged', 'Your water complaint in Block A Terrace has been assigned to Water cluster.', 'COMPLAINT_UPDATE', $5, TRUE, '{"module":"complaints"}'::jsonb),
    ($6, $2, 'Lift 2 Complaint Escalated', 'High priority issue reported in Block B, Lift 2 by B-202.', 'COMPLAINT_UPDATE', $7, FALSE, '{"module":"complaints"}'::jsonb),
    ($6, $2, 'New Supplier Pending Approval', 'Metro Home Essentials registered and is awaiting GST verification.', 'SUPPLIER_APPROVAL', $8, FALSE, '{"module":"suppliers"}'::jsonb);
  `, [userIds['suresh.kumar'], societyId, flatIds['A-102'], goRows.rows[2].id, waterCluster.rows[0].id, userIds['ramesh.naidu'], liftCluster.rows[0].id, supplierIds['supplier.essentials']]);
    console.info('========================================================');
    console.info('[SUPABASE SEED] Full society successfully seeded in Supabase!');
    console.info('All 24 flats, residents, complaints, dues, and gate passes are live in Supabase PostgreSQL.');
    console.info('========================================================');
    process.exit(0);
}
seedSupabase().catch((err) => {
    console.error('[SUPABASE SEED] Error seeding Supabase:', err);
    process.exit(1);
});
