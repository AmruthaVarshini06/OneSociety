"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendWhatsApp = sendWhatsApp;
exports.sendSms = sendSms;
function sendWhatsApp(phone, message) {
    console.info(`[WHATSAPP MOCK] To: ${phone} | ${message}`);
}
function sendSms(phone, message) {
    console.info(`[SMS MOCK] To: ${phone} | ${message}`);
}
