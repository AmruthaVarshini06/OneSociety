export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_REGEX = /^\+?[0-9]{10,15}$/;
export const FLAT_CODE_REGEX = /^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/;
export const USERNAME_REGEX = /^[A-Za-z0-9._-]{3,50}$/;
export const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_YYYY_MM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function cleanPhone(value) {
    return String(value || '').trim().replace(/[\s()-]/g, '');
}

export function validateEmailField(value, { required = true, label = 'Email' } = {}) {
    const trimmed = String(value || '').trim().toLowerCase();
    if (!trimmed) {
        return required ? `${label} is required.` : '';
    }
    if (!EMAIL_REGEX.test(trimmed) || trimmed.length > 255) {
        return 'Please enter a valid email address.';
    }
    return '';
}

export function validatePhoneField(value, { required = true, label = 'Phone number' } = {}) {
    const cleaned = cleanPhone(value);
    if (!cleaned) {
        return required ? `${label} is required.` : '';
    }
    if (!PHONE_REGEX.test(cleaned)) {
        return 'Please enter a valid phone number (10 to 15 digits).';
    }
    return '';
}

export function validatePasswordStrength(value, { minLength = 8, requireComplexity = true, label = 'Password' } = {}) {
    const pwd = String(value || '');
    if (!pwd.trim()) {
        return `${label} is required.`;
    }
    if (pwd.length < minLength) {
        return `${label} must be at least ${minLength} characters.`;
    }
    if (
        requireComplexity &&
        (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/[0-9]/.test(pwd) || !/[^A-Za-z0-9]/.test(pwd))
    ) {
        return `${label} must include uppercase, lowercase, number, and special character.`;
    }
    return '';
}

export function validateFlatCodeField(value, { required = true, label = 'Flat number' } = {}) {
    const trimmed = String(value || '').trim().replace(/\s+/g, '');
    if (!trimmed) {
        return required ? `${label} is required (e.g. A-102).` : '';
    }
    if (!FLAT_CODE_REGEX.test(trimmed)) {
        return 'Use letters, numbers, and hyphens only (e.g. A-102).';
    }
    return '';
}

export function validatePositiveNumberField(value, { required = true, label = 'Amount', min = 0.01, max = 10000000 } = {}) {
    const raw = String(value ?? '').trim();
    if (!raw) {
        return required ? `${label} is required.` : '';
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) {
        return `${label} must be a valid number.`;
    }
    if (num < min) {
        return `${label} must be at least ${min}.`;
    }
    if (num > max) {
        return `${label} cannot exceed ${max}.`;
    }
    return '';
}

export function validateIntegerRangeField(value, { required = true, label = 'Value', min = 1, max = 100000 } = {}) {
    const raw = String(value ?? '').trim();
    if (!raw) {
        return required ? `${label} is required.` : '';
    }
    const num = Number(raw);
    if (!Number.isInteger(num)) {
        return `${label} must be a whole number.`;
    }
    if (num < min || num > max) {
        return `${label} must be between ${min} and ${max}.`;
    }
    return '';
}

export function validateTextField(value, { required = true, label = 'Field', min = 1, max = 2000 } = {}) {
    const trimmed = String(value || '').trim();
    if (!trimmed) {
        return required ? `${label} is required.` : '';
    }
    if (trimmed.length < min) {
        return `${label} must be at least ${min} characters.`;
    }
    if (trimmed.length > max) {
        return `${label} must be at most ${max} characters.`;
    }
    return '';
}

export function validateDateStringField(value, { required = true, label = 'Date', disallowPast = false } = {}) {
    const trimmed = String(value || '').trim();
    if (!trimmed) {
        return required ? `${label} is required.` : '';
    }
    if (!DATE_YYYY_MM_DD_REGEX.test(trimmed)) {
        return `${label} must be in YYYY-MM-DD format.`;
    }
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
        return `${label} is not a valid calendar date.`;
    }
    if (disallowPast) {
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (trimmed < todayStr) {
            return `${label} cannot be in the past.`;
        }
    }
    return '';
}

export function validateTimeStringField(value, { required = true, label = 'Time' } = {}) {
    const trimmed = String(value || '').trim();
    if (!trimmed) {
        return required ? `${label} is required.` : '';
    }
    if (!TIME_HH_MM_REGEX.test(trimmed)) {
        return `${label} must be in 24-hour HH:MM format (e.g. 09:30).`;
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
    const message =
        firstFieldMsg ||
        (typeof data?.error === 'string' && data.error) ||
        (typeof data?.message === 'string' && data.message !== 'Validation error' ? data.message : '') ||
        err?.message ||
        fallback;
    return {
        status: err?.response?.status,
        message,
        fieldErrors,
    };
}
