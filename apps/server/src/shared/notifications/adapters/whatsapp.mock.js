"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWhatsApp = sendWhatsApp;
exports.sendSms = sendSms;

function normalizePhone(phone) {
    if (!phone)
        return '';
    const digits = String(phone).replace(/[^\d+]/g, '');
    if (/^\d{10}$/.test(digits)) {
        return `+91${digits}`;
    }
    return digits.startsWith('+') ? digits : `+${digits}`;
}

async function sendViaTwilio(to, message) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER;
    if (!sid || !token || !from)
        return false;
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const body = new URLSearchParams({ To: to, From: from, Body: message });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
    });
    if (!res.ok) {
        const text = await res.text();
        console.error(`[SMS TWILIO ERROR] ${res.status}: ${text}`);
        return false;
    }
    return true;
}

async function sendViaFast2Sms(to, message) {
    const apiKey = process.env.FAST2SMS_API_KEY;
    if (!apiKey)
        return false;
    const tenDigit = to.replace(/^\+?91/, '').replace(/\D/g, '').slice(-10);
    const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
            authorization: apiKey,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            route: 'q',
            message,
            numbers: tenDigit,
        }),
    });
    if (!res.ok) {
        const text = await res.text();
        console.error(`[SMS FAST2SMS ERROR] ${res.status}: ${text}`);
        return false;
    }
    return true;
}

async function sendViaMsg91(to, message) {
    const authKey = process.env.MSG91_AUTH_KEY;
    const sender = process.env.MSG91_SENDER_ID || 'ONESOC';
    const templateId = process.env.MSG91_TEMPLATE_ID;
    if (!authKey || !templateId)
        return false;
    const mobile = to.replace(/\D/g, '');
    const res = await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
            authkey: authKey,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            template_id: templateId,
            sender,
            short_url: '0',
            mobiles: mobile,
            var1: message,
        }),
    });
    if (!res.ok) {
        const text = await res.text();
        console.error(`[SMS MSG91 ERROR] ${res.status}: ${text}`);
        return false;
    }
    return true;
}

async function sendViaTraccar(to, message) {
    const token = process.env.TRACCAR_SMS_TOKEN || process.env.ANDROID_SMS_GATEWAY_TOKEN;
    const url = process.env.TRACCAR_SMS_URL || process.env.ANDROID_SMS_GATEWAY_URL || 'https://www.traccar.org/sms/';
    if (!token)
        return false;
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            Authorization: token,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ to, message }),
    });
    if (!res.ok) {
        const text = await res.text();
        console.error(`[SMS TRACCAR ERROR] ${res.status}: ${text}`);
        return false;
    }
    return true;
}

async function sendViaWebhook(to, message) {
    const url = process.env.SMS_GATEWAY_URL;
    if (!url)
        return false;
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.SMS_GATEWAY_TOKEN) {
        headers.Authorization = `Bearer ${process.env.SMS_GATEWAY_TOKEN}`;
    }
    const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ to, phone: to, message }),
    });
    if (!res.ok) {
        const text = await res.text();
        console.error(`[SMS WEBHOOK ERROR] ${res.status}: ${text}`);
        return false;
    }
    return true;
}

async function sendWhatsApp(phone, message) {
    if (process.env.WHATSAPP_ENABLED === 'true' && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_WHATSAPP_FROM) {
        try {
            const to = normalizePhone(phone);
            if (to) {
                const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
                const body = new URLSearchParams({
                    To: `whatsapp:${to}`,
                    From: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`,
                    Body: message,
                });
                const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
                    method: 'POST',
                    headers: {
                        Authorization: `Basic ${auth}`,
                        'Content-Type': 'application/x-www-form-urlencoded',
                    },
                    body: body.toString(),
                });
                if (res.ok)
                    return true;
            }
        }
        catch (err) {
            console.error('[WHATSAPP ERROR]', err.message);
        }
    }
    console.info(`[WHATSAPP MOCK] To: ${phone} | ${message}`);
    return false;
}

async function sendSms(phone, message) {
    const to = normalizePhone(phone);
    if (process.env.SMS_ENABLED === 'true' && to) {
        const provider = (process.env.SMS_PROVIDER || 'twilio').toLowerCase();
        try {
            if (provider === 'traccar' && (await sendViaTraccar(to, message)))
                return true;
            if (provider === 'twilio' && (await sendViaTwilio(to, message)))
                return true;
            if (provider === 'fast2sms' && (await sendViaFast2Sms(to, message)))
                return true;
            if (provider === 'msg91' && (await sendViaMsg91(to, message)))
                return true;
            if (provider === 'webhook' && (await sendViaWebhook(to, message)))
                return true;
        }
        catch (err) {
            console.error('[SMS GATEWAY ERROR]', err.message);
        }
    }
    console.info(`[SMS MOCK] To: ${phone} | ${message}`);
    return false;
}
