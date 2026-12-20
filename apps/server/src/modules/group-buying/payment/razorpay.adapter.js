"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRazorpayOrder = createRazorpayOrder;
exports.verifyRazorpaySignature = verifyRazorpaySignature;
const razorpay_1 = __importDefault(require("razorpay"));
const crypto_1 = __importDefault(require("crypto"));
function isMockMode() {
    if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
        return false;
    }
    if (process.env.NODE_ENV === 'production') {
        throw new Error('Server misconfiguration: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required in production');
    }
    return true;
}
function getRazorpayClient() {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    return new razorpay_1.default({ key_id: keyId, key_secret: keySecret });
}
async function createRazorpayOrder(amountPaise, receipt, currency = 'INR') {
    if (isMockMode()) {
        console.info(`[RAZORPAY MOCK] createOrder receipt=${receipt} amount=${amountPaise}`);
        return { id: `mock_order_${receipt}`, amount: amountPaise, currency, receipt };
    }
    const rz = getRazorpayClient();
    const order = await rz.orders.create({ amount: amountPaise, currency, receipt });
    return {
        id: order.id,
        amount: typeof order.amount === 'string' ? parseInt(order.amount, 10) : order.amount,
        currency: order.currency,
        receipt: order.receipt ?? receipt,
    };
}
function verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, signature) {
    if (
        typeof razorpayOrderId !== 'string' || !razorpayOrderId.trim() ||
        typeof razorpayPaymentId !== 'string' || !razorpayPaymentId.trim() ||
        typeof signature !== 'string' || !signature.trim()
    ) {
        return false;
    }
    if (isMockMode()) {
        const valid = signature.startsWith('MOCK_SIG_');
        console.info(`[RAZORPAY MOCK] verifySignature → ${valid}`);
        return valid;
    }
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const body = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expected = crypto_1.default.createHmac('sha256', keySecret).update(body).digest('hex');
    if (expected.length !== signature.length) {
        return false;
    }
    return crypto_1.default.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
}
