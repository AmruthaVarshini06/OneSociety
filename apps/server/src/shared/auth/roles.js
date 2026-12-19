"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXTERNAL_PROVIDER_ROLES = exports.ROLES = void 0;
exports.ROLES = [
    'resident',
    'secondary_member',
    'president',
    'guard',
    'supplier',
    'provider_internal',
    'provider_external',
    'maid_external',
    'tutor_external',
    'delivery_partner',
];
exports.EXTERNAL_PROVIDER_ROLES = [
    'provider_external',
    'maid_external',
    'tutor_external',
];
exports.isExternalProviderRole = (role) => exports.EXTERNAL_PROVIDER_ROLES.includes(role);
