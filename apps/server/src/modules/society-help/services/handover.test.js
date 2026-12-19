"use strict";

jest.mock('../../../config/supabase', () => ({
    query: jest.fn(),
}));
jest.mock('../../../shared/notifications/notification.service', () => ({
    sendNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }),
}));
jest.mock('../../../shared/audit/audit.service', () => ({
    log: jest.fn(),
}));
jest.mock('../../../config/socket', () => ({
    io: {
        to: jest.fn().mockReturnValue({ emit: jest.fn() }),
    },
}));

const supabase = require('../../../config/supabase');
const notificationService = require('../../../shared/notifications/notification.service');
const socketConfig = require('../../../config/socket');
const manualVisitorService = require('./manual-visitor.service');

describe('Guard Shift Handover Delivery', () => {
    const societyId = '11111111-1111-1111-1111-111111111111';
    const guard1Id = '22222222-2222-2222-2222-222222222222';
    const guard2Id = '33333333-3333-3333-3333-333333333333';
    const handoverId = '44444444-4444-4444-4444-444444444444';

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('persists handover and notifies the targeted incoming guard', async () => {
        const createdAt = new Date('2026-12-17T05:00:00.000Z');
        supabase.query
            .mockResolvedValueOnce({ rows: [] }) // CREATE TABLE IF NOT EXISTS
            .mockResolvedValueOnce({ rows: [{ username: 'guard.gate1', full_name: 'Ramu Guard' }] })
            .mockResolvedValueOnce({ rows: [{ id: guard2Id, username: 'guard.gate2', full_name: 'Shyam Guard' }] })
            .mockResolvedValueOnce({ rows: [{ count: '2' }] })
            .mockResolvedValueOnce({ rows: [{ count: '1' }] })
            .mockResolvedValueOnce({
                rows: [{
                    id: handoverId,
                    society_id: societyId,
                    from_guard_id: guard1Id,
                    from_guard_name: 'Ramu Guard',
                    to_guard_id: guard2Id,
                    to_guard_name: 'Shyam Guard',
                    notes: 'Gate 1 keys on desk. Parcel for A-102 pending.',
                    active_inside_count: 3,
                    is_read: false,
                    read_at: null,
                    acknowledged_by_guard_id: null,
                    created_at: createdAt,
                }],
            });

        const handover = await manualVisitorService.recordShiftHandover(societyId, guard1Id, {
            notes: 'Gate 1 keys on desk. Parcel for A-102 pending.',
            toGuardId: guard2Id,
        });

        expect(handover.id).toBe(handoverId);
        expect(handover.toGuardId).toBe(guard2Id);
        expect(handover.activeInsideCount).toBe(3);
        expect(notificationService.sendNotification).toHaveBeenCalledWith(
            guard2Id,
            'Shift Handover from Ramu Guard',
            expect.stringContaining('Gate 1 keys on desk.'),
            'SHIFT_HANDOVER',
            handoverId,
            expect.objectContaining({
                handoverId,
                fromGuardId: guard1Id,
                toGuardId: guard2Id,
            })
        );
        expect(socketConfig.io.to).toHaveBeenCalledWith(`user:${guard2Id}`);
    });

    it('returns incoming handover messages for the recipient guard inbox and marks read', async () => {
        supabase.query
            .mockResolvedValueOnce({
                rows: [{
                    id: handoverId,
                    society_id: societyId,
                    from_guard_id: guard1Id,
                    from_guard_name: 'Ramu Guard',
                    to_guard_id: guard2Id,
                    to_guard_name: 'Shyam Guard',
                    notes: 'Gate 1 keys on desk.',
                    active_inside_count: 3,
                    is_read: false,
                    read_at: null,
                    acknowledged_by_guard_id: null,
                    created_at: new Date('2026-12-17T05:00:00.000Z'),
                }],
            })
            .mockResolvedValueOnce({ rows: [] });

        const data = await manualVisitorService.getShiftHandovers(societyId, guard2Id, 'guard');
        expect(data.unreadCount).toBe(1);
        expect(data.inbox).toHaveLength(1);
        expect(data.inbox[0].notes).toBe('Gate 1 keys on desk.');

        supabase.query.mockResolvedValueOnce({
            rows: [{
                id: handoverId,
                society_id: societyId,
                from_guard_id: guard1Id,
                from_guard_name: 'Ramu Guard',
                to_guard_id: guard2Id,
                to_guard_name: 'Shyam Guard',
                notes: 'Gate 1 keys on desk.',
                active_inside_count: 3,
                is_read: true,
                read_at: new Date('2026-12-17T05:05:00.000Z'),
                acknowledged_by_guard_id: guard2Id,
                created_at: new Date('2026-12-17T05:00:00.000Z'),
            }],
        });

        const readResult = await manualVisitorService.markShiftHandoverRead(handoverId, societyId, guard2Id);
        expect(readResult.isRead).toBe(true);
        expect(readResult.acknowledgedByGuardId).toBe(guard2Id);
    });
});
