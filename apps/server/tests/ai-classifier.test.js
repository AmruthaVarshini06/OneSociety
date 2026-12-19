const { classifyComplaint, evaluateClassifier } = require('../src/modules/complaints/ai/complaint-classifier');
const evalSet = require('./data/r3-complaint-eval-60.json');

describe('R3 AI Complaint Classifier & 60-Sample Evaluation', () => {
    test('dataset has exactly 60 manually labelled complaints (12 per category)', () => {
        expect(evalSet).toHaveLength(60);
        const counts = evalSet.reduce((acc, item) => {
            acc[item.expectedCategory] = (acc[item.expectedCategory] || 0) + 1;
            return acc;
        }, {});
        expect(counts).toEqual({
            Plumbing: 12,
            Electrical: 12,
            Security: 12,
            Housekeeping: 12,
            Other: 12,
        });
    });

    test('classifies example plumbing & electrical complaints correctly with confidence & severity', () => {
        const plumb = classifyComplaint({
            title: 'Pipe leak',
            description: 'My kitchen water pipe is leaking continuously.',
        });
        expect(plumb.category).toBe('Plumbing');
        expect(plumb.workerRole).toBe('plumber');
        expect(plumb.confidence).toBeGreaterThan(0.5);
        expect(plumb.severity).toBeGreaterThanOrEqual(3);

        const elec = classifyComplaint({
            title: 'Short circuit',
            description: 'There is a short circuit problem in my bedroom switchboard.',
        });
        expect(elec.category).toBe('Electrical');
        expect(elec.workerRole).toBe('electrician');
        expect(elec.confidence).toBeGreaterThan(0.5);
        expect(elec.severity).toBe(5);
        expect(elec.priority).toBe('CRITICAL');
    });

    test('achieves >= 85% accuracy on the 60-sample R3 complaint evaluation set', () => {
        const report = evaluateClassifier(evalSet);
        console.info(`[AI EVAL] Accuracy: ${report.accuracyPercent}% (${report.correctPredictions}/${report.totalSamples})`);
        if (report.misclassified.length > 0) {
            console.info('[AI EVAL] Misclassified:', report.misclassified.map((m) => `#${m.id}: exp=${m.expectedCategory} pred=${m.predictedCategory} (${m.title})`));
        }
        expect(report.totalSamples).toBe(60);
        expect(report.accuracyPercent).toBeGreaterThanOrEqual(85);
        expect(report.meetsR3Target).toBe(true);
    });
});
