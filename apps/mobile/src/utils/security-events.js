export const SECURITY_EVENT_TYPES = [
    'Gate & Access Duty',
    'Patrol Schedule',
    'Emergency Drill',
    'Visitor Management Briefing',
    'Shift Handover',
    'Incident Reporting Review',
    'Fire & Safety Inspection',
    'Security Residents Meeting',
];

const securityEventTypes = new Set(SECURITY_EVENT_TYPES.map((type) => type.toLowerCase()));

export function isSecurityEvent(eventType) {
    return securityEventTypes.has(String(eventType || '').trim().toLowerCase());
}

export function getSecurityEventType(eventType) {
    const normalized = String(eventType || '').trim().toLowerCase();
    return SECURITY_EVENT_TYPES.find((type) => type.toLowerCase() === normalized) || eventType;
}

export function isSecurityRelevantEvent(event) {
    return isSecurityEvent(event?.eventType) ||
        Number(event?.estimatedVisitors) > 0 ||
        Number(event?.expectedVehicles) > 0 ||
        Boolean(event?.guestPassCode);
}
