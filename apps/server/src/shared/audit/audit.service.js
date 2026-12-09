"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.log = log;
function log(actorId, societyId, action, targetId, targetCollection, metadata) {
    try {
        const actId = actorId ? actorId.toString() : '';
        const socId = societyId ? societyId.toString() : '';
        const tgtId = targetId ? targetId.toString() : 'none';
        console.info(`[AUDIT] action="${action}" actor="${actId}" society="${socId}" target="${targetCollection || 'item'}:${tgtId}"`);
    }
    catch (err) {
        console.error('[AUDIT] Failed to log audit event:', err);
    }
}
