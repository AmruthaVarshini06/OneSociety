"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listCategories = listCategories;
exports.getCategoryBySlug = getCategoryBySlug;
exports.createCategory = createCategory;
exports.addOptionToCategory = addOptionToCategory;
const DEFAULT_CATEGORIES = [
    {
        id: 'cat-domestic',
        name: 'Domestic Help & Maid',
        slug: 'domestic-help',
        description: 'Housekeeping, daily cleaning, washing, and cooking assistance',
        icon: 'broom',
        isDomesticHelp: true,
        isActive: true,
        options: [
            { name: 'Full House Cleaning', slug: 'cleaning', description: 'Daily floor mopping, dusting, and kitchen cleaning' },
            { name: 'Cooking & Meal Prep', slug: 'cooking', description: 'Breakfast, lunch, and dinner cooking' },
        ],
    },
    {
        id: 'cat-electrician',
        name: 'Electrician',
        slug: 'electrician',
        description: 'Switchboard wiring, fan/light installations, and fuse repairs',
        icon: 'flash',
        isDomesticHelp: false,
        isActive: true,
        options: [
            { name: 'Wiring & Switch Repair', slug: 'wiring', description: 'Fault finding and replacement of switches' },
            { name: 'Appliance Installation', slug: 'installation', description: 'Fan, geyser, and chandelier setup' },
        ],
    },
    {
        id: 'cat-plumber',
        name: 'Plumber',
        slug: 'plumber',
        description: 'Leakages, pipe fixes, tap replacements, and drain unblocking',
        icon: 'water-pump',
        isDomesticHelp: false,
        isActive: true,
        options: [
            { name: 'Leakage Fixing', slug: 'leakage', description: 'Pipe and faucet leak repair' },
            { name: 'Drain Cleaning', slug: 'drainage', description: 'Unclogging sinks and bathroom drains' },
        ],
    },
    {
        id: 'cat-tutor',
        name: 'Resident Tutor',
        slug: 'tutor',
        description: 'School curriculum coaching, language teaching, and music lessons',
        icon: 'school',
        isDomesticHelp: false,
        isActive: true,
        options: [
            { name: 'Math & Science (Classes 1-10)', slug: 'math-science', description: 'Foundational concepts and homework help' },
            { name: 'Music & Piano', slug: 'music', description: 'Keyboard and vocal coaching' },
        ],
    },
];
async function listCategories() {
    return DEFAULT_CATEGORIES;
}
async function getCategoryBySlug(slug) {
    const found = DEFAULT_CATEGORIES.find(c => c.slug === slug.toLowerCase());
    return found || null;
}
async function createCategory(data) {
    const cat = {
        id: 'cat-' + Date.now(),
        name: data.name,
        slug: data.slug.toLowerCase(),
        description: data.description,
        icon: data.icon ?? 'briefcase',
        isDomesticHelp: data.isDomesticHelp ?? false,
        options: data.options ?? [],
        isActive: true,
    };
    DEFAULT_CATEGORIES.push(cat);
    return cat;
}
async function addOptionToCategory(categorySlug, option) {
    const cat = await getCategoryBySlug(categorySlug);
    if (!cat)
        throw new Error('Category not found');
    cat.options.push(option);
    return cat;
}
