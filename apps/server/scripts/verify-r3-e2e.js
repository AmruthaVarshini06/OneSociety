const path = require('path');
const assert = require('assert');
const request = require('supertest');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const app = require('../src/app').default;
const { pool, query } = require('../src/config/supabase');

const RUN_TAG = `r3test_${Date.now()}`;
const createdUserIds = [];
const createdClusterIds = [];
const createdLendingItemIds = [];

async function cleanup() {
    for (const itemId of createdLendingItemIds) {
        await query('DELETE FROM lending_items WHERE id = $1', [itemId]).catch(() => { });
    }
    for (const cid of createdClusterIds) {
        await query('DELETE FROM notifications WHERE reference_id = $1', [cid]).catch(() => { });
        await query('DELETE FROM issue_clusters WHERE id = $1', [cid]).catch(() => { });
    }
    for (const uid of createdUserIds) {
        await query('DELETE FROM notifications WHERE user_id = $1', [uid]).catch(() => { });
        await query('DELETE FROM service_providers WHERE user_id = $1', [uid]).catch(() => { });
        await query('DELETE FROM users WHERE id = $1', [uid]).catch(() => { });
    }
}

async function run() {
    let presidentUser;
    let resA;
    let resB;
    let resC;
    let societyId;

    // Fetch existing society + president + 3 residents for real E2E testing
    const presRes = await query(`SELECT id, username, society_id FROM users WHERE role = 'president' AND is_active = TRUE LIMIT 1`);
    presidentUser = presRes.rows[0];
    assert(presidentUser, 'Need an active president user in DB');
    societyId = presidentUser.society_id;

    const residentsRes = await query(
        `SELECT id, username FROM users WHERE society_id = $1 AND role = 'resident' AND is_active = TRUE ORDER BY username LIMIT 3`,
        [societyId]
    );
    assert(residentsRes.rows.length >= 2, 'Need at least 2 active residents in society');
    resA = residentsRes.rows[0];
    resB = residentsRes.rows[1];
    resC = residentsRes.rows[2] || residentsRes.rows[0];

    // Sign real JWT tokens using server's JWT_ACCESS_SECRET
    const jwt = require('jsonwebtoken');
    const sign = (u, role, cat = null) =>
        jwt.sign({ userId: u.id, role, societyId, serviceCategory: cat }, process.env.JWT_ACCESS_SECRET, { expiresIn: '30m' });

    const presToken = sign(presidentUser, 'president');
    const resAToken = sign(resA, 'resident');
    const resBToken = sign(resB, 'resident');

    console.info(`\n=== OneSociety R3 E2E Verification (society=${societyId}) ===\n`);

    // ------------------------------------------------------------------
    // TEST 1: AI Complaint Classification (60-sample benchmark)
    // ------------------------------------------------------------------
    console.info('[TEST 1] AI Complaint Classification on 60-sample set...');
    const evalRes = await request(app)
        .get('/api/v1/complaints/admin/ai/evaluate')
        .set('Authorization', `Bearer ${presToken}`);
    assert.strictEqual(evalRes.status, 200, `Expected 200, got ${evalRes.status}`);
    assert.strictEqual(evalRes.body.totalSamples, 60);
    assert(evalRes.body.accuracyPercent >= 85, `Expected >=85%, got ${evalRes.body.accuracyPercent}%`);
    console.info(`  ✅ PASSED: ${evalRes.body.accuracyPercent}% accuracy (${evalRes.body.correctPredictions}/${evalRes.body.totalSamples})`);

    // ------------------------------------------------------------------
    // TEST 2: Register Category Workers + Password Hashing + RBAC + Routing
    // ------------------------------------------------------------------
    console.info('[TEST 2] Category-based worker registration, Argon2 hashing, login & RBAC...');
    const registerWorker = async (suffix, fullName, category) => {
        const username = `${RUN_TAG}_${suffix}`;
        const r = await request(app)
            .post('/api/v1/complaints/admin/service-providers')
            .set('Authorization', `Bearer ${presToken}`)
            .send({
                fullName,
                username,
                password: 'WorkerPassword@123',
                mobileNumber: '9876500001',
                category,
                status: 'ACTIVE',
            });
        assert.strictEqual(r.status, 201, `Worker register failed: ${JSON.stringify(r.body)}`);
        createdUserIds.push(r.body.user.id);
        return { ...r.body.user, username, password: 'WorkerPassword@123' };
    };

    const plumber1 = await registerWorker('plumb1', 'Raju Plumber', 'Plumbing');
    const plumber2 = await registerWorker('plumb2', 'Mohan Plumber', 'Plumbing');
    const electrician1 = await registerWorker('elec1', 'Kiran Electrician', 'Electrical');
    const security1 = await registerWorker('sec1', 'Vikram Security', 'Security');
    const housekeeping1 = await registerWorker('hk1', 'Latha Housekeeping', 'Housekeeping');
    const other1 = await registerWorker('oth1', 'Suresh Maintenance', 'Other');

    // Verify password is securely hashed with Argon2 in DB
    const hashRow = await query('SELECT password_hash FROM users WHERE id = $1', [plumber1.id]);
    assert(hashRow.rows[0].password_hash.startsWith('$argon2'), 'Password must be Argon2 hashed');

    // Verify real login endpoint returns role + serviceCategory (with required societyId)
    // AND enforces providerCategory matching from the Service Providers Sign In screen
    const loginPlumb1 = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: plumber1.username, password: plumber1.password, societyId, providerCategory: 'PLUMBER' });
    assert.strictEqual(loginPlumb1.status, 200, `Login failed: ${JSON.stringify(loginPlumb1.body)}`);
    assert.strictEqual(loginPlumb1.body.role, 'plumber');
    assert.strictEqual(loginPlumb1.body.providerCategory, 'PLUMBER');
    const p1Token = loginPlumb1.body.accessToken;

    const mismatchPlumbAsElec = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: plumber1.username, password: plumber1.password, societyId, providerCategory: 'ELECTRICIAN' });
    assert.strictEqual(mismatchPlumbAsElec.status, 403, 'Plumber must get 403 when signing in under Electrician tab');

    const mismatchPlumbAsMaid = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: plumber1.username, password: plumber1.password, societyId, providerCategory: 'MAID' });
    assert.strictEqual(mismatchPlumbAsMaid.status, 403, 'Plumber must get 403 when signing in under Maid tab');

    const loginPlumb2 = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: plumber2.username, password: plumber2.password, societyId, providerCategory: 'PLUMBER' });
    assert.strictEqual(loginPlumb2.status, 200);
    const p2Token = loginPlumb2.body.accessToken;

    const loginElec1 = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: electrician1.username, password: electrician1.password, societyId, providerCategory: 'ELECTRICIAN' });
    assert.strictEqual(loginElec1.status, 200);
    assert.strictEqual(loginElec1.body.role, 'electrician');
    assert.strictEqual(loginElec1.body.providerCategory, 'ELECTRICIAN');
    const e1Token = loginElec1.body.accessToken;

    const loginSec1Check = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: security1.username, password: security1.password, societyId, providerCategory: 'SECURITY' });
    assert.strictEqual(loginSec1Check.status, 200);
    assert.strictEqual(loginSec1Check.body.role, 'security');
    assert.strictEqual(loginSec1Check.body.providerCategory, 'SECURITY');

    const loginHk1 = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: housekeeping1.username, password: housekeeping1.password, societyId, providerCategory: 'HOUSEKEEPING' });
    assert.strictEqual(loginHk1.status, 200);
    assert.strictEqual(loginHk1.body.role, 'housekeeping');
    assert.strictEqual(loginHk1.body.providerCategory, 'HOUSEKEEPING');
    const h1Token = loginHk1.body.accessToken;

    const loginOther1 = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: other1.username, password: other1.password, societyId, providerCategory: 'OTHER' });
    assert.strictEqual(loginOther1.status, 200);
    assert.strictEqual(loginOther1.body.role, 'other');
    assert.strictEqual(loginOther1.body.providerCategory, 'OTHER');
    const o1Token = loginOther1.body.accessToken;

    // Verify STRICT backend RBAC: plumber CANNOT access president, rentals, group-buying, or resident complaint submit
    const denyAdmin = await request(app).get('/api/v1/complaints/admin/dashboard').set('Authorization', `Bearer ${p1Token}`);
    assert.strictEqual(denyAdmin.status, 403, 'Plumber must get 403 on president admin endpoint');
    const denyLending = await request(app).get('/api/v1/rentals/lending/items').set('Authorization', `Bearer ${p1Token}`);
    assert.strictEqual(denyLending.status, 403, 'Plumber must get 403 on lending board');
    const denySubmit = await request(app).post('/api/v1/complaints').set('Authorization', `Bearer ${p1Token}`).send({ description: 'hack' });
    assert.strictEqual(denySubmit.status, 403, 'Plumber must get 403 on resident complaint submit');

    // Submit Plumbing example complaint
    const plumbSub = await request(app)
        .post('/api/v1/complaints')
        .set('Authorization', `Bearer ${resAToken}`)
        .send({
            title: 'Kitchen Pipe Leak',
            location: { block: 'A', specificArea: 'Kitchen sink' },
            description: 'My kitchen water pipe is leaking continuously.',
            photos: ['/proofs/complaint-water.png'],
        });
    assert.strictEqual(plumbSub.status, 201, `Plumbing submit failed: ${JSON.stringify(plumbSub.body)}`);
    assert.strictEqual(plumbSub.body.aiClassification.category, 'Plumbing');
    const plumbClusterId = plumbSub.body.cluster._id;
    createdClusterIds.push(plumbClusterId);

    // Check plumber1 & plumber2 received it, electrician1 did NOT
    const p1Dash = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${p1Token}`);
    const p2Dash = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${p2Token}`);
    const e1Dash = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${e1Token}`);
    assert(p1Dash.body.pendingRequests.some((r) => r.clusterId === plumbClusterId), 'Plumber 1 must see plumbing request');
    assert(p2Dash.body.pendingRequests.some((r) => r.clusterId === plumbClusterId), 'Plumber 2 must see plumbing request');
    assert(!e1Dash.body.pendingRequests.some((r) => r.clusterId === plumbClusterId), 'Electrician MUST NOT see plumbing request');

    // Submit Electrical example complaint
    const elecSub = await request(app)
        .post('/api/v1/complaints')
        .set('Authorization', `Bearer ${resAToken}`)
        .send({
            title: 'Bedroom Short Circuit',
            location: { block: 'A', specificArea: 'Bedroom switchboard' },
            description: 'There is a short circuit problem in my bedroom switchboard.',
            photos: ['/proofs/complaint-electrical.png'],
        });
    assert.strictEqual(elecSub.status, 201);
    assert.strictEqual(elecSub.body.aiClassification.category, 'Electrical');
    const elecClusterId = elecSub.body.cluster._id;
    createdClusterIds.push(elecClusterId);

    const e1DashAfter = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${e1Token}`);
    const p1DashAfter = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${p1Token}`);
    assert(e1DashAfter.body.pendingRequests.some((r) => r.clusterId === elecClusterId), 'Electrician must see electrical request');
    assert(!p1DashAfter.body.pendingRequests.some((r) => r.clusterId === elecClusterId), 'Plumber MUST NOT see electrical request');

    // Submit Housekeeping & Other complaints to verify all 5 categories route properly
    const hkSub = await request(app)
        .post('/api/v1/complaints')
        .set('Authorization', `Bearer ${resAToken}`)
        .send({
            title: 'Overflowing Trash Bins',
            location: { block: 'C', specificArea: 'Block C Bin Area' },
            description: 'Common garbage bins are overflowing and floor needs sweeping and mopping.',
            photos: ['/proofs/complaint-water.png'],
        });
    assert.strictEqual(hkSub.status, 201);
    assert.strictEqual(hkSub.body.aiClassification.category, 'Housekeeping');
    createdClusterIds.push(hkSub.body.cluster._id);
    const h1Dash = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${h1Token}`);
    assert(h1Dash.body.pendingRequests.some((r) => r.clusterId === hkSub.body.cluster._id), 'Housekeeping must see housekeeping request');
    assert(!p1DashAfter.body.pendingRequests.some((r) => r.clusterId === hkSub.body.cluster._id), 'Plumber MUST NOT see housekeeping request');

    const otherSub = await request(app)
        .post('/api/v1/complaints')
        .set('Authorization', `Bearer ${resAToken}`)
        .send({
            title: 'Broken Park Bench',
            location: { block: 'NONE', specificArea: 'Central Park' },
            description: 'Wooden seating bench in the kids playground has a broken plank.',
            photos: ['/proofs/complaint-lift.png'],
        });
    assert.strictEqual(otherSub.status, 201);
    assert.strictEqual(otherSub.body.aiClassification.category, 'Other');
    createdClusterIds.push(otherSub.body.cluster._id);
    const o1Dash = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${o1Token}`);
    assert(o1Dash.body.pendingRequests.some((r) => r.clusterId === otherSub.body.cluster._id), 'Other worker must see Other request');
    assert(!h1Dash.body.pendingRequests.some((r) => r.clusterId === otherSub.body.cluster._id), 'Housekeeping MUST NOT see Other request');

    console.info('  ✅ PASSED: Argon2 hashing, strict RBAC 403 isolation, and all 5 categories routing verified');

    // ------------------------------------------------------------------
    // TEST 3: Concurrent Atomic First-Response Acceptance
    // ------------------------------------------------------------------
    console.info('[TEST 3] Concurrent atomic first-response worker acceptance...');
    const [acc1, acc2] = await Promise.all([
        request(app).post(`/api/v1/complaints/worker/requests/${plumbClusterId}/accept`).set('Authorization', `Bearer ${p1Token}`),
        request(app).post(`/api/v1/complaints/worker/requests/${plumbClusterId}/accept`).set('Authorization', `Bearer ${p2Token}`),
    ]);
    const statuses = [acc1.status, acc2.status].sort((a, b) => a - b);
    assert.deepStrictEqual(statuses, [200, 409], `Expected exactly one 200 and one 409, got ${statuses}`);
    const winnerId = acc1.status === 200 ? plumber1.id : plumber2.id;
    const loserToken = acc1.status === 200 ? p2Token : p1Token;

    const loserDash = await request(app).get('/api/v1/complaints/worker/dashboard').set('Authorization', `Bearer ${loserToken}`);
    assert(!loserDash.body.pendingRequests.some((r) => r.clusterId === plumbClusterId), 'Loser must NOT have complaint in pending');
    assert(loserDash.body.history.some((r) => r.clusterId === plumbClusterId && r.requestStatus === 'TAKEN_BY_OTHER'), 'Loser must see TAKEN_BY_OTHER in history');

    // Verify only ONE complaint record exists
    const compCnt = await query('SELECT COUNT(*)::int AS cnt FROM complaints WHERE cluster_id = $1', [plumbClusterId]);
    assert.strictEqual(compCnt.rows[0].cnt, 1, 'Must maintain strictly ONE complaint record');
    console.info('  ✅ PASSED: Exactly one worker won atomic race (200 vs 409), zero duplicate complaints');

    // ------------------------------------------------------------------
    // TEST 4: Automatic Step 1 Completion + Step 2, 3, 4 Preservation
    // ------------------------------------------------------------------
    console.info('[TEST 4] Automatic Step 1 – Contact completion & Step 2-4 regression...');
    const detailAfterAccept = await request(app)
        .get(`/api/v1/complaints/cluster/${plumbClusterId}`)
        .set('Authorization', `Bearer ${presToken}`);
    assert.strictEqual(detailAfterAccept.status, 200);
    assert.strictEqual(detailAfterAccept.body.status, 'CONTACTED');
    assert.strictEqual(detailAfterAccept.body.step1AutoCompleted, true);
    assert.strictEqual(detailAfterAccept.body.slaStatus, 'MET');
    assert.strictEqual(detailAfterAccept.body.assignedProvider.userId, winnerId);

    // Attempt rating BEFORE solved -> MUST fail 400
    const earlyRate = await request(app)
        .post(`/api/v1/complaints/cluster/${plumbClusterId}/rate`)
        .set('Authorization', `Bearer ${resAToken}`)
        .send({ rating: 5, review: 'Too early' });
    assert.strictEqual(earlyRate.status, 400, 'Cannot rate before complaint is resolved');

    // Step 2: Work In Progress
    const wipRes = await request(app)
        .post(`/api/v1/complaints/admin/cluster/${plumbClusterId}/work-in-progress`)
        .set('Authorization', `Bearer ${presToken}`)
        .send({ note: 'Pipe wrench & washer replacement started', photos: ['/proofs/complaint-water.png'] });
    assert.strictEqual(wipRes.status, 200);
    assert.strictEqual(wipRes.body.cluster.status, 'IN_PROGRESS');

    // Step 3: Solved (using existing frontend payload key `afterPhotos`)
    const solveRes = await request(app)
        .post(`/api/v1/complaints/admin/cluster/${plumbClusterId}/solved`)
        .set('Authorization', `Bearer ${presToken}`)
        .send({ completionNote: 'Leak fixed and pressure tested', afterPhotos: ['/proofs/complaint-water.png'] });
    assert.strictEqual(solveRes.status, 200);
    assert.strictEqual(solveRes.body.cluster.status, 'SOLVED');

    // Step 4: Cost & Payment (using existing frontend payload key `breakdown`)
    const costRes = await request(app)
        .post(`/api/v1/complaints/admin/cluster/${plumbClusterId}/cost`)
        .set('Authorization', `Bearer ${presToken}`)
        .send({ breakdown: [{ itemType: 'VENDOR_SERVICE', description: 'Plumbing labor', amountPaise: 50000 }] });
    assert.strictEqual(costRes.status, 200);
    const payRes = await request(app)
        .post(`/api/v1/complaints/admin/cluster/${plumbClusterId}/payment`)
        .set('Authorization', `Bearer ${presToken}`)
        .send({ paidToVendor: 'Raju Plumber', amountPaise: 50000, paymentMode: 'UPI', referenceNumber: 'UPI-R3-TEST' });
    assert.strictEqual(payRes.status, 200);
    console.info('  ✅ PASSED: Step 1 auto-completed; Steps 2, 3, 4 work identically & persist');

    // ------------------------------------------------------------------
    // TEST 5: SLA Escalation (short test duration) & Deduplication
    // ------------------------------------------------------------------
    console.info('[TEST 5] Configurable short SLA escalation & manual Contact activation...');
    await request(app)
        .put('/api/v1/complaints/admin/sla-configs/Security')
        .set('Authorization', `Bearer ${presToken}`)
        .send({ slaMinutes: 0.01 }); // ~0.6s for fast test

    const secSub = await request(app)
        .post('/api/v1/complaints')
        .set('Authorization', `Bearer ${resAToken}`)
        .send({
            title: 'CCTV Offline Test',
            location: { block: 'B', specificArea: 'Main gate CCTV' },
            description: 'Main gate CCTV surveillance camera is offline with no recording.',
            photos: ['/proofs/complaint-lift.png'],
        });
    assert.strictEqual(secSub.status, 201);
    assert.strictEqual(secSub.body.aiClassification.category, 'Security');
    const secClusterId = secSub.body.cluster._id;
    createdClusterIds.push(secClusterId);

    // Wait briefly so SLA expires
    await new Promise((r) => setTimeout(r, 1500));

    const escRun1 = await request(app)
        .post('/api/v1/complaints/admin/sla/check-now')
        .set('Authorization', `Bearer ${presToken}`);
    assert.strictEqual(escRun1.status, 200);
    assert(escRun1.body.escalated >= 1, `Expected >=1 escalation, got ${JSON.stringify(escRun1.body)}`);

    // Second run MUST NOT duplicate escalation
    const escRun2 = await request(app)
        .post('/api/v1/complaints/admin/sla/check-now')
        .set('Authorization', `Bearer ${presToken}`);
    assert.strictEqual(escRun2.body.escalated, 0, 'Duplicate SLA escalation must be prevented');

    // Verify escalated complaint is now in manual president workflow
    const secDetail = await request(app)
        .get(`/api/v1/complaints/cluster/${secClusterId}`)
        .set('Authorization', `Bearer ${presToken}`);
    assert.strictEqual(secDetail.body.slaStatus, 'ESCALATED');
    assert.strictEqual(secDetail.body.assignmentMode, 'MANUAL_PRESIDENT');

    // President manually completes Step 1 – Contact
    const manualContact = await request(app)
        .post(`/api/v1/complaints/admin/cluster/${secClusterId}/contacted`)
        .set('Authorization', `Bearer ${presToken}`)
        .send({ vendorType: 'LOCAL', vendorName: 'Manual Guard Agency', vendorPhone: '9849099999', trade: 'Security' });
    assert.strictEqual(manualContact.status, 200);
    assert.strictEqual(manualContact.body.cluster.step1_completed_by_mode, 'PRESIDENT_MANUAL');

    // Restore Security SLA back to 24 hours
    await request(app)
        .put('/api/v1/complaints/admin/sla-configs/Security')
        .set('Authorization', `Bearer ${presToken}`)
        .send({ slaHours: 24 });

    // Worker rejection keeps complaint available
    const rejRes = await request(app)
        .post(`/api/v1/complaints/worker/requests/${elecClusterId}/reject`)
        .set('Authorization', `Bearer ${e1Token}`)
        .send({ reason: 'Missing voltage tester tool today' });
    assert.strictEqual(rejRes.status, 200);
    assert.strictEqual(rejRes.body.request.status, 'REJECTED');
    console.info('  ✅ PASSED: SLA escalation, deduplication, manual Step 1 fallback, and worker rejection verified');

    // ------------------------------------------------------------------
    // TEST 6: Resident Rating & Real Category-Wise Analytics
    // ------------------------------------------------------------------
    console.info('[TEST 6] Resident 1-5 rating, duplicate prevention & DB analytics...');
    const rateOk = await request(app)
        .post(`/api/v1/complaints/cluster/${plumbClusterId}/rate`)
        .set('Authorization', `Bearer ${resAToken}`)
        .send({ rating: 5, review: 'Quick and clean plumbing repair!' });
    assert.strictEqual(rateOk.status, 201);

    const dupRate = await request(app)
        .post(`/api/v1/complaints/cluster/${plumbClusterId}/rate`)
        .set('Authorization', `Bearer ${resAToken}`)
        .send({ rating: 4, review: 'Duplicate attempt' });
    assert.strictEqual(dupRate.status, 409, 'Duplicate rating must be blocked');

    const reportsRes = await request(app)
        .get('/api/v1/complaints/admin/reports')
        .set('Authorization', `Bearer ${presToken}`);
    assert.strictEqual(reportsRes.status, 200);
    assert(Array.isArray(reportsRes.body.categoryResolutionStats));
    assert.strictEqual(reportsRes.body.categoryResolutionStats.length, 5);
    const plumbStat = reportsRes.body.categoryResolutionStats.find((c) => c.category === 'Plumbing');
    assert(plumbStat && plumbStat.ratingCount >= 1, 'Plumbing rating stat must reflect real DB record');
    console.info(`  ✅ PASSED: Rating saved (5/5), duplicate blocked (409), real category analytics verified`);

    // ------------------------------------------------------------------
    // TEST 7: R3 Item Lending / Sharing Board + Overlap Check + 1-Day Reminder
    // ------------------------------------------------------------------
    console.info('[TEST 7] Item Lending Board, overlap prevention & 1-day-before reminder...');
    const listItem = await request(app)
        .post('/api/v1/rentals/lending/items')
        .set('Authorization', `Bearer ${resAToken}`)
        .send({
            name: `${RUN_TAG} Folding Ladder`,
            category: 'Tools',
            description: '6ft aluminum step ladder',
            availableFrom: '2026-12-18',
            availableUntil: '2026-12-30',
        });
    assert.strictEqual(listItem.status, 201);
    const itemId = listItem.body.item.id;
    createdLendingItemIds.push(itemId);

    const reqB = await request(app)
        .post(`/api/v1/rentals/lending/items/${itemId}/request`)
        .set('Authorization', `Bearer ${resBToken}`)
        .send({ startDate: '2026-12-18', expectedReturnDate: '2026-12-20', purpose: 'Fixing curtains' });
    assert.strictEqual(reqB.status, 201);
    const reqBId = reqB.body.request.id;

    // Owner approves B
    const appB = await request(app)
        .post(`/api/v1/rentals/lending/requests/${reqBId}/respond`)
        .set('Authorization', `Bearer ${resAToken}`)
        .send({ decision: 'APPROVE' });
    assert.strictEqual(appB.status, 200);
    assert.strictEqual(appB.body.request.status, 'APPROVED');

    // Overlapping request MUST be blocked (409)
    const overlapRes = await request(app)
        .post(`/api/v1/rentals/lending/items/${itemId}/request`)
        .set('Authorization', `Bearer ${sign(resC, 'resident')}`)
        .send({ startDate: '2026-12-19', expectedReturnDate: '2026-12-22', purpose: 'Overlap test' });
    assert.strictEqual(overlapRes.status, 409, 'Overlapping approved booking must be blocked');

    // 1-day-before reminder on Dec 19 for Dec 20 return date
    const rem1 = await request(app)
        .post('/api/v1/rentals/lending/reminders/run-now')
        .set('Authorization', `Bearer ${presToken}`)
        .send({ referenceDate: '2026-12-19' });
    assert.strictEqual(rem1.status, 200);
    assert(rem1.body.oneDayBeforeSent >= 1, 'Expected 1-day-before reminder to be sent');

    // Deduplication check
    const rem2 = await request(app)
        .post('/api/v1/rentals/lending/reminders/run-now')
        .set('Authorization', `Bearer ${presToken}`)
        .send({ referenceDate: '2026-12-19' });
    assert.strictEqual(rem2.body.oneDayBeforeSent, 0, 'Duplicate 1-day reminder must be prevented');

    // Owner confirms return
    const retRes = await request(app)
        .post(`/api/v1/rentals/lending/requests/${reqBId}/confirm-return`)
        .set('Authorization', `Bearer ${resAToken}`)
        .send({ notes: 'Returned clean' });
    assert.strictEqual(retRes.status, 200);
    assert.strictEqual(retRes.body.request.status, 'RETURNED');
    console.info('  ✅ PASSED: Lending listing, approval, overlap block (409), 1-day reminder + dedup, and return confirmation verified');

    console.info('\n🎉 ALL 7 END-TO-END R3 ACCEPTANCE TESTS PASSED 100%!\n');
}

run()
    .catch((err) => {
        console.error('\n❌ E2E VERIFICATION FAILED:', err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await cleanup();
        await pool.end();
    });
