"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findSimilarClusters = findSimilarClusters;
const { normalizeCategory } = require('../constants');

const STOP_WORDS = new Set([
    'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
    'in', 'on', 'at', 'to', 'of', 'for', 'from', 'by', 'with', 'about',
    'my', 'our', 'your', 'his', 'her', 'their', 'this', 'that', 'these', 'those',
    'and', 'or', 'but', 'if', 'not', 'no', 'has', 'have', 'had', 'do', 'does',
    'there', 'here', 'very', 'also', 'please', 'kindly', 'need', 'needs',
    'issue', 'issues', 'problem', 'complaint', 'help', 'fix', 'urgent', 'urgently',
    'block', 'floor', 'flat', 'area', 'areas', 'common', 'near', 'since', 'today',
    'yesterday', 'morning', 'evening', 'night', 'days', 'hours', 'still', 'just',
    'getting', 'happening', 'between', 'side', 'main', 'service', 'society',
    'other', 'and', 'room', 'building', 'tower',
]);

function stemKeyword(word) {
    let w = word.toLowerCase();
    if (w === 'leakage' || w === 'leaking' || w === 'leaked' || w === 'leaks') {
        return 'leak';
    }
    if (w === 'drainage' || w === 'draining' || w === 'drained' || w === 'drains') {
        return 'drain';
    }
    if (w === 'corrider' || w === 'coridoor' || w === 'corridors') {
        return 'corridor';
    }
    if (w === 'wiring' || w === 'wires') {
        return 'wire';
    }
    if (w === 'clogged' || w === 'choked' || w === 'blocked' || w === 'blockage') {
        return 'block';
    }
    if (w === 'flickering' || w === 'flicker') {
        return 'flicker';
    }
    if (w === 'overflowing' || w === 'overflows') {
        return 'overflow';
    }
    if (w === 'jerking' || w === 'jerks') {
        return 'jerk';
    }
    if (w.length > 5 && w.endsWith('ing')) {
        w = w.slice(0, -3);
    } else if (w.length > 4 && w.endsWith('ied')) {
        w = w.slice(0, -3) + 'y';
    } else if (w.length > 4 && w.endsWith('ed')) {
        w = w.slice(0, -2);
    } else if (w.length > 4 && w.endsWith('es')) {
        w = w.slice(0, -2);
    } else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) {
        w = w.slice(0, -1);
    }
    return w;
}

function tokenize(text) {
    const words = String(text || '')
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !/^\d+$/.test(w) && !STOP_WORDS.has(w))
        .map(stemKeyword)
        .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
    return new Set(words);
}

function extractBlock(cluster) {
    if (cluster.block) {
        return String(cluster.block).trim().toUpperCase();
    }
    const loc = `${cluster.location || ''} ${cluster.specificArea || ''} ${cluster.title || ''}`;
    const blockWordMatch = loc.match(/\bblock\s+([a-z])\b/i);
    if (blockWordMatch) {
        return blockWordMatch[1].toUpperCase();
    }
    const parenMatch = loc.match(/\(([a-z])\)/i);
    if (parenMatch) {
        return parenMatch[1].toUpperCase();
    }
    return '';
}

function jaccardSimilarity(setA, setB) {
    if (setA.size === 0 || setB.size === 0)
        return 0;
    let intersectionCount = 0;
    for (const item of setA) {
        if (setB.has(item))
            intersectionCount++;
    }
    const unionCount = setA.size + setB.size - intersectionCount;
    return unionCount === 0 ? 0 : intersectionCount / unionCount;
}

function findSimilarClusters(category, block, specificArea, description, existingClusters) {
    const targetR3Category = normalizeCategory(category);
    const inputContentTokens = tokenize(`${specificArea || ''} ${description || ''}`);
    const normalizedBlock = block && String(block).toUpperCase() !== 'NONE' ? String(block).trim().toUpperCase() : '';
    const matches = [];

    for (const cluster of existingClusters) {
        if (cluster.status === 'SOLVED' || cluster.status === 'CLOSED' || cluster.status === 'OUT_OF_SCOPE') {
            continue;
        }
        const clusterRawCategory = cluster.aiCategory || cluster.category || '';
        const clusterR3Category = normalizeCategory(clusterRawCategory);

        // Strict category gate: never suggest issues from a different R3 maintenance category.
        if (clusterR3Category !== targetR3Category) {
            continue;
        }

        const clusterContentTokens = tokenize(`${cluster.specificArea || ''} ${cluster.location || ''} ${cluster.title || ''} ${cluster.description || ''}`);
        const sharedKeywords = [...inputContentTokens].filter((t) => clusterContentTokens.has(t));
        const textSim = jaccardSimilarity(inputContentTokens, clusterContentTokens);

        // Require at least one meaningful domain keyword overlap so unrelated issues
        // within the same broad category (e.g. Lift vs Corridor Light) are never mixed.
        if (sharedKeywords.length === 0) {
            continue;
        }

        let matchScore = 0.35;
        const reasons = [`Same category (${clusterR3Category})`];

        const clusterBlock = extractBlock(cluster);
        if (normalizedBlock && clusterBlock && clusterBlock === normalizedBlock) {
            matchScore += 0.15;
            reasons.push(`same block (${normalizedBlock})`);
        }

        const keywordBoost = Math.min(0.35, sharedKeywords.length * 0.16);
        matchScore += keywordBoost + textSim * 0.25;
        reasons.push(`matching keywords: ${sharedKeywords.slice(0, 4).join(', ')}`);

        if (matchScore >= 0.5) {
            matches.push({
                cluster,
                similarityScore: Math.min(0.99, Math.round(matchScore * 100) / 100),
                matchReason: reasons.join(' • '),
                matchedKeywords: sharedKeywords.slice(0, 5),
            });
        }
    }
    return matches.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 5);
}
