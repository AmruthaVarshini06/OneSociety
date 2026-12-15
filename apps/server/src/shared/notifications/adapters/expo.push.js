"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendExpoPush = sendExpoPush;

function isExpoPushToken(token) {
    return typeof token === 'string' && (token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken['));
}

async function sendExpoPush(tokens, title, body, data) {
    const validTokens = (Array.isArray(tokens) ? tokens : [tokens]).filter(isExpoPushToken);
    if (validTokens.length === 0) {
        return;
    }
    const messages = validTokens.map((to) => ({
        to,
        sound: 'default',
        title,
        body,
        data: data || {},
    }));
    try {
        await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Accept-encoding': 'gzip, deflate',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(messages),
        });
    }
    catch (err) {
        console.warn('[EXPO PUSH] Delivery failed:', err && err.message ? err.message : err);
    }
}
