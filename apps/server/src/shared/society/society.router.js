"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const supabase_1 = require("../../config/supabase");
const router = (0, express_1.Router)();
router.get('/directory/states', async (_req, res) => {
    const result = await (0, supabase_1.query)(
        `SELECT DISTINCT btrim(state) AS state
         FROM societies
         WHERE state IS NOT NULL AND btrim(state) <> ''
         ORDER BY state`,
    );
    res.json(result.rows.map((row) => row.state));
});
router.get('/directory/cities', async (req, res) => {
    const state = String(req.query.state || '').trim();
    if (!state) {
        res.status(400).json({ message: 'State is required' });
        return;
    }
    const result = await (0, supabase_1.query)(
        `SELECT DISTINCT btrim(city) AS city
         FROM societies
         WHERE lower(btrim(state)) = lower($1) AND city IS NOT NULL AND btrim(city) <> ''
         ORDER BY city`,
        [state],
    );
    res.json(result.rows.map((row) => row.city));
});
router.get('/directory/societies', async (req, res) => {
    const state = String(req.query.state || '').trim();
    const city = String(req.query.city || '').trim();
    if (!state || !city) {
        res.status(400).json({ message: 'State and city are required' });
        return;
    }
    const result = await (0, supabase_1.query)(
        `SELECT id, name, address, city, state, pincode
         FROM societies
         WHERE lower(btrim(state)) = lower($1) AND lower(btrim(city)) = lower($2)
         ORDER BY name`,
        [state, city],
    );
    res.json(result.rows);
});
router.use(auth_1.authenticate);
router.get('/me', async (req, res) => {
    try {
        const societyId = req.user?.societyId;
        const sRes = await (0, supabase_1.query)('SELECT * FROM societies WHERE id = $1', [societyId]);
        if (sRes.rows.length === 0) {
            res.status(404).json({ message: 'Society not found' });
            return;
        }
        const s = sRes.rows[0];
        res.json({
            id: s.id,
            name: s.name,
            address: s.address,
            city: s.city,
            state: s.state,
            pincode: s.pincode,
            totalFlats: s.total_flats,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.get('/blocks', async (req, res) => {
    try {
        const societyId = req.user?.societyId;
        const bRes = await (0, supabase_1.query)('SELECT * FROM blocks WHERE society_id = $1 ORDER BY name ASC', [societyId]);
        res.json(bRes.rows.map(b => ({
            id: b.id,
            societyId: b.society_id,
            name: b.name,
            totalFloors: b.total_floors,
            flatsPerFloor: b.flats_per_floor,
        })));
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.get('/flats', async (req, res) => {
    try {
        const societyId = req.user?.societyId;
        const fRes = await (0, supabase_1.query)(`SELECT f.id, f.block_id, f.number AS flat_number, f.floor, f.is_at_home, f.away_until,
              u.id AS current_occupant_id,
              b.name as block_name, u.full_name as occupant_name, u.phone as occupant_phone
       FROM flats f
       JOIN blocks b ON f.block_id = b.id
       LEFT JOIN LATERAL (
         SELECT id, full_name, phone FROM users
         WHERE flat_id = f.id AND society_id = f.society_id AND is_active = TRUE
         ORDER BY CASE WHEN role = 'resident' THEN 0 WHEN role = 'president' THEN 1 ELSE 2 END, created_at ASC LIMIT 1
       ) u ON TRUE
       WHERE f.society_id = $1
       ORDER BY b.name ASC, f.number ASC`, [societyId]);
        res.json(fRes.rows.map(f => ({
            id: f.id,
            blockId: f.block_id,
            blockName: f.block_name,
            flatNumber: f.flat_number,
            floor: f.floor,
            currentOccupantId: f.current_occupant_id,
            occupantName: f.occupant_name,
            occupantPhone: f.occupant_phone,
            isAtHome: f.is_at_home,
            awayUntil: f.away_until,
        })));
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.get('/flats/:id', async (req, res) => {
    try {
        const fRes = await (0, supabase_1.query)(`SELECT f.id, f.block_id, f.number AS flat_number, f.floor, f.is_at_home, f.away_until,
              u.id AS current_occupant_id,
              b.name as block_name, u.full_name as occupant_name, u.phone as occupant_phone
       FROM flats f
       JOIN blocks b ON f.block_id = b.id
       LEFT JOIN LATERAL (
         SELECT id, full_name, phone FROM users
         WHERE flat_id = f.id AND society_id = f.society_id AND is_active = TRUE
         ORDER BY CASE WHEN role = 'resident' THEN 0 WHEN role = 'president' THEN 1 ELSE 2 END, created_at ASC LIMIT 1
       ) u ON TRUE
       WHERE f.id = $1 AND f.society_id = $2`, [req.params.id, req.user?.societyId]);
        if (fRes.rows.length === 0) {
            res.status(404).json({ message: 'Flat not found' });
            return;
        }
        const f = fRes.rows[0];
        res.json({
            id: f.id,
            blockId: f.block_id,
            blockName: f.block_name,
            flatNumber: f.flat_number,
            floor: f.floor,
            currentOccupantId: f.current_occupant_id,
            occupantName: f.occupant_name,
            occupantPhone: f.occupant_phone,
            isAtHome: f.is_at_home,
            awayUntil: f.away_until,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
router.get('/members', async (req, res) => {
    try {
        const societyId = req.user?.societyId;
        const canViewContact = ['president', 'guard', 'resident', 'secondary_member'].includes(req.user?.role);
        const mRes = await (0, supabase_1.query)(`SELECT u.id, u.username, u.full_name, u.role, u.phone, u.email, f.number AS flat_number, b.name as block_name
       FROM users u
       LEFT JOIN flats f ON u.flat_id = f.id
       LEFT JOIN blocks b ON f.block_id = b.id
       WHERE u.society_id = $1 AND u.is_active = true
       ORDER BY u.role, u.full_name`, [societyId]);
        res.json(mRes.rows.map(m => ({
            id: m.id,
            username: m.username,
            fullName: m.full_name,
            role: m.role,
            phone: canViewContact ? m.phone : null,
            email: canViewContact ? m.email : null,
            flat: m.flat_number ? `${m.block_name}-${m.flat_number}` : null,
        })));
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
exports.default = router;
