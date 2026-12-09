"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TARGET_RESPONSE_HOURS = exports.SCOPE_VALUES = exports.DEFAULT_WEIGHTS = void 0;
exports.calculatePriority = calculatePriority;
exports.DEFAULT_WEIGHTS = {
    severityWeight: 0.40,
    countWeight: 0.25,
    scopeWeight: 0.15,
    waitingWeight: 0.10,
    reopenWeight: 0.10,
};
exports.SCOPE_VALUES = {
    FLAT_ROUTE: 0.2,
    FLOOR: 0.4,
    BLOCK: 0.7,
    SOCIETY: 1.0,
};
exports.TARGET_RESPONSE_HOURS = {
    CRITICAL: 4,
    HIGH: 24,
    MEDIUM: 72,
    LOW: 168,
};
function calculatePriority(input) {
    const weights = {
        ...exports.DEFAULT_WEIGHTS,
        ...(input.weights || {}),
    };
    const n = Math.max(1, input.reportCount);
    const severity = Math.max(1, Math.min(5, input.severity));
    const isSafetyOverride = input.isSafetyOverride === true || severity === 5;
    const severityScore = severity / 5;
    const countScore = Math.min(1, Math.log(1 + n) / Math.log(1 + 10));
    const scopeScore = exports.SCOPE_VALUES[input.scopeLevel] ?? 0.7;
    const waitingDays = Math.max(0, input.daysWaiting);
    const waitingScore = Math.min(1, waitingDays / 14);
    const reopenCount = Math.max(0, input.reopenCount);
    const reopenScore = Math.min(1, reopenCount * 0.5);
    const weightedSum = weights.severityWeight * severityScore +
        weights.countWeight * countScore +
        weights.scopeWeight * scopeScore +
        weights.waitingWeight * waitingScore +
        weights.reopenWeight * reopenScore;
    let score = Math.round(weightedSum * 100);
    score = Math.max(0, Math.min(100, score));
    if (isSafetyOverride) {
        score = 100;
    }
    let level;
    if (score >= 80 || isSafetyOverride) {
        level = 'CRITICAL';
    }
    else if (score >= 60) {
        level = 'HIGH';
    }
    else if (score >= 35) {
        level = 'MEDIUM';
    }
    else {
        level = 'LOW';
    }
    let reason;
    const daysText = waitingDays >= 1 ? `${Math.round(waitingDays)} days` : `${Math.max(1, Math.round(waitingDays * 24))} hours`;
    if (isSafetyOverride) {
        reason = `${input.issueTitle || input.category || 'Issue'}: Danger to life/safety (Immediate Safety Override).`;
    }
    else if (reopenCount > 0) {
        reason = `${input.issueTitle || input.category || 'Issue'}, reopened ${reopenCount} time${reopenCount > 1 ? 's' : ''}, reported by ${n} resident${n > 1 ? 's' : ''}.`;
    }
    else if (n > 1) {
        reason = `${input.issueTitle || input.category || 'Issue'}, reported by ${n} residents, waiting ${daysText}.`;
    }
    else {
        reason = `${input.issueTitle || input.category || 'Issue'} reported, waiting ${daysText}.`;
    }
    return {
        score,
        level,
        reason,
        isSafetyOverride,
        targetResponseHours: exports.TARGET_RESPONSE_HOURS[level],
        breakdown: {
            severityScore,
            countScore,
            scopeScore,
            waitingScore,
            reopenScore,
        },
    };
}
