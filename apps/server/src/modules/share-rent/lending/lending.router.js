"use strict";

const { Router } = require('express');
const { authenticate } = require('../../../middleware/auth');
const { requireRole } = require('../../../middleware/requireRole');
const lending = require('./lending.service');

const router = Router();
router.use(authenticate);
router.use(requireRole('resident', 'secondary_member', 'president'));

// List & browse sharing board
router.get('/items', async (req, res) => {
    const items = await lending.listLendingItems(req.user.societyId, {
        category: req.query.category,
        availableOnly: req.query.availableOnly,
        search: req.query.search,
    });
    res.json({ items });
});

// Create shared item listing
router.post('/items', async (req, res) => {
    try {
        const item = await lending.createLendingItem(req.body, req.user.userId, req.user.societyId);
        res.status(201).json({ item });
    } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
});

// Toggle availability
router.patch('/items/:id/availability', async (req, res) => {
    try {
        const item = await lending.toggleItemAvailability(
            req.params.id,
            req.user.userId,
            req.user.societyId,
            req.body?.isAvailable
        );
        res.json({ item });
    } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
});

// Request to borrow an item
router.post('/items/:id/request', async (req, res) => {
    try {
        const request = await lending.createBorrowRequest(
            req.params.id,
            req.body,
            req.user.userId,
            req.user.societyId
        );
        res.status(201).json({ request });
    } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
});

// My Lending & Borrowing Dashboard
router.get('/dashboard', async (req, res) => {
    const dashboard = await lending.getMyLendingDashboard(req.user.userId, req.user.societyId);
    res.json(dashboard);
});

// Owner approves or rejects borrow request
router.post('/requests/:id/respond', async (req, res) => {
    try {
        const request = await lending.respondToBorrowRequest(
            req.params.id,
            req.user.userId,
            req.user.societyId,
            req.body?.decision || req.body?.action,
            req.body?.rejectionReason || req.body?.reason
        );
        res.json({ request });
    } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
});

// Owner confirms item returned
router.post('/requests/:id/confirm-return', async (req, res) => {
    try {
        const request = await lending.confirmItemReturned(
            req.params.id,
            req.user.userId,
            req.user.societyId,
            req.body?.notes
        );
        res.json({ request });
    } catch (err) {
        res.status(err.statusCode || 400).json({ error: err.message });
    }
});

// President trigger for testing due-date reminders on demand
router.post('/reminders/run-now', requireRole('president'), async (req, res) => {
    const summary = await lending.processLendingReturnReminders({
        societyId: req.user.societyId,
        referenceDate: req.body?.referenceDate,
    });
    res.json(summary);
});

module.exports = router;
