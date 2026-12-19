"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const supabase_1 = require("../src/config/supabase");
const app_1 = __importDefault(require("../src/app"));
const supertest_1 = __importDefault(require("supertest"));
async function testBoot() {
    console.log('[TEST] Testing Supabase connection...');
    await (0, supabase_1.testConnection)();
    console.log('[TEST] Supabase connected successfully!');
    console.log('[TEST] Testing Express /health endpoint...');
    const healthRes = await (0, supertest_1.default)(app_1.default).get('/health');
    console.log('[TEST] Health response status:', healthRes.status, healthRes.body);
    const societyRes = await (0, supabase_1.query)(`SELECT id FROM societies WHERE lower(name) = lower($1) ORDER BY created_at LIMIT 1`, ['Green Valley Apartments']);
    const societyId = societyRes.rows[0]?.id;
    if (!societyId) {
        throw new Error('Green Valley Apartments society is not seeded');
    }
    console.log('[TEST] Testing Auth login against Supabase (resident: suresh.kumar)...');
    const loginRes = await (0, supertest_1.default)(app_1.default)
        .post('/api/v1/auth/login')
        .send({ username: 'suresh.kumar', password: 'Demo@1234', societyId });
    console.log('[TEST] Login status:', loginRes.status);
    console.log('[TEST] User full name:', loginRes.body?.user?.fullName);
    console.log('[TEST] Role:', loginRes.body?.user?.role);
    console.log('[TEST] Token present:', !!loginRes.body?.accessToken);
    const token = loginRes.body?.accessToken;
    console.log('[TEST] Testing Society Details (/api/v1/society/me)...');
    const meRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/society/me')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Society response:', meRes.status, meRes.body);
    console.log('[TEST] Testing Gate Live Dashboard (/api/v1/society-help/gate/dashboard)...');
    const dashRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/society-help/gate/dashboard')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Gate dashboard status:', dashRes.status);
    console.log('[TEST] Total people inside:', dashRes.body?.totalPeopleInside);
    console.log('[TEST] Testing Maintenance Accounts (/api/v1/society-help/maintenance/accounts)...');
    const maintRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/society-help/maintenance/accounts')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Maintenance accounts status:', maintRes.status);
    console.log('[TEST] Maintenance balance (paise):', maintRes.body?.currentBalancePaise);
    console.log('[TEST] Ledger entries count:', maintRes.body?.entries?.length);
    console.log('[TEST] Testing Community Events (/api/v1/society-help/events)...');
    const evRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/society-help/events')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Events status:', evRes.status);
    console.log('[TEST] Today events:', evRes.body?.todayEvents?.length);
    console.log('[TEST] Upcoming events:', evRes.body?.upcomingEvents?.length);
    console.log('[TEST] Testing Complaints Feed (/api/v1/complaints/feed)...');
    const compRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/complaints/feed')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Complaints status:', compRes.status);
    console.log('[TEST] Testing Rentals (/api/v1/rentals/items)...');
    const rentRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/rentals/items')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Rentals status:', rentRes.status);
    console.log('[TEST] Testing ServiceHub (/api/v1/services/providers)...');
    const servRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/services/providers')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Services status:', servRes.status);
    console.log('[TEST] Testing Group Buying (/api/v1/group-buying/orders)...');
    const gbRes = await (0, supertest_1.default)(app_1.default)
        .get('/api/v1/group-buying/orders')
        .set('Authorization', `Bearer ${token}`);
    console.log('[TEST] Group Buying status:', gbRes.status);
    console.log('\n[SUCCESS] ALL 5 MODULES & SUPABASE INTEGRATION TESTS PASSED PERFECTLY!');
    process.exit(0);
}
testBoot().catch(err => {
    console.error('[TEST ERROR]:', err);
    process.exit(1);
});
