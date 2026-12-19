"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
<<<<<<< Updated upstream
exports.ROLES = void 0;
=======
exports.WORKER_ROLES = exports.EXTERNAL_PROVIDER_ROLES = exports.ROLES = void 0;
exports.WORKER_ROLES = [
    'plumber',
    'electrician',
    'security',
    'housekeeping',
    'other',
];
>>>>>>> Stashed changes
exports.ROLES = [
    'resident',
    'secondary_member',
    'president',
    'guard',
    'supplier',
    'provider_internal',
    'provider_external',
    'delivery_partner',
    ...exports.WORKER_ROLES,
];
<<<<<<< Updated upstream
=======
exports.EXTERNAL_PROVIDER_ROLES = [
    'provider_external',
    'maid_external',
    'tutor_external',
];
exports.isExternalProviderRole = (role) => exports.EXTERNAL_PROVIDER_ROLES.includes(role);
exports.isWorkerRole = (role) => exports.WORKER_ROLES.includes(role);
>>>>>>> Stashed changes
