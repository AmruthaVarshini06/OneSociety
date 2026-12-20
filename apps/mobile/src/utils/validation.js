import i18next, { translateIfKnown, translateServerMessage } from '../i18n';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_REGEX = /^\+?[0-9]{10,15}$/;
export const FLAT_CODE_REGEX = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
export const USERNAME_REGEX = /^[A-Za-z0-9._-]{3,50}$/;
export const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_YYYY_MM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function tLabel(label) {
    return translateIfKnown(label, i18next.t(label));
}

export function cleanPhone(value) {
    return String(value || '').trim().replace(/[\s()-]/g, '');
}

export function validateEmailField(value, { required = true, label = 'Email' } = {}) {
    const trimmed = String(value || '').trim().toLowerCase();
    const fieldLabel = tLabel(label);
    if (!trimmed) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    if (!EMAIL_REGEX.test(trimmed) || trimmed.length > 255) {
        return i18next.t('Please enter a valid email address.');
    }
    return '';
}

export function validatePhoneField(value, { required = true, label = 'Phone number' } = {}) {
    const cleaned = cleanPhone(value);
    const fieldLabel = tLabel(label);
    if (!cleaned) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    if (!PHONE_REGEX.test(cleaned)) {
        return i18next.t('Please enter a valid phone number (10 to 15 digits).');
    }
    return '';
}

export function validatePasswordStrength(value, { minLength = 8, requireComplexity = true, label = 'Password' } = {}) {
    const pwd = String(value || '');
    const fieldLabel = tLabel(label);
    if (!pwd.trim()) {
        return i18next.t('{{label}} is required.', { label: fieldLabel });
    }
    if (pwd.length < minLength) {
        return i18next.t('{{label}} must be at least {{min}} characters.', { label: fieldLabel, min: minLength });
    }
    if (
        requireComplexity &&
        (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/[0-9]/.test(pwd) || !/[^A-Za-z0-9]/.test(pwd))
    ) {
        return i18next.t('{{label}} must include uppercase, lowercase, number, and special character.', { label: fieldLabel });
    }
    return '';
}

export function validateFlatCodeField(value, { required = true, label = 'Flat number' } = {}) {
    const trimmed = String(value || '').trim().replace(/\s+/g, '');
    const fieldLabel = tLabel(label);
    if (!trimmed) {
        return required ? i18next.t('{{label}} is required (e.g. A-102).', { label: fieldLabel }) : '';
    }
    if (!FLAT_CODE_REGEX.test(trimmed)) {
        return i18next.t('Use letters, numbers, and hyphens only (e.g. A-102).');
    }
    return '';
}

export function validatePositiveNumberField(value, { required = true, label = 'Amount', min = 0.01, max = 10000000 } = {}) {
    const raw = String(value ?? '').trim();
    const fieldLabel = tLabel(label);
    if (!raw) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
        return i18next.t('{{label}} must be a valid number.', { label: fieldLabel });
    }
    if (num < min) {
        return i18next.t('{{label}} must be at least {{min}}.', { label: fieldLabel, min });
    }
    if (num > max) {
        return i18next.t('{{label}} cannot exceed {{max}}.', { label: fieldLabel, max });
    }
    return '';
}

export function validateIntegerRangeField(value, { required = true, label = 'Value', min = 1, max = 100000 } = {}) {
    const raw = String(value ?? '').trim();
    const fieldLabel = tLabel(label);
    if (!raw) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    const num = Number(raw);
    if (!Number.isInteger(num)) {
        return i18next.t('{{label}} must be a whole number.', { label: fieldLabel });
    }
    if (num < min || num > max) {
        return i18next.t('{{label}} must be between {{min}} and {{max}}.', { label: fieldLabel, min, max });
    }
    return '';
}

export function validateTextField(value, { required = true, label = 'Field', min = 1, max = 2000 } = {}) {
    const trimmed = String(value || '').trim();
    const fieldLabel = tLabel(label);
    if (!trimmed) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    if (trimmed.length < min) {
        return i18next.t('{{label}} must be at least {{min}} characters.', { label: fieldLabel, min });
    }
    if (trimmed.length > max) {
        return i18next.t('{{label}} must be at most {{max}} characters.', { label: fieldLabel, max });
    }
    return '';
}

export function validateDateStringField(value, { required = true, label = 'Date', disallowPast = false } = {}) {
    const trimmed = String(value || '').trim();
    const fieldLabel = tLabel(label);
    if (!trimmed) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    if (!DATE_YYYY_MM_DD_REGEX.test(trimmed)) {
        return i18next.t('{{label}} must be in YYYY-MM-DD format.', { label: fieldLabel });
    }
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
        return i18next.t('{{label}} is not a valid calendar date.', { label: fieldLabel });
    }
    if (disallowPast) {
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (trimmed < todayStr) {
            return i18next.t('{{label}} cannot be in the past.', { label: fieldLabel });
        }
    }
    return '';
}

export function validateTimeStringField(value, { required = true, label = 'Time' } = {}) {
    const trimmed = String(value || '').trim();
    const fieldLabel = tLabel(label);
    if (!trimmed) {
        return required ? i18next.t('{{label}} is required.', { label: fieldLabel }) : '';
    }
    if (!TIME_HH_MM_REGEX.test(trimmed)) {
        return i18next.t('{{label}} must be in 24-hour HH:MM format (e.g. 09:30).', { label: fieldLabel });
    }
    return '';
}

export function extractApiError(err, fallback = 'Request failed. Please check your inputs.') {
    const data = err?.response?.data;
    const fieldErrors = {};
    if (Array.isArray(data?.errors)) {
        for (const item of data.errors) {
            const key = item?.field || item?.path;
            if (key && item?.message && !fieldErrors[key]) {
                fieldErrors[key] = item.message;
            }
        }
    }
    const firstFieldMsg = Object.values(fieldErrors)[0];
    const rawMessage =
        firstFieldMsg ||
        (typeof data?.error === 'string' && data.error) ||
        (typeof data?.message === 'string' && data.message !== 'Validation error' ? data.message : '') ||
        err?.message ||
        '';
    const message = rawMessage
        ? translateServerMessage(rawMessage, fallback)
        : translateIfKnown(fallback, i18next.t(fallback));
    return {
        status: err?.response?.status,
        message,
        fieldErrors,
    };
}
