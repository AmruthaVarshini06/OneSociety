"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const supabase_1 = require("../../config/supabase");
const router = (0, express_1.Router)();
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
        const fRes = await (0, supabase_1.query)(`SELECT f.*, b.name as block_name, u.full_name as occupant_name, u.phone as occupant_phone
       FROM flats f
       JOIN blocks b ON f.block_id = b.id
       LEFT JOIN users u ON f.current_occupant_id = u.id
       WHERE f.society_id = $1
       ORDER BY b.name ASC, f.flat_number ASC`, [societyId]);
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
        const fRes = await (0, supabase_1.query)(`SELECT f.*, b.name as block_name, u.full_name as occupant_name, u.phone as occupant_phone
       FROM flats f
       JOIN blocks b ON f.block_id = b.id
       LEFT JOIN users u ON f.current_occupant_id = u.id
       WHERE f.id = $1`, [req.params.id]);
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
        const mRes = await (0, supabase_1.query)(`SELECT u.id, u.username, u.full_name, u.role, u.phone, u.email, f.flat_number, b.name as block_name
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
            phone: m.phone,
            email: m.email,
            flat: m.flat_number ? `${m.block_name}-${m.flat_number}` : null,
        })));
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
exports.default = router;
