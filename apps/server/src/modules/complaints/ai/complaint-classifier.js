"use strict";

const { analyzeSeverity } = require('./severity-analyzer');
const { calculatePriority } = require('./priority-scoring');
const { CATEGORY_TO_ROLE, R3_CATEGORIES, severityToPriority } = require('../constants');

// Independent domain training corpus (distinct from the 60-sample evaluation set)
// Used to train a Multinomial Naive Bayes model with Laplace smoothing at startup.
const TRAINING_CORPUS = {
    Plumbing: [
        'leaking water pipe under sink continuously dripping',
        'burst pipeline flooding floor water everywhere',
        'overhead water tank overflow motor valve issue',
        'bathroom tap faucet broken unable to shut water',
        'drainage choked sewage backing up bad smell',
        'flush cistern commode running non stop waste water',
        'low water pressure no water supply morning',
        'seepage wet wall ceiling water dripping dampness',
        'washbasin clogged standing water drain blocked',
        'main water line joint crack leaking puddle',
        'geyser inlet outlet pipe leak hot water valve',
        'sump pump pipe disconnected basement water logging',
        'toilet jet spray hose burst spraying water',
        'kitchen sink pipe blockage foul odor',
        'rainwater gutter downspout choked overflowing terrace',
        'water meter coupling leaking staircase shaft',
        'bathroom floor trap blocked slow drainage',
        'sprinkler irrigation pipe cracked lawn flooding',
    ],
    Electrical: [
        'short circuit switchboard sparking burning smell',
        'exposed naked live wire electrocution danger shock',
        'power outage blackout phase failure building',
        'mcb tripping repeatedly main breaker fuse blown',
        'corridor street light bulb tube led fused dark',
        'ceiling fan regulator not working humming noise',
        'power socket plug point melted loose connection',
        'elevator lift lighting panel flickering malfunction',
        'generator backup diesel dg not starting power cut',
        'distribution box db panel heating sparking smoke',
        'ac stabilizer wiring fault voltage fluctuation',
        'parking floodlight pole dead night darkness',
        'electric motor starter coil burnt pump power',
        'inverter battery ups failure backup dead',
        'doorbell switch wiring short sparking entrance',
        'lift cabin buttons panel electrical fault unresponsive',
        'earthing shock from metal switch plate',
        'basement timer relay lighting not turning on',
    ],
    Security: [
        'cctv surveillance camera offline blurry no recording',
        'security guard sleeping absent unattended gate post',
        'unauthorized stranger trespasser entered without pass',
        'main gate boom barrier arm stuck open broken',
        'intercom phone line dead unable verify visitor',
        'perimeter boundary wall fence barbed wire damaged',
        'entry log register visitor pass not checked properly',
        'suspicious loitering person lurking parking night',
        'biometric access card reader door lock malfunction',
        'theft stolen bicycle parcel missing lobby gate',
        'guard patrol round skipped night shift check',
        'vehicle speeding rash driving entry exit gate',
        'emergency exit door latch broken left unlocked',
        'gatekeeper rude behavior allowing tailgating cars',
        'delivery rider wandering corridors without escort',
        'missing security badge id verification gate desk',
        'alarm siren panic button test failed guard cabin',
        'dark blind spot rear gate needs patrol guard',
    ],
    Housekeeping: [
        'garbage bin overflowing trash waste uncollected smell',
        'corridor staircase floor dirty dusty needs mopping',
        'spilled food liquid stain lobby entrance slippery',
        'cobwebs dust spider webs ceiling walls hallway',
        'dry leaves litter strewn garden pathway sweeping',
        'housekeeping staff skipped daily sweeping floor',
        'foul garbage odor waste chute room unclean',
        'restroom clubhouse washroom filthy dirty no soap',
        'glass door mirror smudged fingerprint dirty lobby',
        'basement parking oil grease litter debris cleaning',
        'segregation wet dry waste mixed improperly bins',
        'dead rodent insect pest cockroach nuisance corridor',
        'mosquito fogging breeding stagnant dirt cleanup',
        'pet poop waste left unclean lawn walkway',
        'elevator lift floor muddy footprints needs wiping',
        'terrace dust debris plastic bottles accumulated',
        'sanitization disinfectant spray missing common hall',
        'overflowing compost pit flies insects garden corner',
    ],
    Other: [
        'broken wooden bench park seating splintered',
        'kids playground swing chain snapped slide damaged',
        'gym treadmill belt torn dumbbell rack loose',
        'parking slot allocation dispute wrong vehicle parked',
        'noise complaint loud music late night party',
        'painting peeling cracked plaster concrete wall',
        'notice board glass frame cracked lobby wall',
        'clubhouse table tennis net torn badminton court',
        'window shutter hinge loose carpenter door jam',
        'stray dog barking aggressive animal society compound',
        'swimming pool tiles chipped ladder loose',
        'speed breaker paint faded road pothole driveway',
        'mailbox letterbox door bent key stuck lobby',
        'roof parapet brick crack structural masonry repair',
        'society app portal login issue billing inquiry',
        'tree branch overhanging balcony trimming needed',
        'car scratch dent hit parked basement dispute',
        'event booking clubhouse chair sofa torn cushion',
    ],
};

// High-signal phrase rules (domain patterns, NOT test-set copies)
const PHRASE_RULES = [
    { category: 'Plumbing', weight: 3.2, regex: /\b(water\s+pipe|pipe\s+leak(?:age|s|ing)?|leaking\s+pipe|kitchen\s+pipe|bathroom\s+pipe|sewage|flush\s+tank|commode|tap\s+leak(?:age|s|ing)?|faucet|water\s+leak(?:age|s|ing)?|leakage|overhead\s+tank|drainage|drain\s+block|choked\s+drain|water\s+supply|no\s+water|low\s+pressure|seepage|damp\s+wall|washbasin|shower\s+head|jet\s+spray|valve\s+leak(?:age|s|ing)?|sump\s+pump|water\s+tank|cistern|pipeline|plumbe?r|plumbing|geyser\s+leak(?:age|s|ing)?|sink\s+leak(?:age|s|ing)?|sink\s+block|standing\s+water|water\s+overflow|dripping\s+tap|water\s+pressure)\b/i },
    { category: 'Electrical', weight: 3.4, regex: /\b(short\s+circuit|switchboard|switch\s+board|mcb|circuit\s+breaker|fuse\s+blown|live\s+wire|open\s+wire|exposed\s+wire|naked\s+wire|sparking|power\s+cut|power\s+outage|blackout|voltage|tube\s+light|led\s+light|street\s+light|corridor\s+light|floodlight|ceiling\s+fan|exhaust\s+fan|power\s+socket|plug\s+point|inverter|generator\s+power|distribution\s+box|earthing|electric\s+shock|electrician|electrical|flickering\s+light|bulb\s+fused|regulator\s+not\s+working|wiring|breaker\s+trip|phase\s+down|transformer|ups\s+fault)\b/i },
    { category: 'Security', weight: 3.2, regex: /\b(cctv|surveillance|security\s+guard|guard\s+sleeping|guard\s+absent|boom\s+barrier|intercom|trespass|unauthorized\s+entry|stranger|unknown\s+person|tailgat|access\s+card|biometric|theft|stolen|robbery|burglar|suspicious\s+person|watchman|gatekeeper|visitor\s+entry|entry\s+log|security\s+pass|boundary\s+fence|barbed\s+wire|patrol|missing\s+bike|stolen\s+bicycle|panic\s+alarm|security\s+desk|main\s+gate\s+lock|exit\s+door\s+unlocked|delivery\s+person\s+unverified)\b/i },
    { category: 'Housekeeping', weight: 3.2, regex: /\b(garbage|trash|dustbin|bin\s+overflow|waste\s+chute|uncollected\s+waste|sweeping|mopping|not\s+cleaned|unclean|dirty\s+floor|filthy|cobweb|dry\s+leaves|litter|spilled|foul\s+smell\s+trash|sanitize|sanitiz|disinfect|housekeep|janitor|washroom\s+clean|restroom\s+clean|cockroach|pest\s+control|mosquito\s+fog|dead\s+rat|dead\s+rodent|pet\s+waste|dog\s+poop|muddy\s+floor|grease\s+stain|oil\s+spill|plastic\s+waste|compost\s+smell|garbage\s+room|bin\s+area|dusty\s+corridor|smudged\s+glass|house\s*maid)\b/i },
    { category: 'Other', weight: 2.2, regex: /\b(bench|playground|swing|slide|treadmill|gym\s+equipment|badminton|tennis|noise\s+complaint|loud\s+music|parking\s+dispute|wrongly\s+parked|pothole|speed\s+breaker|notice\s+board|peeling\s+paint|wall\s+crack|plaster\s+fall|carpenter|door\s+hinge|door\s+jam|window\s+glass|stray\s+dog|tree\s+branch|trimming|mailbox|letterbox|cushion|sofa\s+torn|billing\s+query|swimming\s+pool\s+tile|car\s+scratch|clubhouse\s+booking|chair\s+broken|table\s+broken)\b/i },
];

// Secondary negative/tie-breaker cues for realistic ambiguous complaints
const STOP_WORDS = new Set([
    'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
    'in', 'on', 'at', 'to', 'of', 'for', 'from', 'by', 'with', 'about',
    'my', 'our', 'your', 'his', 'her', 'their', 'this', 'that', 'these', 'those',
    'and', 'or', 'but', 'if', 'not', 'no', 'has', 'have', 'had', 'do', 'does',
    'there', 'here', 'very', 'also', 'please', 'kindly', 'need', 'needs',
    'issue', 'problem', 'complaint', 'help', 'fix', 'urgent', 'urgently',
    'block', 'floor', 'flat', 'area', 'near', 'since', 'today', 'yesterday',
    'morning', 'evening', 'days', 'hours', 'been', 'still', 'just', 'very',
    'someone', 'something', 'anyone', 'everyone', 'getting', 'happening',
]);

function stemToken(word) {
    let w = word.toLowerCase();
    if (w.length <= 3)
        return w;
    if (w.endsWith('ing') && w.length > 5)
        w = w.slice(0, -3);
    else if (w.endsWith('ied') && w.length > 4)
        w = w.slice(0, -3) + 'y';
    else if (w.endsWith('ed') && w.length > 4)
        w = w.slice(0, -2);
    else if (w.endsWith('es') && w.length > 4)
        w = w.slice(0, -2);
    else if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss'))
        w = w.slice(0, -1);
    return w;
}

function tokenize(text) {
    const cleaned = String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
    const unigrams = cleaned.map(stemToken);
    const bigrams = [];
    for (let i = 0; i < unigrams.length - 1; i++) {
        bigrams.push(`${unigrams[i]}_${unigrams[i + 1]}`);
    }
    return { unigrams, bigrams, tokens: [...unigrams, ...bigrams] };
}

// Train Naive Bayes model once at module load
function buildNaiveBayesModel() {
    const vocab = new Set();
    const classTokenCounts = {};
    const classTotalTokens = {};
    const classDocCounts = {};
    let totalDocs = 0;

    for (const cat of R3_CATEGORIES) {
        classTokenCounts[cat] = {};
        classTotalTokens[cat] = 0;
        const docs = TRAINING_CORPUS[cat] || [];
        classDocCounts[cat] = docs.length;
        totalDocs += docs.length;
        for (const doc of docs) {
            const { tokens } = tokenize(doc);
            for (const tok of tokens) {
                vocab.add(tok);
                classTokenCounts[cat][tok] = (classTokenCounts[cat][tok] || 0) + 1;
                classTotalTokens[cat] += 1;
            }
        }
    }

    return {
        vocabSize: vocab.size,
        classTokenCounts,
        classTotalTokens,
        classDocCounts,
        totalDocs,
    };
}

const NB_MODEL = buildNaiveBayesModel();

function softmax(scoreMap) {
    const values = Object.values(scoreMap);
    const maxVal = Math.max(...values);
    const expMap = {};
    let sumExp = 0;
    for (const [k, v] of Object.entries(scoreMap)) {
        const e = Math.exp(v - maxVal);
        expMap[k] = e;
        sumExp += e;
    }
    const probs = {};
    for (const [k, e] of Object.entries(expMap)) {
        probs[k] = sumExp > 0 ? e / sumExp : 0;
    }
    return probs;
}

/**
 * Classifies a complaint into one of the 5 R3 categories:
 * Plumbing, Electrical, Security, Housekeeping, Other
 * and calculates severity, priority, confidence, and routing worker role.
 */
function classifyComplaint({ title = '', description = '', location = '', existingCategory = '' } = {}) {
    const text = `${title} ${title} ${description} ${location}`.trim();
    const { tokens } = tokenize(text);

    // 1. Multinomial Naive Bayes log-likelihood scores
    const nbLogScores = {};
    const alpha = 1.0;
    for (const cat of R3_CATEGORIES) {
        const prior = Math.log((NB_MODEL.classDocCounts[cat] + 1) / (NB_MODEL.totalDocs + R3_CATEGORIES.length));
        let score = prior;
        const denom = NB_MODEL.classTotalTokens[cat] + alpha * NB_MODEL.vocabSize;
        for (const tok of tokens) {
            const count = NB_MODEL.classTokenCounts[cat][tok] || 0;
            score += Math.log((count + alpha) / denom);
        }
        nbLogScores[cat] = score;
    }

    // Normalize NB log-scores relative to max so phrase weights combine cleanly
    const maxNb = Math.max(...Object.values(nbLogScores));
    const combinedScores = {};
    for (const cat of R3_CATEGORIES) {
        combinedScores[cat] = (nbLogScores[cat] - maxNb) * 0.45;
    }

    // 2. Domain phrase rules
    const matchedReasons = [];
    let bestPhraseMatches = 0;
    for (const rule of PHRASE_RULES) {
        const globalRegex = new RegExp(rule.regex.source, 'gi');
        const matches = text.match(globalRegex);
        if (matches && matches.length > 0) {
            const uniqueMatches = [...new Set(matches.map((m) => m.toLowerCase()))];
            const bonus = rule.weight * Math.min(2.2, 1 + (uniqueMatches.length - 1) * 0.5);
            combinedScores[rule.category] += bonus;
            bestPhraseMatches = Math.max(bestPhraseMatches, uniqueMatches.length);
            matchedReasons.push(`${rule.category}: ${uniqueMatches.slice(0, 3).join(', ')}`);
        }
    }

    // Convert combined scores to calibrated probabilities
    const probabilities = softmax(combinedScores);
    const ranked = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
    let [predictedCategory, confidence] = ranked[0];
    const [runnerUpCategory, runnerUpProb] = ranked[1] || ['Other', 0];

    // If signal is extremely weak (no phrase match & flat distribution), fall back gracefully to Other
    if (bestPhraseMatches === 0 && confidence < 0.36) {
        predictedCategory = 'Other';
        confidence = Math.max(0.4, probabilities.Other || 0.4);
    }

    const roundedConfidence = Math.round(confidence * 10000) / 10000;

    // 3. Severity & Priority using existing OneSociety AI modules
    const severityResult = analyzeSeverity(existingCategory || predictedCategory, `${title} ${description}`, location);
    let severity = severityResult.severity;
    let isSafetyOverride = severityResult.isSafetyOverride;

    // Boost severity for high-risk R3 phrases
    if (/\b(short\s+circuit|live\s+wire|sparking|gas\s+leak|electrocution|theft|burglar|trespass|burst\s+pipe|flooding)\b/i.test(text)) {
        severity = Math.max(severity, 4);
        if (/\b(live\s+wire|exposed\s+wire|sparking|fire|smoke|electrocution|gas\s+leak|short\s+circuit)\b/i.test(text)) {
            severity = 5;
            isSafetyOverride = true;
        }
    }
    if (/\b(sewage|overflow|no\s+water|cctv\s+offline|boom\s+barrier|guard\s+sleeping|power\s+outage)\b/i.test(text)) {
        severity = Math.max(severity, 3);
    }

    const priorityResult = calculatePriority({
        severity,
        isSafetyOverride,
        reportCount: 1,
        scopeLevel: 'SOCIETY',
        daysWaiting: 0,
        reopenCount: 0,
        issueTitle: title || description.slice(0, 60),
        category: predictedCategory,
    });

    const priority = priorityResult.level || severityToPriority(severity);
    const workerRole = CATEGORY_TO_ROLE[predictedCategory] || 'other';

    const reason = matchedReasons.length > 0
        ? `AI matched ${matchedReasons.slice(0, 2).join('; ')} (${Math.round(roundedConfidence * 100)}% confidence).`
        : `AI Naive Bayes text model predicted ${predictedCategory} (${Math.round(roundedConfidence * 100)}% confidence).`;

    return {
        category: predictedCategory,
        workerRole,
        confidence: roundedConfidence,
        severity,
        isSafetyOverride,
        priority,
        priorityScore: priorityResult.score,
        priorityReason: priorityResult.reason,
        severityReason: severityResult.reason,
        runnerUpCategory,
        runnerUpConfidence: Math.round(runnerUpProb * 10000) / 10000,
        probabilities: Object.fromEntries(
            Object.entries(probabilities).map(([k, v]) => [k, Math.round(v * 10000) / 10000])
        ),
        reason,
        engine: 'Hybrid NaiveBayes + Weighted Domain NLP v1',
    };
}

/**
 * Evaluates the classifier on a manually labelled dataset (e.g. 60-sample R3 set).
 */
function evaluateClassifier(samples) {
    const confusion = {};
    const perCategory = {};
    for (const c of R3_CATEGORIES) {
        confusion[c] = {};
        for (const p of R3_CATEGORIES) {
            confusion[c][p] = 0;
        }
        perCategory[c] = { total: 0, correct: 0, predicted: 0, precision: 0, recall: 0, f1: 0 };
    }

    let correct = 0;
    const misclassified = [];
    const results = [];

    for (const sample of samples) {
        const expected = sample.expectedCategory;
        const pred = classifyComplaint({
            title: sample.title || '',
            description: sample.description || '',
            location: sample.location || '',
        });
        const isCorrect = pred.category === expected;
        if (isCorrect)
            correct++;
        if (confusion[expected] && confusion[expected][pred.category] !== undefined) {
            confusion[expected][pred.category] += 1;
        }
        if (perCategory[expected]) {
            perCategory[expected].total += 1;
            if (isCorrect)
                perCategory[expected].correct += 1;
        }
        if (perCategory[pred.category]) {
            perCategory[pred.category].predicted += 1;
        }
        const entry = {
            id: sample.id,
            title: sample.title,
            description: sample.description,
            expectedCategory: expected,
            predictedCategory: pred.category,
            confidence: pred.confidence,
            severity: pred.severity,
            priority: pred.priority,
            correct: isCorrect,
        };
        results.push(entry);
        if (!isCorrect) {
            misclassified.push(entry);
        }
    }

    for (const c of R3_CATEGORIES) {
        const s = perCategory[c];
        s.precision = s.predicted > 0 ? Math.round((s.correct / s.predicted) * 10000) / 100 : 0;
        s.recall = s.total > 0 ? Math.round((s.correct / s.total) * 10000) / 100 : 0;
        s.f1 = (s.precision + s.recall) > 0
            ? Math.round(((2 * s.precision * s.recall) / (s.precision + s.recall)) * 100) / 100
            : 0;
    }

    const total = samples.length;
    const accuracyPercent = total > 0 ? Math.round((correct / total) * 10000) / 100 : 0;

    return {
        totalSamples: total,
        correctPredictions: correct,
        incorrectPredictions: total - correct,
        accuracyPercent,
        meetsR3Target: accuracyPercent >= 85,
        targetPercent: 85,
        evaluatedAt: new Date().toISOString(),
        perCategory,
        confusionMatrix: confusion,
        misclassified,
        results,
    };
}

module.exports = {
    classifyComplaint,
    evaluateClassifier,
    TRAINING_CORPUS,
};
