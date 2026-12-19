"use strict";

const { findSimilarClusters } = require('../src/modules/complaints/ai/similarity-matcher');
const { classifyComplaint } = require('../src/modules/complaints/ai/complaint-classifier');

describe('AI Complaint Classification & Related Similar Issue Filtering', () => {
    const sampleClusters = [
        {
            _id: 'b72e7954',
            clusterNumber: 'b72e7954',
            title: 'Lift 2 Jerking and Stopping between 2nd & 3rd Floor',
            category: 'Lift',
            aiCategory: 'Electrical',
            location: 'Block B Lift 2',
            specificArea: 'Block B Lift 2',
            description: 'Lift jerks and stops abruptly between floors',
            status: 'NEW',
            reportCount: 2,
        },
        {
            _id: '9ef0215d',
            clusterNumber: '9ef0215d',
            title: 'Overhead Tank Pipe Leakage near Block A Terrace',
            category: 'Water supply',
            aiCategory: 'Plumbing',
            location: 'Block A Terrace',
            specificArea: 'Block A Terrace',
            description: 'Water pipe leaking continuously near overhead tank',
            status: 'IN_PROGRESS',
            reportCount: 3,
        },
        {
            _id: '68edb87c',
            clusterNumber: '68edb87c',
            title: 'Block A Service Lift Door Sensor Delay',
            category: 'Lift',
            aiCategory: 'Electrical',
            location: 'Block A Service Lift',
            specificArea: 'Block A Service Lift',
            description: 'Lift door sensor delays closing',
            status: 'NEW',
            reportCount: 1,
        },
        {
            _id: 'c1111111',
            clusterNumber: 'c1111111',
            title: 'Corridor LED Light Flickering',
            category: 'Electricity in common areas',
            aiCategory: 'Electrical',
            location: 'Block B 2nd Floor Corridor',
            specificArea: '2nd Floor Corridor',
            description: 'Corridor light flickering continuously',
            status: 'NEW',
            reportCount: 1,
        },
    ];

    it('classifies "corrider pipe leakage" as Plumbing with strong confidence', () => {
        const res = classifyComplaint({
            title: '2nd floor',
            description: 'corrider pipe leakage',
            location: 'B',
        });
        expect(res.category).toBe('Plumbing');
        expect(res.workerRole).toBe('plumber');
        expect(res.confidence).toBeGreaterThan(0.7);
    });

    it('returns ONLY related plumbing issues for "corrider pipe leakage" (no Lift or Light issues)', () => {
        const matches = findSimilarClusters(
            'Plumbing',
            'B',
            '2nd floor',
            'corrider pipe leakage',
            sampleClusters
        );
        expect(matches).toHaveLength(1);
        expect(matches[0].cluster._id).toBe('9ef0215d');
        expect(matches[0].matchReason).toContain('Plumbing');
        expect(matches[0].matchReason).toContain('pipe');
        expect(matches[0].matchReason).toContain('leak');
        expect(matches[0].similarityScore).toBeGreaterThanOrEqual(0.5);
    });

    it('does not mix corridor light issues into Lift complaints even though both normalize to Electrical', () => {
        const matches = findSimilarClusters(
            'Electrical',
            'B',
            'Lift 2',
            'Lift is jerking and stopping suddenly',
            sampleClusters
        );
        expect(matches.map((m) => m.cluster._id)).toContain('b72e7954');
        expect(matches.map((m) => m.cluster._id)).not.toContain('9ef0215d');
        expect(matches.map((m) => m.cluster._id)).not.toContain('c1111111');
    });

    it('returns empty array when no open cluster shares category and meaningful keywords', () => {
        const matches = findSimilarClusters(
            'Security',
            'A',
            'Main Gate',
            'CCTV camera offline near entrance',
            sampleClusters
        );
        expect(matches).toHaveLength(0);
    });
});
