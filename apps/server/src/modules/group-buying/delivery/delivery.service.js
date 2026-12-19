"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dispatchOrder = dispatchOrder;
exports.getDeliveryManifest = getDeliveryManifest;
exports.acceptGateManifest = acceptGateManifest;
exports.getGatePickups = getGatePickups;
exports.getMyDeliveryPass = getMyDeliveryPass;
exports.verifyDeliveryQr = verifyDeliveryQr;
exports.requestOtpFallback = requestOtpFallback;
exports.verifyOtpFallback = verifyOtpFallback;
const supabase_1 = require("../../../config/supabase");
const token_1 = require("./token");
const group_order_service_1 = require("../group-order/group-order.service");
const audit_service_1 = require("../../../shared/audit/audit.service");
const notification_service_1 = require("../../../shared/notifications/notification.service");
const socket_1 = require("../../../config/socket");
function httpError(status, msg) {
    const e = new Error(msg);
    e.statusCode = status;
    return e;
}
function mapPass(row) {
    const items = Array.isArray(row.items) ? row.items : typeof row.items === 'string' ? JSON.parse(row.items) : [];
    const flatLabel = row.flat_number || String(row.flat_id || '');
    const residentName = row.resident_name || row.user_username || 'Resident';
    return {
        id: row.id,
        _id: row.id,
        groupOrderId: row.group_order_id,
        flatId: row.flat_id,
        flatLabel,
        flatObj: row.flat_number ? { id: row.flat_id, number: row.flat_number } : row.flat_id,
        societyId: row.society_id,
        residentUserId: row.user_username ? { id: row.resident_user_id, username: row.user_username } : row.resident_user_id,
        residentName,
        commitmentId: row.commitment_id,
        deliveryType: row.delivery_type || 'GATE_PICKUP',
        qrToken: row.qr_token,
        items,
        packageCount: Number(row.package_count || 1),
        storageLocation: row.storage_location || 'Society Gate',
        status: row.status,
        expiresAt: row.expires_at ? new Date(row.expires_at) : undefined,
        verifiedAt: row.verified_at ? new Date(row.verified_at) : undefined,
        otpCode: row.otp_code,
        otpExpiresAt: row.otp_expires_at ? new Date(row.otp_expires_at) : undefined,
        createdAt: new Date(row.created_at),
    };
}
async function dispatchOrder(orderId, userId, societyId, data, callerRole) {
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1 AND society_id = $2', [orderId, societyId]);
    const order = oRes.rows[0];
    if (!order)
        throw httpError(404, 'Group order not found');
    const suppRes = await (0, supabase_1.query)('SELECT id FROM suppliers WHERE user_id = $1', [userId]);
    const supplier = suppRes.rows[0];
    if (!supplier && callerRole !== 'president')
        throw httpError(404, 'Supplier profile not found');
    if (supplier && order.selected_supplier_id && order.selected_supplier_id.toString() !== supplier.id.toString() && callerRole !== 'president') {
        throw httpError(403, 'You are not the designated supplier for this group order');
    }
    const effectiveSupplierId = supplier?.id || order.selected_supplier_id || null;
    (0, group_order_service_1.assertGroupOrderTransition)(order.status, 'DISPATCHED');
    const commRes = await (0, supabase_1.query)('SELECT * FROM commitments WHERE group_order_id = $1 AND status = \'PAID\'', [orderId]);
    const paidCommitments = commRes.rows;
    if (paidCommitments.length === 0) {
        throw httpError(400, 'Cannot dispatch order with zero paid commitments');
    }
    const mRes = await (0, supabase_1.query)(`INSERT INTO delivery_manifests (
      group_order_id, society_id, supplier_id, delivery_type, storage_location, promised_delivery_date,
      total_items, delivered_items, status
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 'DISPATCHED')
    RETURNING *`, [
        orderId,
        societyId,
        effectiveSupplierId,
        data.deliveryType || 'SOCIETY_GATE',
        data.storageLocation || 'Society Gate Storage',
        data.promisedDeliveryDate || null,
        data.totalPackagesDeclared,
    ]);
    const manifest = mRes.rows[0];
    const expiresAt = new Date(Date.now() + 7 * 86400_000);
    let createdCount = 0;
    const productName = order.title || order.product_name;
    for (const c of paidCommitments) {
        const qrToken = (0, token_1.generateQrToken)(order.id.toString(), c.flat_id.toString());
        const items = [
            {
                productName,
                quantity: Number(c.quantity),
                unit: order.unit_name || order.unit || 'kg',
            },
        ];
        await (0, supabase_1.query)(`INSERT INTO delivery_passes (
        group_order_id, flat_id, society_id, resident_user_id, commitment_id,
        delivery_type, qr_token, items, package_count, storage_location, status, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1, $9, 'GENERATED', $10)
      ON CONFLICT (group_order_id, flat_id)
      DO UPDATE SET qr_token = EXCLUDED.qr_token, status = 'GENERATED', expires_at = EXCLUDED.expires_at`, [
            orderId,
            c.flat_id,
            societyId,
            c.user_id,
            c.id,
            data.deliveryType,
            qrToken,
            JSON.stringify(items),
            data.storageLocation,
            expiresAt.toISOString(),
        ]);
        createdCount++;
    }
    await (0, supabase_1.query)(`UPDATE group_orders SET status = 'DISPATCHED' WHERE id = $1`, [orderId]);
    (0, audit_service_1.log)(userId, societyId, 'ORDER_DISPATCHED', orderId, 'GroupOrder', {
        deliveryType: data.deliveryType,
        storageLocation: data.storageLocation,
        passesCreated: createdCount,
    });
    if (socket_1.io) {
        socket_1.io.to(`society:${societyId}`).emit('grouporder:status_changed', {
            groupOrderId: orderId,
            status: 'DISPATCHED',
        });
    }
    (0, notification_service_1.sendSocietyNotification)(societyId, `Delivery Dispatched: ${productName}`, `Delivery expected by ${new Date(data.promisedDeliveryDate).toLocaleDateString()}. Storage: ${data.storageLocation}`, 'group-buy', orderId, null, { roles: ['resident', 'president', 'guard'] }).catch((err) => console.error('[NOTIFICATION] dispatchOrder failed:', err));
    return {
        manifest: {
            id: manifest.id,
            _id: manifest.id,
            groupOrderId: manifest.group_order_id,
            societyId: manifest.society_id,
            supplierId: manifest.supplier_id,
            deliveryType: data.deliveryType,
            dispatchedAt: new Date(manifest.created_at),
            promisedDeliveryDate: new Date(data.promisedDeliveryDate),
            storageLocation: data.storageLocation,
            totalPackagesDeclared: data.totalPackagesDeclared,
            status: manifest.status,
            createdAt: new Date(manifest.created_at),
        },
        passesCreated: createdCount,
    };
}
async function getDeliveryManifest(orderId, societyId) {
    const mRes = await (0, supabase_1.query)('SELECT * FROM delivery_manifests WHERE group_order_id = $1 AND society_id = $2', [orderId, societyId]);
    const manifest = mRes.rows[0] || null;
    const pRes = await (0, supabase_1.query)(`SELECT dp.*, f.number as flat_number, u.username as user_username
     FROM delivery_passes dp
     LEFT JOIN flats f ON f.id = dp.flat_id
     LEFT JOIN users u ON u.id = dp.resident_user_id
     WHERE dp.group_order_id = $1`, [orderId]);
    const passes = pRes.rows.map(mapPass);
    const total = passes.length;
    const delivered = passes.filter((p) => p.status === 'DELIVERED').length;
    const pending = total - delivered;
    return {
        manifest: manifest ? {
            ...manifest,
            _id: manifest.id,
            groupOrderId: manifest.group_order_id,
            societyId: manifest.society_id,
            supplierId: manifest.supplier_id,
            storageLocation: manifest.storage_location || 'Society Gate Storage',
            deliveryType: manifest.delivery_type || 'SOCIETY_GATE',
            totalPackagesDeclared: Number(manifest.total_items || 0),
            totalPackagesReceived: manifest.total_packages_received !== null && manifest.total_packages_received !== undefined
                ? Number(manifest.total_packages_received)
                : undefined,
        } : null,
        passes,
        stats: { total, delivered, pending },
    };
}
async function acceptGateManifest(orderId, guardId, societyId, data) {
    const received = data?.packagesReceived !== undefined ? Number(data.packagesReceived) : null;
    await (0, supabase_1.query)(`UPDATE delivery_manifests
         SET status = 'ACCEPTED_AT_GATE',
             total_packages_received = COALESCE($2, total_packages_received),
             updated_at = NOW()
         WHERE group_order_id = $1`, [orderId, received]);
    await (0, supabase_1.query)(`UPDATE group_orders SET status = 'DELIVERING' WHERE id = $1`, [orderId]);
    (0, audit_service_1.log)(guardId, societyId, 'GATE_MANIFEST_ACCEPTED', orderId, 'GroupOrder', data);
    if (socket_1.io) {
        socket_1.io.to(`society:${societyId}`).emit('grouporder:status_changed', {
            groupOrderId: orderId,
            status: 'DELIVERING',
        });
    }
    const oRes = await (0, supabase_1.query)('SELECT * FROM group_orders WHERE id = $1', [orderId]);
    const order = oRes.rows[0];
    const productName = order.title || order.product_name;
    (0, notification_service_1.sendSocietyNotification)(societyId, `Delivery Arrived: ${productName}`, `Packages are at the gate. Show your QR pass to pick up.`, 'group-buy').catch((err) => console.error('[NOTIFICATION] acceptGateManifest failed:', err));
    return { order };
}
async function getGatePickups(orderId, societyId) {
    const pRes = await (0, supabase_1.query)(`SELECT dp.*, f.number as flat_number, u.username as user_username, COALESCE(u.full_name, u.username) as resident_name
     FROM delivery_passes dp
     LEFT JOIN flats f ON f.id = dp.flat_id
     LEFT JOIN users u ON u.id = dp.resident_user_id
     WHERE dp.group_order_id = $1
     ORDER BY dp.created_at ASC`, [orderId]);
    const passes = pRes.rows.map(mapPass);
    return { passes, pickups: passes };
}
async function getMyDeliveryPass(orderId, userId) {
    const pRes = await (0, supabase_1.query)(`SELECT dp.*, f.number as flat_number, u.username as user_username
     FROM delivery_passes dp
     LEFT JOIN flats f ON f.id = dp.flat_id
     LEFT JOIN users u ON u.id = dp.resident_user_id
     WHERE dp.group_order_id = $1 AND dp.resident_user_id = $2`, [orderId, userId]);
    if (!pRes.rows[0])
        return null;
    return mapPass(pRes.rows[0]);
}
async function verifyDeliveryQr(orderId, qrToken, guardId, societyId) {
    const verified = (0, token_1.verifyQrToken)(qrToken);
    if (!verified || verified.groupOrderId !== orderId) {
        throw httpError(400, 'Invalid or expired QR token');
    }
    const pRes = await (0, supabase_1.query)(`SELECT dp.*, f.number as flat_number, u.username as user_username
     FROM delivery_passes dp
     LEFT JOIN flats f ON f.id = dp.flat_id
     LEFT JOIN users u ON u.id = dp.resident_user_id
     WHERE dp.group_order_id = $1 AND dp.flat_id = $2`, [orderId, verified.flatId]);
    const pass = pRes.rows[0];
    if (!pass)
        throw httpError(404, 'Delivery pass not found for flat');
    if (pass.status === 'DELIVERED')
        throw httpError(400, 'Pass has already been used and delivered');
    const updateRes = await (0, supabase_1.query)(`UPDATE delivery_passes SET status = 'DELIVERED', verified_at = NOW() WHERE id = $1 RETURNING *`, [pass.id]);
    const updatedPass = mapPass({ ...pass, ...updateRes.rows[0] });
    const remainingRes = await (0, supabase_1.query)(`SELECT COUNT(*)::int as remaining FROM delivery_passes WHERE group_order_id = $1 AND status != 'DELIVERED'`, [orderId]);
    const allDelivered = (remainingRes.rows[0]?.remaining || 0) === 0;
    if (allDelivered) {
        await (0, supabase_1.query)(`UPDATE group_orders SET status = 'DELIVERED' WHERE id = $1`, [orderId]);
        if (socket_1.io) {
            socket_1.io.to(`society:${societyId}`).emit('grouporder:status_changed', {
                groupOrderId: orderId,
                status: 'DELIVERED',
            });
        }
    }
    (0, audit_service_1.log)(guardId, societyId, 'DELIVERY_QR_VERIFIED', updatedPass.id, 'DeliveryPass', {
        flatId: verified.flatId,
    });
    return { pass: updatedPass, allDelivered };
}
async function requestOtpFallback(orderId, flatIdOrUserId, societyId) {
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const updRes = await (0, supabase_1.query)(`UPDATE delivery_passes
     SET otp_code = $1, otp_expires_at = $2
     WHERE group_order_id = $3 AND (flat_id = $4 OR resident_user_id = $4)
     RETURNING resident_user_id`, [otpCode, otpExpiresAt.toISOString(), orderId, flatIdOrUserId]);
    const targetUserId = updRes.rows[0]?.resident_user_id;
    if (targetUserId) {
        await (0, notification_service_1.sendNotification)(targetUserId, 'Delivery Pickup OTP', `Your delivery OTP is ${otpCode}. It is valid for 10 minutes.`, 'DELIVERY_OTP', orderId);
    }
    return { message: 'OTP sent to resident', demoOtp: otpCode };
}
async function verifyOtpFallback(orderId, flatId, otp, guardId, societyId) {
    const pRes = await (0, supabase_1.query)(`SELECT * FROM delivery_passes WHERE group_order_id = $1 AND flat_id = $2`, [orderId, flatId]);
    const pass = pRes.rows[0];
    if (!pass)
        throw httpError(404, 'Delivery pass not found');
    if (pass.otp_code !== otp)
        throw httpError(400, 'Invalid OTP');
    if (pass.otp_expires_at && new Date() > new Date(pass.otp_expires_at))
        throw httpError(400, 'OTP expired');
    const updateRes = await (0, supabase_1.query)(`UPDATE delivery_passes SET status = 'DELIVERED', verified_at = NOW(), otp_code = NULL WHERE id = $1 RETURNING *`, [pass.id]);
    const updatedPass = mapPass(updateRes.rows[0]);
    const remainingRes = await (0, supabase_1.query)(`SELECT COUNT(*)::int as remaining FROM delivery_passes WHERE group_order_id = $1 AND status != 'DELIVERED'`, [orderId]);
    const allDelivered = (remainingRes.rows[0]?.remaining || 0) === 0;
    if (allDelivered) {
        await (0, supabase_1.query)(`UPDATE group_orders SET status = 'DELIVERED' WHERE id = $1`, [orderId]);
    }
    return { pass: updatedPass, allDelivered };
}
