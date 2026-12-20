import { Platform } from 'react-native';
import i18next from '../i18n';

let scriptPromise = null;

export function loadRazorpayScript() {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
        return Promise.resolve(false);
    }
    if (window.Razorpay) {
        return Promise.resolve(true);
    }
    if (scriptPromise) {
        return scriptPromise;
    }
    scriptPromise = new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.async = true;
        script.onload = () => resolve(true);
        script.onerror = () => {
            scriptPromise = null;
            resolve(false);
        };
        document.body.appendChild(script);
    });
    return scriptPromise;
}

export async function openRazorpayCheckout({
    keyId,
    orderId,
    amountPaise,
    currency = 'INR',
    name = 'OneSociety',
    description,
}) {
    const resolvedDescription = description || i18next.t('Maintenance Payment');
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
        throw new Error(i18next.t('Could not load Razorpay Checkout SDK.'));
    }
    return new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
            key: keyId,
            amount: amountPaise,
            currency,
            name,
            description: resolvedDescription,
            order_id: orderId,
            theme: { color: '#1E3A8A' },
            handler: (response) => {
                resolve({
                    razorpayOrderId: response.razorpay_order_id || orderId,
                    razorpayPaymentId: response.razorpay_payment_id,
                    razorpaySignature: response.razorpay_signature,
                });
            },
            modal: {
                ondismiss: () => {
                    reject(new Error(i18next.t('Payment cancelled by user.')));
                },
            },
        });
        rzp.on('payment.failed', (resp) => {
            reject(new Error(resp?.error?.description || i18next.t('Payment failed in Razorpay.')));
        });
        rzp.open();
    });
}
