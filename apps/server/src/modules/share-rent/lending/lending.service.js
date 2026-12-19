"use strict";

const { query, getClient } = require('../../../config/supabase');
const { sendNotification } = require('../../../shared/notifications/notification.service');
const { io } = require('../../../config/socket');

async function resolveOwnerInfo(userId) {
    const res = await query(
        `SELECT u.id, u.username, u.full_name, u.flat_id,
                COALESCE(f.flat_number, f.number) AS flat_number,
                b.name AS block_name
         FROM users u
         LEFT JOIN flats f ON f.id = u.flat_id
         LEFT JOIN blocks b ON b.id = f.block_id
         WHERE u.id = $1`,
        [userId]
    );
    const u = res.rows[0];
    if (!u)
        throw new Error('User not found');
    const ownerName = u.full_name || u.username;
    const flatNumber = u.flat_number
        ? (u.block_name ? `${u.block_name}-${u.flat_number}` : String(u.flat_number))
        : 'Society Member';
    return { ownerName, flatId: u.flat_id || null, flatNumber };
}

function getTodayInAppTimezone() {
    const tz = process.env.APP_TIMEZONE || 'Asia/Kolkata';
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    }
    catch {
        return formatDateOnly(new Date());
    }
}

function formatDateOnly(val) {
    if (!val)
        return null;
    if (typeof val === 'string')
        return val.slice(0, 10);
    // Preserve calendar date in local timezone (avoids IST -> UTC day-shift!)
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function mapItem(row) {
    return {
        id: row.id,
        societyId: row.society_id,
        ownerId: row.owner_id,
        ownerName: row.owner_name,
        flatId: row.flat_id,
        flatNumber: row.flat_number,
        name: row.name,
        category: row.category,
        description: row.description || '',
        photoUrl: row.photo_url || null,
        isAvailable: row.is_available !== false,
        availableFrom: formatDateOnly(row.available_from),
        availableUntil: formatDateOnly(row.available_until),
        activeBorrowCount: Number(row.active_borrow_count || 0),
        pendingRequestCount: Number(row.pending_request_count || 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

function mapRequest(row, todayIso) {
    const todayStr = todayIso || formatDateOnly(new Date());
    const expDateStr = formatDateOnly(row.expected_return_date);
    const startDateStr = formatDateOnly(row.start_date);
    const isOverdue = row.status === 'APPROVED' && expDateStr && expDateStr < todayStr;
    const isDueTomorrow = row.status === 'APPROVED' && expDateStr &&
        Math.round((new Date(`${expDateStr}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime()) / 86400000) === 1;
    const isUpcoming = row.status === 'APPROVED' && expDateStr && expDateStr >= todayStr &&
        Math.round((new Date(`${expDateStr}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime()) / 86400000) <= 2;

    return {
        id: row.id,
        itemId: row.item_id,
        itemName: row.item_name || '',
        itemCategory: row.item_category || '',
        itemPhotoUrl: row.item_photo_url || null,
        ownerId: row.owner_id,
        ownerName: row.owner_name || '',
        ownerFlatNumber: row.owner_flat_number || '',
        borrowerId: row.borrower_id,
        borrowerName: row.borrower_name,
        borrowerFlatNumber: row.borrower_flat_number || '',
        startDate: startDateStr,
        expectedReturnDate: expDateStr,
        purpose: row.purpose || '',
        status: row.status,
        isOverdue: Boolean(isOverdue),
        isDueTomorrow: Boolean(isDueTomorrow),
        isUpcoming: Boolean(isUpcoming),
        rejectionReason: row.rejection_reason || null,
        approvedAt: row.approved_at || null,
        rejectedAt: row.rejected_at || null,
        returnedAt: row.returned_at || null,
        returnNotes: row.return_notes || null,
        createdAt: row.created_at,
    };
}

async function createLendingItem(data, userId, societyId) {
    const name = String(data.name || '').trim();
    const category = String(data.category || '').trim();
    if (!name || !category) {
        const err = new Error('Item name and category are required.');
        err.statusCode = 400;
        throw err;
    }
    const { ownerName, flatId, flatNumber } = await resolveOwnerInfo(userId);
    const res = await query(
        `INSERT INTO lending_items (
            society_id, owner_id, owner_name, flat_id, flat_number,
            name, category, description, photo_url, is_available,
            available_from, available_until
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
            societyId,
            userId,
            data.ownerName?.trim() || ownerName,
            flatId,
            data.flatNumber?.trim() || flatNumber,
            name,
            category,
            data.description?.trim() || '',
            data.photoUrl?.trim() || null,
            data.isAvailable !== undefined ? Boolean(data.isAvailable) : true,
            data.availableFrom || null,
            data.availableUntil || null,
        ]
    );
    return mapItem(res.rows[0]);
}

async function listLendingItems(societyId, filters = {}) {
    let sql = `
        SELECT li.*,
               (SELECT COUNT(*)::int FROM lending_requests lr WHERE lr.item_id = li.id AND lr.status = 'APPROVED') AS active_borrow_count,
               (SELECT COUNT(*)::int FROM lending_requests lr WHERE lr.item_id = li.id AND lr.status = 'PENDING') AS pending_request_count
        FROM lending_items li
        WHERE li.society_id = $1
    `;
    const params = [societyId];
    if (filters.category && filters.category !== 'ALL') {
        params.push(filters.category.trim());
        sql += ` AND LOWER(li.category) = LOWER($${params.length})`;
    }
    if (filters.availableOnly === true || filters.availableOnly === 'true') {
        sql += ` AND li.is_available = TRUE`;
    }
    if (filters.search && String(filters.search).trim()) {
        params.push(`%${String(filters.search).trim()}%`);
        sql += ` AND (li.name ILIKE $${params.length} OR li.description ILIKE $${params.length} OR li.category ILIKE $${params.length})`;
    }
    sql += ` ORDER BY li.created_at DESC`;
    const res = await query(sql, params);
    return res.rows.map(mapItem);
}

async function toggleItemAvailability(itemId, userId, societyId, isAvailable) {
    const res = await query(
        `UPDATE lending_items
         SET is_available = COALESCE($1, NOT is_available), updated_at = NOW()
         WHERE id = $2 AND owner_id = $3 AND society_id = $4
         RETURNING *`,
        [isAvailable !== undefined ? Boolean(isAvailable) : null, itemId, userId, societyId]
    );
    if (res.rows.length === 0) {
        const err = new Error('Item not found or not owned by you.');
        err.statusCode = 404;
        throw err;
    }
    return mapItem(res.rows[0]);
}

async function createBorrowRequest(itemId, data, borrowerId, societyId) {
    const startDate = String(data.startDate || '').slice(0, 10);
    const expectedReturnDate = String(data.expectedReturnDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(expectedReturnDate)) {
        const err = new Error('Valid startDate and expectedReturnDate (YYYY-MM-DD) are required.');
        err.statusCode = 400;
        throw err;
    }
    if (expectedReturnDate < startDate) {
        const err = new Error('Expected return date must be on or after the borrowing start date.');
        err.statusCode = 400;
        throw err;
    }

    const itemRes = await query(
        `SELECT * FROM lending_items WHERE id = $1 AND society_id = $2`,
        [itemId, societyId]
    );
    const item = itemRes.rows[0];
    if (!item) {
        const err = new Error('Shared item not found.');
        err.statusCode = 404;
        throw err;
    }
    if (!item.is_available) {
        const err = new Error('This item is currently marked unavailable by the owner.');
        err.statusCode = 409;
        throw err;
    }
    if (item.owner_id === borrowerId) {
        const err = new Error('You cannot request to borrow your own item.');
        err.statusCode = 400;
        throw err;
    }

    // Check overlapping approved bookings early so borrower gets immediate feedback
    const overlapRes = await query(
        `SELECT id, start_date, expected_return_date
         FROM lending_requests
         WHERE item_id = $1
           AND status = 'APPROVED'
           AND start_date <= $3::date
           AND expected_return_date >= $2::date
         LIMIT 1`,
        [itemId, startDate, expectedReturnDate]
    );
    if (overlapRes.rows.length > 0) {
        const err = new Error('This item is already booked for overlapping dates. Please choose different dates.');
        err.statusCode = 409;
        throw err;
    }

    const { ownerName: borrowerName, flatNumber: borrowerFlatNumber } = await resolveOwnerInfo(borrowerId);
    const insRes = await query(
        `INSERT INTO lending_requests (
            item_id, society_id, owner_id, borrower_id, borrower_name, borrower_flat_number,
            start_date, expected_return_date, purpose, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, 'PENDING')
         RETURNING *`,
        [
            itemId,
            societyId,
            item.owner_id,
            borrowerId,
            borrowerName,
            borrowerFlatNumber,
            startDate,
            expectedReturnDate,
            data.purpose?.trim() || '',
        ]
    );
    const created = insRes.rows[0];

    await sendNotification(
        item.owner_id,
        'New Item Borrowing Request',
        `${borrowerName} (${borrowerFlatNumber}) wants to borrow "${item.name}" from ${startDate} to ${expectedReturnDate}.`,
        'LENDING_REQUEST_CREATED',
        created.id,
        { module: 'lending', itemId, requestId: created.id }
    );
    if (io) {
        io.to(`user:${item.owner_id}`).emit('lending:request_new', {
            requestId: created.id,
            itemId,
            itemName: item.name,
            borrowerName,
            startDate,
            expectedReturnDate,
        });
    }

    return mapRequest({
        ...created,
        item_name: item.name,
        item_category: item.category,
        item_photo_url: item.photo_url,
        owner_name: item.owner_name,
        owner_flat_number: item.flat_number,
    });
}

/**
 * Owner approves or rejects a borrow request.
 * Approval locks the item row inside a transaction and prevents overlapping approved bookings!
 */
async function respondToBorrowRequest(requestId, ownerId, societyId, decision, rejectionReason) {
    const action = String(decision || '').toUpperCase();
    if (!['APPROVE', 'REJECT'].includes(action)) {
        const err = new Error('Decision must be APPROVE or REJECT.');
        err.statusCode = 400;
        throw err;
    }

    const client = await getClient();
    let updatedRow;
    let itemRow;

    try {
        await client.query('BEGIN');

        const reqRes = await client.query(
            `SELECT * FROM lending_requests WHERE id = $1 AND society_id = $2 FOR UPDATE`,
            [requestId, societyId]
        );
        const reqRow = reqRes.rows[0];
        if (!reqRow) {
            await client.query('ROLLBACK');
            const err = new Error('Borrowing request not found.');
            err.statusCode = 404;
            throw err;
        }
        if (reqRow.owner_id !== ownerId) {
            await client.query('ROLLBACK');
            const err = new Error('Only the item owner can approve or reject this request.');
            err.statusCode = 403;
            throw err;
        }
        if (reqRow.status !== 'PENDING') {
            await client.query('ROLLBACK');
            const err = new Error(`Request has already been ${reqRow.status.toLowerCase()}.`);
            err.statusCode = 409;
            throw err;
        }

        // Lock parent item to serialize concurrent approvals
        const itemRes = await client.query(
            `SELECT * FROM lending_items WHERE id = $1 FOR UPDATE`,
            [reqRow.item_id]
        );
        itemRow = itemRes.rows[0];

        if (action === 'APPROVE') {
            // Check for overlapping approved bookings atomically
            const overlapRes = await client.query(
                `SELECT id, borrower_name, start_date, expected_return_date
                 FROM lending_requests
                 WHERE item_id = $1
                   AND id <> $2
                   AND status = 'APPROVED'
                   AND start_date <= $4::date
                   AND expected_return_date >= $3::date
                 LIMIT 1`,
                [reqRow.item_id, requestId, reqRow.start_date, reqRow.expected_return_date]
            );
            if (overlapRes.rows.length > 0) {
                await client.query('ROLLBACK');
                const err = new Error(
                    `Overlapping approved booking exists for ${overlapRes.rows[0].borrower_name}. Cannot approve double booking.`
                );
                err.statusCode = 409;
                throw err;
            }

            const upd = await client.query(
                `UPDATE lending_requests
                 SET status = 'APPROVED', approved_at = NOW(), updated_at = NOW()
                 WHERE id = $1
                 RETURNING *`,
                [requestId]
            );
            updatedRow = upd.rows[0];
        } else {
            const upd = await client.query(
                `UPDATE lending_requests
                 SET status = 'REJECTED', rejection_reason = $2, rejected_at = NOW(), updated_at = NOW()
                 WHERE id = $1
                 RETURNING *`,
                [requestId, rejectionReason ? String(rejectionReason).trim() : null]
            );
            updatedRow = upd.rows[0];
        }

        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK').catch(() => { });
        throw err;
    } finally {
        client.release();
    }

    const mapped = mapRequest({
        ...updatedRow,
        item_name: itemRow?.name,
        item_category: itemRow?.category,
        item_photo_url: itemRow?.photo_url,
        owner_name: itemRow?.owner_name,
        owner_flat_number: itemRow?.flat_number,
    });

    if (action === 'APPROVE') {
        await sendNotification(
            updatedRow.borrower_id,
            'Borrowing Request Approved!',
            `${itemRow?.owner_name || 'Owner'} approved your request for "${itemRow?.name}". Due back on ${mapped.expectedReturnDate}.`,
            'LENDING_REQUEST_APPROVED',
            updatedRow.id,
            { module: 'lending', itemId: updatedRow.item_id, requestId: updatedRow.id, dueDate: mapped.expectedReturnDate }
        );
    } else {
        await sendNotification(
            updatedRow.borrower_id,
            'Borrowing Request Rejected',
            `${itemRow?.owner_name || 'Owner'} declined your request for "${itemRow?.name}"${rejectionReason ? `: ${rejectionReason}` : '.'}`,
            'LENDING_REQUEST_REJECTED',
            updatedRow.id,
            { module: 'lending', itemId: updatedRow.item_id, requestId: updatedRow.id }
        );
    }

    return mapped;
}

async function confirmItemReturned(requestId, ownerId, societyId, returnNotes) {
    const res = await query(
        `UPDATE lending_requests lr
         SET status = 'RETURNED',
             returned_at = NOW(),
             return_confirmed_by = $2,
             return_notes = $3,
             updated_at = NOW()
         FROM lending_items li
         WHERE lr.id = $1
           AND lr.item_id = li.id
           AND lr.owner_id = $2
           AND lr.society_id = $4
           AND lr.status = 'APPROVED'
         RETURNING lr.*, li.name AS item_name, li.category AS item_category, li.photo_url AS item_photo_url,
                   li.owner_name, li.flat_number AS owner_flat_number`,
        [requestId, ownerId, returnNotes ? String(returnNotes).trim() : null, societyId]
    );
    if (res.rows.length === 0) {
        const err = new Error('Approved borrowing record not found or you are not the item owner.');
        err.statusCode = 404;
        throw err;
    }
    const row = res.rows[0];
    await sendNotification(
        row.borrower_id,
        'Item Return Confirmed',
        `${row.owner_name} confirmed you returned "${row.item_name}". Thank you for sharing responsibly!`,
        'LENDING_RETURN_CONFIRMED',
        row.id,
        { module: 'lending', itemId: row.item_id, requestId: row.id }
    );
    return mapRequest(row);
}

/**
 * Returns the resident's personal lending dashboard views:
 * Borrowed Items, Items I Have Lent, Upcoming Returns, Overdue Items, Completed Returns, Pending Incoming Requests
 */
async function getMyLendingDashboard(userId, societyId) {
    const res = await query(
        `SELECT lr.*,
                li.name AS item_name, li.category AS item_category, li.photo_url AS item_photo_url,
                li.owner_name, li.flat_number AS owner_flat_number
         FROM lending_requests lr
         JOIN lending_items li ON li.id = lr.item_id
         WHERE lr.society_id = $1
           AND (lr.borrower_id = $2 OR lr.owner_id = $2)
         ORDER BY lr.expected_return_date ASC, lr.created_at DESC`,
        [societyId, userId]
    );
    const todayIso = getTodayInAppTimezone();
    const all = res.rows.map((r) => mapRequest(r, todayIso));

    const borrowedItems = all.filter((r) => r.borrowerId === userId);
    const lentItems = all.filter((r) => r.ownerId === userId);
    const pendingOwnerActions = lentItems.filter((r) => r.status === 'PENDING');
    const upcomingReturns = all.filter((r) => r.status === 'APPROVED' && r.isUpcoming);
    const overdueItems = all.filter((r) => r.status === 'APPROVED' && r.isOverdue);
    const completedReturns = all.filter((r) => r.status === 'RETURNED');

    const myItemsRes = await query(
        `SELECT li.*,
                (SELECT COUNT(*)::int FROM lending_requests lr WHERE lr.item_id = li.id AND lr.status = 'APPROVED') AS active_borrow_count,
                (SELECT COUNT(*)::int FROM lending_requests lr WHERE lr.item_id = li.id AND lr.status = 'PENDING') AS pending_request_count
         FROM lending_items li
         WHERE li.society_id = $1 AND li.owner_id = $2
         ORDER BY li.created_at DESC`,
        [societyId, userId]
    );

    return {
        summary: {
            borrowedCount: borrowedItems.filter((r) => r.status === 'APPROVED').length,
            lentCount: lentItems.filter((r) => r.status === 'APPROVED').length,
            pendingApprovalsCount: pendingOwnerActions.length,
            upcomingReturnsCount: upcomingReturns.length,
            overdueCount: overdueItems.length,
            completedReturnsCount: completedReturns.length,
        },
        myListedItems: myItemsRes.rows.map(mapItem),
        borrowedItems,
        lentItems,
        pendingOwnerActions,
        upcomingReturns,
        overdueItems,
        completedReturns,
    };
}

/**
 * Automatic 1-day-before-return reminder & overdue reminder job.
 * Strictly deduplicated via UNIQUE (request_id, reminder_type) in lending_reminders.
 * Accepts optional `referenceDate` ('YYYY-MM-DD') for deterministic testing.
 */
async function processLendingReturnReminders(options = {}) {
    const todayStr = options.referenceDate || getTodayInAppTimezone();
    const societyFilter = options.societyId || null;
    const summary = { oneDayBeforeSent: 0, overdueSent: 0, skipped: 0 };

    // 1) EXACTLY 1 day before expected_return_date
    let sqlTomorrow = `
        SELECT lr.*, li.name AS item_name, li.owner_name, li.flat_number AS owner_flat_number
        FROM lending_requests lr
        JOIN lending_items li ON li.id = lr.item_id
        WHERE lr.status = 'APPROVED'
          AND lr.expected_return_date = ($1::date + INTERVAL '1 day')::date
    `;
    const paramsTomorrow = [todayStr];
    if (societyFilter) {
        paramsTomorrow.push(societyFilter);
        sqlTomorrow += ` AND lr.society_id = $2`;
    }
    const tomorrowRes = await query(sqlTomorrow, paramsTomorrow);

    for (const row of tomorrowRes.rows) {
        const expDateStr = formatDateOnly(row.expected_return_date);
        const ins = await query(
            `INSERT INTO lending_reminders (request_id, society_id, reminder_type, target_date)
             VALUES ($1, $2, 'ONE_DAY_BEFORE', $3::date)
             ON CONFLICT (request_id, reminder_type) DO NOTHING
             RETURNING id`,
            [row.id, row.society_id, expDateStr]
        );
        if (ins.rows.length === 0) {
            summary.skipped += 1;
            continue;
        }
        // Notify Borrower
        await sendNotification(
            row.borrower_id,
            `Return Reminder: "${row.item_name}" Due Tomorrow`,
            `Friendly reminder: Please return "${row.item_name}" to ${row.owner_name} (Flat ${row.owner_flat_number}) by tomorrow (${expDateStr}).`,
            'LENDING_RETURN_REMINDER_BORROWER',
            row.id,
            { module: 'lending', requestId: row.id, itemId: row.item_id, dueDate: expDateStr }
        );
        // Notify Owner
        await sendNotification(
            row.owner_id,
            `Return Expected Tomorrow: "${row.item_name}"`,
            `${row.borrower_name} (${row.borrower_flat_number}) is due to return "${row.item_name}" tomorrow (${expDateStr}).`,
            'LENDING_RETURN_REMINDER_OWNER',
            row.id,
            { module: 'lending', requestId: row.id, itemId: row.item_id, dueDate: expDateStr }
        );
        summary.oneDayBeforeSent += 1;
    }

    // 2) Overdue reminders (expected_return_date < referenceDate)
    let sqlOverdue = `
        SELECT lr.*, li.name AS item_name, li.owner_name, li.flat_number AS owner_flat_number
        FROM lending_requests lr
        JOIN lending_items li ON li.id = lr.item_id
        WHERE lr.status = 'APPROVED'
          AND lr.expected_return_date < $1::date
    `;
    const paramsOverdue = [todayStr];
    if (societyFilter) {
        paramsOverdue.push(societyFilter);
        sqlOverdue += ` AND lr.society_id = $2`;
    }
    const overdueRes = await query(sqlOverdue, paramsOverdue);
    for (const row of overdueRes.rows) {
        const expDateStr = formatDateOnly(row.expected_return_date);
        const ins = await query(
            `INSERT INTO lending_reminders (request_id, society_id, reminder_type, target_date)
             VALUES ($1, $2, 'OVERDUE', $3::date)
             ON CONFLICT (request_id, reminder_type) DO NOTHING
             RETURNING id`,
            [row.id, row.society_id, expDateStr]
        );
        if (ins.rows.length === 0)
            continue;
        await sendNotification(
            row.borrower_id,
            `Overdue Return: "${row.item_name}"`,
            `Your borrowed item "${row.item_name}" was due on ${expDateStr}. Please return it to ${row.owner_name} promptly.`,
            'LENDING_RETURN_OVERDUE',
            row.id,
            { module: 'lending', requestId: row.id, itemId: row.item_id, dueDate: expDateStr }
        );
        await sendNotification(
            row.owner_id,
            `Borrowed Item Overdue: "${row.item_name}"`,
            `${row.borrower_name} has not yet returned "${row.item_name}" (due ${expDateStr}).`,
            'LENDING_RETURN_OVERDUE_OWNER',
            row.id,
            { module: 'lending', requestId: row.id, itemId: row.item_id, dueDate: expDateStr }
        );
        summary.overdueSent += 1;
    }

    return summary;
}

module.exports = {
    createLendingItem,
    listLendingItems,
    toggleItemAvailability,
    createBorrowRequest,
    respondToBorrowRequest,
    confirmItemReturned,
    getMyLendingDashboard,
    processLendingReturnReminders,
};
