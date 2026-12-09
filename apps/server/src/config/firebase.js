"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPushNotification = sendPushNotification;
const firebase_admin_1 = __importDefault(require("firebase-admin"));
const FCM_ENABLED = process.env.FCM_ENABLED === 'true';
if (FCM_ENABLED) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    if (!projectId || !clientEmail || !privateKey) {
        throw new Error('[FIREBASE] FCM_ENABLED=true but FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY is missing');
    }
    if (!firebase_admin_1.default.apps.length) {
        firebase_admin_1.default.initializeApp({
            credential: firebase_admin_1.default.credential.cert({ projectId, clientEmail, privateKey }),
        });
        console.info('[FIREBASE] Firebase Admin SDK initialised');
    }
}
async function sendPushNotification(fcmToken, title, body, data) {
    if (!FCM_ENABLED) {
        console.info(`[FCM MOCK] Would send: title="${title}" body="${body}" token=${fcmToken.slice(0, 10)}... data=${JSON.stringify(data ?? {})}`);
        return;
    }
    await firebase_admin_1.default.messaging().send({
        token: fcmToken,
        notification: { title, body },
        data,
    });
}
