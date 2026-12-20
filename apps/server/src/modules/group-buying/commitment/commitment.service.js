"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openOrder = openOrder;
exports.openPaymentWindow = openPaymentWindow;
exports.initiatePayment = initiatePayment;
exports.confirmPayment = confirmPayment;
exports.closePaymentWindow = closePaymentWindow;
exports.getCommitmentSummary = getCommitmentSummary;
exports.getMyCommitment = getMyCommitment;
exports.getCommitmentReceiptPdf = getCommitmentReceiptPdf;
const supabase_1 = require("../../../config/supabase");
const pricing_1 = require("../pricing/pricing");
const group_order_service_1 = require("../group-order/group-order.service");
const razorpay_adapter_1 = require("../payment/razorpay.adapter");
const escrow_service_1 = require("../../../shared/escrow/escrow.service");
const agenda_1 = require("../../../config/agenda");
const audit_service_1 = require("../../../shared/audit/audit.service");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const socket_1 = require("../../../config/socket");
function httpError(status, msg) {
    const e = new Error(msg);
    e.statusCode = status;
    return e;
}
function mapCommitment(row) {
    return {
        id: row.id,
        _id: row.id,
        groupOrderId: row.group_order_id,
        societyId: row.society_id,
        flatId: row.flat_number ? { id: row.flat_id, number: row.flat_number, blockName: row.block_name } : row.flat_id,
        userId: row.user_username ? { id: row.user_id, username: row.user_username } : row.user_id,
        quantityWanted: Number(row.quantity),
        pricePerUnit: Number(row.price_per_unit_paise || 0),
        totalAmountPaise: Number(row.total_amount_paise),
        status: row.status,
        escrowEntryId: row.escrow_entry_id,
        razorpayOrderId: row.razorpay_order_id,
        razorpayPaymentId: row.razorpay_payment_id,
        paidAt: row.paid_at ? new Date(row.paid_at) : undefined,
        createdAt: new Date(row.created_at),
    };
}
async function openOrder(orderId, societyId, presidentId) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = oRes.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    (0, group_order_service_1.assertGroupOrderTransition)(order.status, 'GROUP_ORDER_OPEN');
    const tiers = Array.isArray(order.pricing_tiers) ? order.pricing_tiers : typeof order.pricing_tiers === 'string' ? JSON.parse(order.pricing_tiers) : [];
    if (!tiers || tiers.length === 0) {
        throw httpError(400, 'Cannot open group order without supplier price tiers');
    }
    const priceResult = (0, pricing_1.calculateTieredPrice)(tiers, Number(order.total_demanded_quantity || 0));
    const pricePerUnit = priceResult?.pricePerUnit ?? tiers[0].pricePerUnit;
    const demandsRes = await (0, supabase_1.query)('SELECT * FROM demand_items WHERE group_order_id = $1', [orderId]);
    let createdCount = 0;
    for (const d of demandsRes.rows) {
        const qty = Number(d.quantity);
        const totalAmountPaise = qty * pricePerUnit;
        await (0, supabase_1.query)(`INSERT INTO commitments (
        group_order_id, flat_id, user_id, quantity, total_amount_paise,
        price_per_unit_paise, status
      ) VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')
      ON CONFLICT (group_order_id, flat_id)
      DO UPDATE SET quantity = EXCLUDED.quantity, total_amount_paise = EXCLUDED.total_amount_paise, price_per_unit_paise = EXCLUDED.price_per_unit_paise`, [orderId, d.flat_id, d.user_id, qty, totalAmountPaise, pricePerUnit]);
        createdCount++;
    }
    await (0, supabase_1.query)(`UPDATE group_orders SET status = 'GROUP_ORDER_OPEN', selected_tier_price_paise = $1 WHERE id = $2`, [pricePerUnit, orderId]);
    (0, audit_service_1.log)(presidentId, societyId, 'GROUP_ORDER_OPENED', orderId, 'GroupOrder', {
        pricePerUnit,
        commitmentsCreated: createdCount,
    });
    if (socket_1.io) {
        socket_1.io.to(`society:${societyId}`).emit('grouporder:status_changed', {
            groupOrderId: orderId,
            status: 'GROUP_ORDER_OPEN',
            pricePerUnit,
        });
    }
    const productName = order.title || order.product_name;
    (0, notification_service_1.sendSocietyNotification)(societyId, `Group Order Open: ${productName}`, `Price locked at ₹${(pricePerUnit / 100).toFixed(2)}/unit. Check your commitment!`, 'group-buy').catch((err) => console.error('[NOTIFICATION] openOrder failed:', err));
    return { order: { ...order, status: 'GROUP_ORDER_OPEN' }, commitmentsCount: createdCount };
}
async function openPaymentWindow(orderId, societyId, presidentId, paymentDeadlineHours) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = oRes.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    (0, group_order_service_1.assertGroupOrderTransition)(order.status, 'PAYMENT_WINDOW');
    const deadline = new Date(Date.now() + paymentDeadlineHours * 3600 * 1000);
    try {
        await (0, agenda_1.scheduleJob)('group-buy-payment-close', deadline, {
            groupOrderId: orderId,
            societyId,
        });
    }
    catch (err) {
        console.error('[AGENDA] Failed to schedule group-buy-payment-close:', err);
    }
    await (0, supabase_1.query)(`UPDATE group_orders SET status = 'PAYMENT_WINDOW', payment_close_at = $1 WHERE id = $2`, [deadline.toISOString(), orderId]);
    (0, audit_service_1.log)(presidentId, societyId, 'PAYMENT_WINDOW_OPENED', orderId, 'GroupOrder', {
        paymentDeadlineAt: deadline,
        paymentDeadlineHours,
    });
    if (socket_1.io) {
        socket_1.io.to(`society:${societyId}`).emit('grouporder:status_changed', {
            groupOrderId: orderId,
            status: 'PAYMENT_WINDOW',
            paymentDeadlineAt: deadline,
        });
    }
    const productName = order.title || order.product_name;
    (0, notification_service_1.sendSocietyNotification)(societyId, `Payment Open: ${productName}`, `Please complete payment for your order before ${deadline.toLocaleDateString()} ${deadline.toLocaleTimeString()}`, 'group-buy').catch((err) => console.error('[NOTIFICATION] openPaymentWindow failed:', err));
    return { ...order, status: 'PAYMENT_WINDOW', paymentDeadlineAt: deadline };
}
async function initiatePayment(orderId, userId, societyId) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = oRes.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    if (order.status !== 'PAYMENT_WINDOW') {
        throw httpError(400, `Payment window is not currently open (status: ${order.status})`);
    }
    const cRes = await (0, supabase_1.query)(`SELECT * FROM commitments WHERE group_order_id = $1 AND user_id = $2 AND status = 'PENDING'`, [orderId, userId]);
    const commitment = cRes.rows[0];
    if (!commitment) {
        throw httpError(404, 'No pending commitment found for your account');
    }
    const totalAmountPaise = Number(commitment.total_amount_paise);
    const receipt = `comm_${commitment.id.toString()}`;
    const rzOrder = await (0, razorpay_adapter_1.createRazorpayOrder)(totalAmountPaise, receipt);
    await (0, supabase_1.query)('UPDATE commitments SET razorpay_order_id = $1 WHERE id = $2', [rzOrder.id, commitment.id]);
    return {
        razorpayOrderId: rzOrder.id,
        amountPaise: totalAmountPaise,
        currency: rzOrder.currency,
        keyId: process.env.RAZORPAY_KEY_ID ?? 'rzp_test_mock',
    };
}
async function confirmPayment(orderId, userId, societyId, data) {
    const cRes = await (0, supabase_1.query)(`SELECT * FROM commitments WHERE group_order_id = $1 AND user_id = $2 AND status = 'PENDING'`, [orderId, userId]);
    const commitment = cRes.rows[0];
    if (!commitment) {
        throw httpError(404, 'No pending commitment found for your account');
    }
    if (commitment.razorpay_order_id && commitment.razorpay_order_id !== data.razorpayOrderId) {
        throw httpError(400, 'Razorpay order ID does not match pending payment');
    }
    const validSignature = (0, razorpay_adapter_1.verifyRazorpaySignature)(data.razorpayOrderId, data.razorpayPaymentId, data.signature);
    if (!validSignature) {
        throw httpError(400, 'Invalid payment signature');
    }
    const totalAmountPaise = Number(commitment.total_amount_paise);
    const escrowEntry = await (0, escrow_service_1.hold)({
        ownerId: userId,
        societyId,
        amountPaise: totalAmountPaise,
        purpose: 'group-buy-payment',
        referenceId: commitment.id,
        idempotencyKey: data.razorpayPaymentId,
    });
    const updateRes = await (0, supabase_1.query)(`UPDATE commitments
     SET status = 'PAID', escrow_entry_id = $1, razorpay_order_id = $2, razorpay_payment_id = $3, paid_at = NOW()
     WHERE id = $4
     RETURNING *`, [escrowEntry.id, data.razorpayOrderId, data.razorpayPaymentId, commitment.id]);
    const updated = mapCommitment(updateRes.rows[0]);
    (0, audit_service_1.log)(userId, societyId, 'COMMITMENT_PAID', updated.id, 'Commitment', {
        amountPaise: totalAmountPaise,
        paymentId: data.razorpayPaymentId,
    });
    if (socket_1.io) {
        socket_1.io.to(`society:${societyId}`).emit('grouporder:payment_updated', {
            groupOrderId: orderId,
            commitmentId: updated.id,
            status: 'PAID',
        });
    }
    return updated;
}
async function closePaymentWindow(orderId, societyId, actorId) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = oRes.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    if (order.status !== 'PAYMENT_WINDOW') {
        return order;
    }
    await (0, supabase_1.query)(`UPDATE commitments SET status = 'CANCELLED' WHERE group_order_id = $1 AND status = 'PENDING'`, [orderId]);
    const paidRes = await (0, supabase_1.query)(`SELECT * FROM commitments WHERE group_order_id = $1 AND status = 'PAID'`, [orderId]);
    const paid = paidRes.rows;
    const totalPaidUnits = paid.reduce((sum, c) => sum + Number(c.quantity), 0);
    const minQty = Number(order.minimum_quantity || 1);
    let finalStatus = 'DELIVERY_PENDING';
    if (totalPaidUnits >= minQty) {
        (0, group_order_service_1.assertGroupOrderTransition)(order.status, 'DELIVERY_PENDING');
        finalStatus = 'DELIVERY_PENDING';
        await (0, supabase_1.query)(`UPDATE group_orders SET status = 'DELIVERY_PENDING' WHERE id = $1`, [orderId]);
    }
    else {
        (0, group_order_service_1.assertGroupOrderTransition)(order.status, 'FAILED');
        finalStatus = 'FAILED';
        await (0, supabase_1.query)(`UPDATE group_orders SET status = 'FAILED' WHERE id = $1`, [orderId]);
        for (const c of paid) {
            await (0, escrow_service_1.refund)({
                ownerId: c.user_id,
                societyId,
                amountPaise: Number(c.total_amount_paise),
                purpose: 'group-buy-minimum-not-met',
                referenceId: c.id,
                idempotencyKey: `refund_${c.id.toString()}`,
            });
            await (0, supabase_1.query)(`UPDATE commitments SET status = 'REFUNDED' WHERE id = $1`, [c.id]);
        }
    }
    (0, audit_service_1.log)(actorId ?? 'SYSTEM', societyId, `PAYMENT_WINDOW_CLOSED_${finalStatus}`, orderId, 'GroupOrder', {
        finalStatus,
    });
    if (socket_1.io) {
        socket_1.io.to(`society:${societyId}`).emit('grouporder:status_changed', {
            groupOrderId: orderId,
            status: finalStatus,
        });
    }
    const productName = order.title || order.product_name;
    const bodyMsg = finalStatus === 'DELIVERY_PENDING'
        ? `Payment completed for ${productName}! Supplier preparing delivery.`
        : `Group order for ${productName} did not meet minimum quantity. All payments refunded.`;
    (0, notification_service_1.sendSocietyNotification)(societyId, `Order Update: ${productName}`, bodyMsg, 'group-buy').catch((err) => console.error('[NOTIFICATION] closePaymentWindow failed:', err));
    return { ...order, status: finalStatus };
}
async function getCommitmentSummary(orderId, societyId) {
    const orderRes = await (0, supabase_1.query)(`SELECT individual_price_paise, selected_tier_price_paise FROM group_orders WHERE id = $1 AND society_id = $2`, [orderId, societyId]);
    if (orderRes.rows.length === 0) {
        const err = new Error('Group order not found');
        err.statusCode = 404;
        throw err;
    }
    const orderRow = orderRes.rows[0] || {};
    const orderIndividualPaise = Number(orderRow.individual_price_paise || 0);

    const res = await (0, supabase_1.query)(`SELECT c.*, f.number as flat_number, b.name as block_name, u.username as user_username
     FROM commitments c
     LEFT JOIN flats f ON f.id = c.flat_id
     LEFT JOIN blocks b ON b.id = f.block_id
     LEFT JOIN users u ON u.id = c.user_id
     WHERE c.group_order_id = $1`, [orderId]);
    const commitments = res.rows;
    const counts = { total: 0, paid: 0, pending: 0, cancelled: 0, refunded: 0 };
    let totalPaidPaise = 0;
    let totalPaidUnits = 0;
    let totalSocietySavingsPaise = 0;
    const formatted = commitments.map((c) => {
        counts.total++;
        const totalAmt = Number(c.total_amount_paise);
        const qty = Number(c.quantity);
        const unitPrice = Number(c.price_per_unit_paise || 0) > 0
            ? Number(c.price_per_unit_paise)
            : Math.round(totalAmt / Math.max(1, qty));
        const individualUnitPaise = orderIndividualPaise > 0
            ? orderIndividualPaise
            : (unitPrice > 0 ? Math.round(unitPrice * 1.25) : 0);
        const savingsPerUnitPaise = unitPrice > 0 ? Math.max(0, individualUnitPaise - unitPrice) : 0;
        const flatSavingsPaise = savingsPerUnitPaise * qty;
        const savingsPercent = individualUnitPaise > 0 && savingsPerUnitPaise > 0
            ? Math.round((savingsPerUnitPaise / individualUnitPaise) * 100)
            : 0;

        if (c.status === 'PAID') {
            counts.paid++;
            totalPaidPaise += totalAmt;
            totalPaidUnits += qty;
            totalSocietySavingsPaise += flatSavingsPaise;
        }
        else if (c.status === 'PENDING') {
            counts.pending++;
            totalSocietySavingsPaise += flatSavingsPaise;
        }
        else if (c.status === 'CANCELLED')
            counts.cancelled++;
        else if (c.status === 'REFUNDED')
            counts.refunded++;
        const flatLabel = c.block_name ? `${c.block_name}-${c.flat_number}` : c.flat_number || 'Flat';
        return {
            _id: c.id.toString(),
            flatNumber: flatLabel,
            residentName: c.user_username ?? 'Resident',
            quantityWanted: qty,
            pricePerUnit: unitPrice,
            totalAmountPaise: totalAmt,
            individualUnitPaise,
            savingsPerUnitPaise,
            flatSavingsPaise,
            savingsPercent,
            status: c.status,
            paidAt: c.paid_at ? new Date(c.paid_at) : undefined,
        };
    });
    return {
        counts,
        totalPaidPaise,
        totalPaidUnits,
        totalSocietySavingsPaise,
        commitments: formatted,
    };
}
async function getMyCommitment(orderId, userId) {
    const res = await (0, supabase_1.query)('SELECT * FROM commitments WHERE group_order_id = $1 AND user_id = $2', [orderId, userId]);
    if (!res.rows[0])
        return null;
    return mapCommitment(res.rows[0]);
}
async function getCommitmentReceiptPdf(orderId, userId, societyId, lang = 'en') {
    const { normalizePdfLang } = require('../../../shared/pdf/pdf-i18n');
    const { generateGroupBuyingReceiptPdf } = require('../../../shared/pdf/receipt-pdfs.service');
    const resolvedLang = normalizePdfLang(lang);
    const res = await (0, supabase_1.query)(`SELECT c.*, g.title as product_title, g.unit_name, g.individual_price_paise, g.selected_tier_price_paise,
        f.number as flat_number, b.name as block_name, u.full_name as user_full_name, u.username as user_username, s.name as society_name
      FROM commitments c
      JOIN group_orders g ON g.id = c.group_order_id
      LEFT JOIN flats f ON f.id = c.flat_id
      LEFT JOIN blocks b ON b.id = f.block_id
      LEFT JOIN users u ON u.id = c.user_id
      LEFT JOIN societies s ON s.id = g.society_id
      WHERE c.group_order_id = $1 AND c.user_id = $2 AND g.society_id = $3`, [orderId, userId, societyId]);
    const row = res.rows[0];
    if (!row)
        throw httpError(404, 'No commitment found for your account');
    if (!['PAID', 'REFUNDED'].includes(String(row.status || '').toUpperCase())) {
        throw httpError(400, 'Receipt is only available after payment');
    }
    const flatLabel = row.block_name ? `${row.block_name}-${row.flat_number}` : row.flat_number || '-';
    const unitPricePaise = Number(row.price_per_unit_paise || row.selected_tier_price_paise || 0) ||
        Math.round(Number(row.total_amount_paise || 0) / Math.max(1, Number(row.quantity || 1)));
    const pdfBuffer = await generateGroupBuyingReceiptPdf({
        receiptNumber: row.receipt_number || `GRP-${String(row.id).slice(0, 8).toUpperCase()}`,
        orderId: String(row.group_order_id),
        societyName: row.society_name || 'Green Valley Apartments',
        residentName: row.user_full_name || row.user_username || 'Flat Resident',
        flatNumber: flatLabel,
        productName: row.product_title || 'Group Order',
        unit: row.unit_name || 'units',
        quantityWanted: Number(row.quantity || 0),
        unitPricePaise,
        individualPricePaise: Number(row.individual_price_paise || 0),
        totalAmountPaise: Number(row.total_amount_paise || 0),
        paymentMode: row.payment_method || 'RAZORPAY',
        status: row.status,
        razorpayOrderId: row.razorpay_order_id,
        razorpayPaymentId: row.razorpay_payment_id,
        paidAt: row.paid_at || row.created_at,
    }, resolvedLang);
    const suffix = resolvedLang === 'en' ? '' : `-${resolvedLang}`;
    return {
        filename: `group-order-receipt-${String(orderId).slice(0, 8)}${suffix}.pdf`,
        pdfBuffer,
    };
}
