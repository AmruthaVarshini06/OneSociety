"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isProhibitedItem = isProhibitedItem;
exports.verifyPriceRules = verifyPriceRules;
exports.verifyPriceWithAi = verifyPriceWithAi;
const PROHIBITED_KEYWORDS = [
    'weapon',
    'gun',
    'pistol',
    'rifle',
    'knife',
    'knives',
    'dagger',
    'explosive',
    'firework',
    'drug',
    'medicine',
    'chemical',
    'poison',
    'liquor',
    'alcohol',
    'tobacco',
    'cigarette',
];
const DEFAULT_CATEGORY_VALUATIONS = {
    drill: {
        estimatedValuePaise: 350000,
        hourly: { min: 3000, max: 7000 },
        daily: { min: 15000, max: 30000 },
        deposit: { min: 100000, max: 200000 },
    },
    ladder: {
        estimatedValuePaise: 400000,
        hourly: { min: 2500, max: 6000 },
        daily: { min: 12000, max: 25000 },
        deposit: { min: 100000, max: 200000 },
    },
    'party vessels': {
        estimatedValuePaise: 500000,
        hourly: { min: 3000, max: 8000 },
        daily: { min: 15000, max: 35000 },
        deposit: { min: 150000, max: 300000 },
    },
    suitcase: {
        estimatedValuePaise: 300000,
        hourly: { min: 2000, max: 5000 },
        daily: { min: 10000, max: 25000 },
        deposit: { min: 80000, max: 150000 },
    },
    'pressure cooker': {
        estimatedValuePaise: 250000,
        hourly: { min: 1500, max: 4000 },
        daily: { min: 8000, max: 20000 },
        deposit: { min: 60000, max: 120000 },
    },
    'extension board': {
        estimatedValuePaise: 100000,
        hourly: { min: 1000, max: 2500 },
        daily: { min: 4000, max: 10000 },
        deposit: { min: 30000, max: 60000 },
    },
    'camping gear': {
        estimatedValuePaise: 800000,
        hourly: { min: 5000, max: 12000 },
        daily: { min: 25000, max: 60000 },
        deposit: { min: 200000, max: 400000 },
    },
    'kids cycles': {
        estimatedValuePaise: 600000,
        hourly: { min: 3000, max: 8000 },
        daily: { min: 15000, max: 40000 },
        deposit: { min: 150000, max: 300000 },
    },
};
function isProhibitedItem(text) {
    const lower = text.toLowerCase();
    return PROHIBITED_KEYWORDS.some((kw) => {
        const regex = new RegExp(`\\b${kw}`, 'i');
        return regex.test(lower);
    });
}
function verifyPriceRules(params) {
    if (isProhibitedItem(params.name) || isProhibitedItem(params.category)) {
        throw new Error('Listing prohibited: weapons, medicines, chemicals, or unsafe items are not allowed.');
    }
    const categoryLower = params.category.toLowerCase().trim();
    const defaultValuation = DEFAULT_CATEGORY_VALUATIONS[categoryLower];
    const estimatedValue = params.estimatedPurchasePricePaise && params.estimatedPurchasePricePaise > 0
        ? params.estimatedPurchasePricePaise
        : defaultValuation?.estimatedValuePaise ?? 300000;
    let conditionFactor = 1.0;
    if (params.condition === 'LIKE_NEW')
        conditionFactor = 1.1;
    else if (params.condition === 'FAIR')
        conditionFactor = 0.8;
    else if (params.condition === 'HEAVILY_USED')
        conditionFactor = 0.6;
    const ageFactor = Math.max(0.5, 1 - params.ageYears * 0.1);
    const adjustedValue = Math.round(estimatedValue * conditionFactor * ageFactor);
    const suggestedHourly = {
        min: Math.max(1000, Math.round(adjustedValue * 0.008)),
        max: Math.max(2500, Math.round(adjustedValue * 0.02)),
    };
    const suggestedDaily = {
        min: Math.max(3000, Math.round(adjustedValue * 0.03)),
        max: Math.max(8000, Math.round(adjustedValue * 0.08)),
    };
    const suggestedDeposit = {
        min: Math.max(20000, Math.round(adjustedValue * 0.2)),
        max: Math.max(50000, Math.round(adjustedValue * 0.6)),
    };
    let verdict = 'FAIR';
    let reason = 'Pricing is within fair market range for society sharing.';
    if (params.safeDepositPaise > estimatedValue * 1.05) {
        verdict = 'TOO_HIGH';
        reason = `Safe deposit (₹${(params.safeDepositPaise / 100).toFixed(0)}) cannot exceed the item's estimated value (₹${(estimatedValue / 100).toFixed(0)}).`;
    }
    else if (params.chargeDailyPaise && params.chargeDailyPaise > estimatedValue * 0.2) {
        verdict = 'TOO_HIGH';
        reason = `Daily rate (₹${(params.chargeDailyPaise / 100).toFixed(0)}) is too high compared to the purchase price (₹${(estimatedValue / 100).toFixed(0)}).`;
    }
    else if (params.chargeDailyPaise && params.chargeDailyPaise < estimatedValue * 0.008) {
        verdict = 'TOO_LOW';
        reason = `Daily rate (₹${(params.chargeDailyPaise / 100).toFixed(0)}) is too low for this item condition.`;
    }
    else if (params.chargeHourlyPaise &&
        params.chargeDailyPaise &&
        params.chargeHourlyPaise > params.chargeDailyPaise * 0.6) {
        verdict = 'TOO_HIGH';
        reason = 'Hourly rate is too high relative to the daily rate (renting 2 hours exceeds half a day).';
    }
    else if (params.chargeDailyPaise && params.chargeDailyPaise > suggestedDaily.max * 1.4) {
        verdict = 'TOO_HIGH';
        reason = `Daily rate is significantly above average society rates (suggested: ₹${(suggestedDaily.min / 100).toFixed(0)} - ₹${(suggestedDaily.max / 100).toFixed(0)}).`;
    }
    else if (params.chargeHourlyPaise && params.chargeHourlyPaise > suggestedHourly.max * 1.5) {
        verdict = 'TOO_HIGH';
        reason = `Hourly rate is above average society rates (suggested: ₹${(suggestedHourly.min / 100).toFixed(0)} - ₹${(suggestedHourly.max / 100).toFixed(0)}).`;
    }
    return {
        verdict,
        suggestedHourlyRangePaise: suggestedHourly,
        suggestedDailyRangePaise: suggestedDaily,
        suggestedDepositRangePaise: suggestedDeposit,
        reason,
        verifiedAt: new Date(),
    };
}
async function verifyPriceWithAi(params) {
    return verifyPriceRules(params);
}
