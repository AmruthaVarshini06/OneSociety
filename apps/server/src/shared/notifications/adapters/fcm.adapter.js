"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendFcmPush = sendFcmPush;
const firebase_1 = require("../../../config/firebase");
async function sendFcmPush(fcmToken, title, body, data) {
    await (0, firebase_1.sendPushNotification)(fcmToken, title, body, data);
}
