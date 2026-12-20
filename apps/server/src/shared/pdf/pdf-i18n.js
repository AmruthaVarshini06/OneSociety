"use strict";
const fs = require("fs");
const path = require("path");
const { translateText } = require("../translate/translate.router");

const SUPPORTED_LANGS = new Set(["en", "hi", "te"]);

function normalizePdfLang(raw) {
    if (!raw || typeof raw !== "string") return "en";
    const cleaned = raw.trim().toLowerCase().replace(/_/g, "-");
    if (cleaned === "telugu" || cleaned === "tel" || cleaned.startsWith("te")) return "te";
    if (cleaned === "hindi" || cleaned === "hin" || cleaned.startsWith("hi")) return "hi";
    if (cleaned === "english" || cleaned === "eng" || cleaned.startsWith("en")) return "en";
    const first = cleaned.split(",")[0].split(";")[0].trim().split("-")[0];
    return SUPPORTED_LANGS.has(first) ? first : "en";
}

function resolveRequestLang(req, explicitLang) {
    const candidate =
        explicitLang ||
        req?.query?.lang ||
        req?.headers?.["x-language"] ||
        req?.headers?.["accept-language"] ||
        "en";
    return normalizePdfLang(String(candidate));
}

function flattenLocaleObject(obj, prefix = "", out = {}) {
    for (const [k, v] of Object.entries(obj || {})) {
        const fullKey = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
            flattenLocaleObject(v, fullKey, out);
        } else if (typeof v === "string") {
            out[fullKey] = v;
        }
    }
    return out;
}

const mobileDictionaries = (() => {
    const result = { hi: new Map(), te: new Map() };
    try {
        const localesDir = path.resolve(__dirname, "../../../../mobile/src/i18n/locales");
        const enRaw = JSON.parse(fs.readFileSync(path.join(localesDir, "en.json"), "utf8"));
        const hiRaw = JSON.parse(fs.readFileSync(path.join(localesDir, "hi.json"), "utf8"));
        const teRaw = JSON.parse(fs.readFileSync(path.join(localesDir, "te.json"), "utf8"));
        const enFlat = flattenLocaleObject(enRaw);
        const hiFlat = flattenLocaleObject(hiRaw);
        const teFlat = flattenLocaleObject(teRaw);

        for (const [key, enVal] of Object.entries(enFlat)) {
            const hiVal = hiFlat[key];
            const teVal = teFlat[key];
            if (typeof hiVal === "string" && hiVal.trim()) {
                result.hi.set(key.trim().toLowerCase(), hiVal.trim());
                result.hi.set(enVal.trim().toLowerCase(), hiVal.trim());
            }
            if (typeof teVal === "string" && teVal.trim()) {
                result.te.set(key.trim().toLowerCase(), teVal.trim());
                result.te.set(enVal.trim().toLowerCase(), teVal.trim());
            }
        }
    } catch {
        // Standalone execution without mobile workspace falls back cleanly to built-in dictionaries
    }
    return result;
})();

const PDF_STRINGS = {
    en: {
        brandName: "OneSociety Platform",
        defaultSociety: "Green Valley Apartments",
        officialMaintenanceSubtitle: "OFFICIAL MAINTENANCE PAYMENT RECEIPT",
        transparentLedgerTagline: "OneSociety Transparent Maintenance Ledger",
        totalAmountReceived: "TOTAL AMOUNT RECEIVED",
        rupeesOnly: "Rupees Only",
        paymentResidentDetails: "Payment & Resident Details",
        receiptNumber: "Receipt Number",
        societyName: "Society Name",
        residentName: "Resident Name",
        flatUnit: "Flat / Unit",
        billingPeriod: "Billing Period",
        chargeDescription: "Charge Description",
        paymentMode: "Payment Mode",
        paymentStatus: "Payment Status",
        dateTimePaid: "Date & Time Paid",
        transactionReference: "Transaction Reference",
        verifiedDigitalReceipt: "Verified Digital Receipt",
        verifiedDigitalReceiptNote:
            "This receipt is digitally recorded in the society transparent double-entry ledger. No physical signature is required.",
        generatedOn: "Generated on",
        monthlyMaintenanceFee: "Monthly Maintenance Fee",
        flatResident: "Flat Resident",
        monthlyStatementTitle: "MONTHLY MAINTENANCE STATEMENT",
        allMonths: "ALL MONTHS",
        financialSummary: "Financial Summary",
        currentTreasuryBalance: "Current Treasury Balance",
        periodTotalIncome: "Period Total Income",
        periodTotalExpenses: "Period Total Expenses",
        anomaliesFlaggedCount: "Anomalies Flagged (>30% above 6-mo avg)",
        flaggedAnomaliesTitle: "Flagged Spending Anomalies (>30% above 6-month average)",
        anomalyTag: "ANOMALY",
        vsSixMonthAvg: "vs 6-mo avg",
        categoryBreakdown: "Category Breakdown",
        ledgerTransactions: "Ledger Transactions",
        noCategoryExpenses: "No categorized expenses recorded for this period.",
        noLedgerTransactions: "No ledger transactions recorded for this period.",
        statementVerifiedNote:
            "This automated financial statement includes verified double-entry society ledger transactions and 6-month anomaly checks.",
        groupBuySubtitle: "OFFICIAL GROUP BUYING ESCROW RECEIPT",
        groupBuyTagline: "OneSociety Collective Buying • Escrow Protected",
        orderSummary: "Order & Commitment Details",
        productName: "Product / Item",
        quantityOrdered: "Quantity Ordered",
        lockedUnitPrice: "Locked Unit Price",
        individualMarketPrice: "Individual Market Price",
        estimatedSavings: "Collective Buying Savings",
        orderReference: "Group Order ID",
        razorpayOrderId: "Razorpay Order ID",
        razorpayPaymentId: "Razorpay Payment ID",
        escrowProtectedNote:
            "Your payment is held in OneSociety Escrow and is released to the supplier only after verified delivery.",
        servicePaySubtitle: "OFFICIAL SERVICE HUB PAYMENT RECEIPT",
        servicePayTagline: "OneSociety Verified Service Provider Ledger",
        serviceDetails: "Service & Payment Details",
        serviceCategory: "Service Category",
        serviceProvider: "Service Provider",
        billingCycle: "Billing Cycle",
        paymentWindow: "Expected Payment Window",
        confirmedAt: "Confirmed At",
        serviceReceiptNote:
            "This digital payment receipt is recorded in the OneSociety Service Hub payment audit trail.",
        rentalSubtitle: "OFFICIAL RENTAL & ESCROW RECEIPT",
        rentalTagline: "OneSociety Community Share & Rent",
        rentalDetails: "Rental Booking & Financial Breakdown",
        rentalItem: "Rental Item",
        ownerName: "Item Owner",
        renterName: "Renter",
        bookedDuration: "Booked Duration",
        rentalCharge: "Rental Charge",
        securityDeposit: "Refundable Security Deposit",
        totalEscrowAmount: "Total Escrow Amount",
        extensionCharges: "Extension Charges",
        overtimeCharges: "Overtime Charges",
        refundToRenter: "Refund to Renter",
        payoutToOwner: "Payout to Owner",
        rentalReceiptNote:
            "Security deposits and rental charges are governed by OneSociety escrow verification and condition check records.",
        salarySubtitle: "OFFICIAL SALARY DISBURSEMENT RECEIPT",
        salaryTagline: "OneSociety Society Staff Payroll",
        salaryDetails: "Salary & Disbursement Details",
        staffMember: "Guard / Staff Member",
        payrollMonth: "Payroll Month",
        voucherEntryNumber: "Voucher / Entry No.",
        dateCredited: "Date Credited",
        descriptionLabel: "Description",
        salaryReceiptNote:
            "Disbursed directly from the Society Maintenance Fund ledger by the Society President.",
        auditReportTitle: "FACILITY REPAIRS & AUDIT REPORT",
        auditReportTagline: "OneSociety Complaints, SLA & Expenditure Analytics",
        auditOverview: "Executive Audit Summary",
        totalIssuesReported: "Total Issues Reported",
        issuesSolved: "Issues Resolved",
        reopenRate: "Issue Reopen Rate",
        totalRepairSpend: "Total Repair Expenditure",
        repeatAreas: "Repeat Problem Areas",
        categoryDistribution: "Issues by Category",
        blockDistribution: "Issues by Block / Zone",
        repairSpendByCategory: "Repair Expenditure by Category",
        auditReportNote:
            "Generated from real-time society complaint clusters, repair bills, and vendor resolution records.",
        noDataAvailable: "No records available.",
        hoursUnit: "Hours",
        daysUnit: "Days",
        monthsUnit: "Months",
        issuesCountUnit: "issues",
        istLabel: "IST",
        amLabel: "AM",
        pmLabel: "PM",
    },
    te: {
        brandName: "వన్ సొసైటీ ప్లాట్‌ఫారమ్",
        defaultSociety: "గ్రీన్ వ్యాలీ అపార్ట్‌మెంట్స్",
        officialMaintenanceSubtitle: "అధికారిక నిర్వహణ చెల్లింపు రసీదు",
        transparentLedgerTagline: "వన్ సొసైటీ పారదర్శక నిర్వహణ ఖాతా",
        totalAmountReceived: "స్వీకరించిన మొత్తం",
        rupeesOnly: "రూపాయలు మాత్రమే",
        paymentResidentDetails: "చెల్లింపు & నివాసి వివరాలు",
        receiptNumber: "రసీదు సంఖ్య",
        societyName: "సొసైటీ పేరు",
        residentName: "నివాసి పేరు",
        flatUnit: "ఫ్లాట్ / యూనిట్",
        billingPeriod: "బిల్లింగ్ కాలం",
        chargeDescription: "రుసుము వివరణ",
        paymentMode: "చెల్లింపు విధానం",
        paymentStatus: "చెల్లింపు స్థితి",
        dateTimePaid: "చెల్లించిన తేదీ & సమయం",
        transactionReference: "లావాదేవీ సూచన సంఖ్య",
        verifiedDigitalReceipt: "ధృవీకరించబడిన డిజిటల్ రసీదు",
        verifiedDigitalReceiptNote:
            "ఈ రసీదు సొసైటీ పారదర్శక డబుల్-ఎంట్రీ ఖాతాలో డిజిటల్‌గా నమోదు చేయబడింది. భౌతిక సంతకం అవసరం లేదు.",
        generatedOn: "రూపొందించబడిన తేదీ",
        monthlyMaintenanceFee: "నెలవారీ నిర్వహణ రుసుము",
        flatResident: "ఫ్లాట్ నివాసి",
        monthlyStatementTitle: "నెలవారీ నిర్వహణ నివేదిక",
        allMonths: "అన్ని నెలలు",
        financialSummary: "ఆర్థిక సారాంశం",
        currentTreasuryBalance: "ప్రస్తుత నిధి నిల్వ",
        periodTotalIncome: "కాలవ్యవధి మొత్తం ఆదాయం",
        periodTotalExpenses: "కాలవ్యవధి మొత్తం ఖర్చులు",
        anomaliesFlaggedCount: "గుర్తించిన అసాధారణ ఖర్చులు (6-నెలల సగటు కంటే >30% అధికం)",
        flaggedAnomaliesTitle: "అసాధారణ ఖర్చు హెచ్చరికలు (6-నెలల సగటు కంటే >30% అధికం)",
        anomalyTag: "అసాధారణ ఖర్చు",
        vsSixMonthAvg: "6-నెలల సగటుతో పోలిస్తే",
        categoryBreakdown: "వర్గాల వారీ ఖర్చుల వివరాలు",
        ledgerTransactions: "ఖాతా లావాదేవీలు",
        noCategoryExpenses: "ఈ కాలానికి వర్గీకరించబడిన ఖర్చులు ఏవీ నమోదు కాలేదు.",
        noLedgerTransactions: "ఈ కాలానికి ఖాతా లావాదేవీలు ఏవీ నమోదు కాలేదు.",
        statementVerifiedNote:
            "ఈ ఆటోమేటిక్ ఆర్థిక నివేదికలో ధృవీకరించబడిన సొసైటీ ఖాతా లావాదేవీలు మరియు 6-నెలల అసాధారణ ఖర్చు తనిఖీలు ఉన్నాయి.",
        groupBuySubtitle: "అధికారిక గ్రూప్ బయింగ్ ఎస్క్రో రసీదు",
        groupBuyTagline: "వన్ సొసైటీ సామూహిక కొనుగోలు • ఎస్క్రో రక్షణ",
        orderSummary: "ఆర్డర్ & కమిట్‌మెంట్ వివరాలు",
        productName: "వస్తువు / ఉత్పత్తి",
        quantityOrdered: "ఆర్డర్ చేసిన పరిమాణం",
        lockedUnitPrice: "నిర్ణయించిన యూనిట్ ధర",
        individualMarketPrice: "వ్యక్తిగత మార్కెట్ ధర",
        estimatedSavings: "సామూహిక కొనుగోలు ఆదా",
        orderReference: "గ్రూప్ ఆర్డర్ ఐడీ",
        razorpayOrderId: "రేజర్‌పే ఆర్డర్ ఐడీ",
        razorpayPaymentId: "రేజర్‌పే చెల్లింపు ఐడీ",
        escrowProtectedNote:
            "మీ చెల్లింపు వన్ సొసైటీ ఎస్క్రోలో సురక్షితంగా ఉంది మరియు డెలివరీ ధృవీకరించిన తర్వాత మాత్రమే సరఫరాదారునికి చెల్లించబడుతుంది.",
        servicePaySubtitle: "అధికారిక సేవా కేంద్ర చెల్లింపు రసీదు",
        servicePayTagline: "వన్ సొసైటీ ధృవీకరించబడిన సేవా ప్రొవైడర్ ఖాతా",
        serviceDetails: "సేవ & చెల్లింపు వివరాలు",
        serviceCategory: "సేవా వర్గం",
        serviceProvider: "సేవా ప్రొవైడర్",
        billingCycle: "బిల్లింగ్ చక్రం",
        paymentWindow: "చెల్లింపు గడువు",
        confirmedAt: "ధృవీకరించబడిన తేదీ",
        serviceReceiptNote:
            "ఈ డిజిటల్ చెల్లింపు రసీదు వన్ సొసైటీ సేవా కేంద్ర చెల్లింపు రికార్డులో నమోదు చేయబడింది.",
        rentalSubtitle: "అధికారిక అద్దె & ఎస్క్రో రసీదు",
        rentalTagline: "వన్ సొసైటీ కమ్యూనిటీ షేర్ & రెంట్",
        rentalDetails: "అద్దె బుకింగ్ & ఆర్థిక వివరాలు",
        rentalItem: "అద్దె వస్తువు",
        ownerName: "వస్తువు యజమాని",
        renterName: "అద్దెకు తీసుకున్నవారు",
        bookedDuration: "బుక్ చేసిన వ్యవధి",
        rentalCharge: "అద్దె రుసుము",
        securityDeposit: "తిరిగి చెల్లించే సెక్యూరిటీ డిపాజిట్",
        totalEscrowAmount: "మొత్తం ఎస్క్రో మొత్తం",
        extensionCharges: "పొడిగింపు ఛార్జీలు",
        overtimeCharges: "ఓవర్‌టైమ్ ఛార్జీలు",
        refundToRenter: "అద్దెదారుకు వాపసు",
        payoutToOwner: "యజమానికి చెల్లింపు",
        rentalReceiptNote:
            "సెక్యూరిటీ డిపాజిట్ మరియు అద్దె ఛార్జీలు వన్ సొసైటీ ఎస్క్రో ధృవీకరణ నిబంధనల ప్రకారం నిర్వహించబడతాయి.",
        salarySubtitle: "అధికారిక జీతం చెల్లింపు రసీదు",
        salaryTagline: "వన్ సొసైటీ సిబ్బంది వేతన ఖాతా",
        salaryDetails: "వేతన & చెల్లింపు వివరాలు",
        staffMember: "గార్డ్ / సిబ్బంది పేరు",
        payrollMonth: "వేతన నెల",
        voucherEntryNumber: "వౌచర్ / ఎంట్రీ సంఖ్య",
        dateCredited: "జమ చేసిన తేదీ",
        descriptionLabel: "వివరణ",
        salaryReceiptNote:
            "సొసైటీ అధ్యక్షునిచే సొసైటీ నిర్వహణ నిధి ఖాతా నుండి నేరుగా చెల్లించబడింది.",
        auditReportTitle: "సౌకర్యాల మరమ్మతులు & ఆడిట్ నివేదిక",
        auditReportTagline: "వన్ సొసైటీ ఫిర్యాదులు, ఎస్‌ఎల్‌ఏ & వ్యయ విశ్లేషణ",
        auditOverview: "కార్యనిర్వాహక ఆడిట్ సారాంశం",
        totalIssuesReported: "నమోదైన మొత్తం సమస్యలు",
        issuesSolved: "పరిష్కరించబడిన సమస్యలు",
        reopenRate: "తిరిగి తెరిచిన సమస్యల శాతం",
        totalRepairSpend: "మొత్తం మరమ్మతు వ్యయం",
        repeatAreas: "తరచుగా సమస్యలు వస్తున్న ప్రాంతాలు",
        categoryDistribution: "వర్గాల వారీ సమస్యలు",
        blockDistribution: "బ్లాక్ / జోన్ వారీ సమస్యలు",
        repairSpendByCategory: "వర్గాల వారీ మరమ్మతు ఖర్చులు",
        auditReportNote:
            "నిజ-సమయ సొసైటీ ఫిర్యాదు సమూహాలు, మరమ్మతు బిల్లులు మరియు వెండర్ పరిష్కార రికార్డుల నుండి రూపొందించబడింది.",
        noDataAvailable: "వివరాలు అందుబాటులో లేవు.",
        hoursUnit: "గంటలు",
        daysUnit: "రోజులు",
        monthsUnit: "నెలలు",
        issuesCountUnit: "సమస్యలు",
        istLabel: "భారత కాలమానం",
        amLabel: "ఉదయం",
        pmLabel: "సాయంత్రం",
    },
    hi: {
        brandName: "वनसोसाइटी प्लेटफ़ॉर्म",
        defaultSociety: "ग्रीन वैली अपार्टमेंट्स",
        officialMaintenanceSubtitle: "आधिकारिक रखरखाव भुगतान रसीद",
        transparentLedgerTagline: "वनसोसाइटी पारदर्शी रखरखाव खाता",
        totalAmountReceived: "कुल प्राप्त राशि",
        rupeesOnly: "रुपये मात्र",
        paymentResidentDetails: "भुगतान और निवासी विवरण",
        receiptNumber: "रसीद संख्या",
        societyName: "सोसाइटी का नाम",
        residentName: "निवासी का नाम",
        flatUnit: "फ्लैट / इकाई",
        billingPeriod: "बिलिंग अवधि",
        chargeDescription: "शुल्क विवरण",
        paymentMode: "भुगतान का तरीका",
        paymentStatus: "भुगतान स्थिति",
        dateTimePaid: "भुगतान की तिथि और समय",
        transactionReference: "लेन-देन संदर्भ",
        verifiedDigitalReceipt: "सत्यापित डिजिटल रसीद",
        verifiedDigitalReceiptNote:
            "यह रसीद सोसाइटी के पारदर्शी डबल-एंट्री खाते में डिजिटल रूप से दर्ज है। किसी भौतिक हस्ताक्षर की आवश्यकता नहीं है।",
        generatedOn: "तैयार करने की तिथि",
        monthlyMaintenanceFee: "मासिक रखरखाव शुल्क",
        flatResident: "फ्लैट निवासी",
        monthlyStatementTitle: "मासिक रखरखाव विवरण",
        allMonths: "सभी महीने",
        financialSummary: "वित्तीय सारांश",
        currentTreasuryBalance: "वर्तमान कोष शेष",
        periodTotalIncome: "अवधि की कुल आय",
        periodTotalExpenses: "अवधि का कुल व्यय",
        anomaliesFlaggedCount: "चिह्नित असामान्य खर्च (6-माह के औसत से >30% अधिक)",
        flaggedAnomaliesTitle: "असामान्य खर्च चेतावनी (6-माह के औसत से >30% अधिक)",
        anomalyTag: "असामान्य खर्च",
        vsSixMonthAvg: "6-माह के औसत की तुलना में",
        categoryBreakdown: "श्रेणीवार व्यय विवरण",
        ledgerTransactions: "खाता लेन-देन",
        noCategoryExpenses: "इस अवधि के लिए कोई वर्गीकृत खर्च दर्ज नहीं है।",
        noLedgerTransactions: "इस अवधि के लिए कोई खाता लेन-देन दर्ज नहीं है।",
        statementVerifiedNote:
            "इस स्वचालित वित्तीय विवरण में सत्यापित डबल-एंट्री सोसाइटी खाता लेन-देन और 6-माह की असामान्य खर्च जांच शामिल है।",
        groupBuySubtitle: "आधिकारिक समूह खरीद एस्क्रो रसीद",
        groupBuyTagline: "वनसोसाइटी सामूहिक खरीद • एस्क्रो सुरक्षित",
        orderSummary: "ऑर्डर और प्रतिबद्धता विवरण",
        productName: "उत्पाद / वस्तु",
        quantityOrdered: "ऑर्डर की गई मात्रा",
        lockedUnitPrice: "निश्चित इकाई मूल्य",
        individualMarketPrice: "व्यक्तिगत बाजार मूल्य",
        estimatedSavings: "सामूहिक खरीद बचत",
        orderReference: "समूह ऑर्डर आईडी",
        razorpayOrderId: "रेज़रपे ऑर्डर आईडी",
        razorpayPaymentId: "रेज़रपे भुगतान आईडी",
        escrowProtectedNote:
            "आपकी राशि वनसोसाइटी एस्क्रो में सुरक्षित है और डिलीवरी सत्यापित होने के बाद ही आपूर्तिकर्ता को दी जाएगी।",
        servicePaySubtitle: "आधिकारिक सेवा केंद्र भुगतान रसीद",
        servicePayTagline: "वनसोसाइटी सत्यापित सेवा प्रदाता खाता",
        serviceDetails: "सेवा और भुगतान विवरण",
        serviceCategory: "सेवा श्रेणी",
        serviceProvider: "सेवा प्रदाता",
        billingCycle: "बिलिंग चक्र",
        paymentWindow: "अपेक्षित भुगतान अवधि",
        confirmedAt: "पुष्टि की तिथि",
        serviceReceiptNote:
            "यह डिजिटल भुगतान रसीद वनसोसाइटी सेवा केंद्र के ऑडिट रिकॉर्ड में दर्ज है।",
        rentalSubtitle: "आधिकारिक किराया और एस्क्रो रसीद",
        rentalTagline: "वनसोसाइटी कम्युनिटी शेयर और रेंट",
        rentalDetails: "किराया बुकिंग और वित्तीय विवरण",
        rentalItem: "किराये की वस्तु",
        ownerName: "वस्तु के मालिक",
        renterName: "किरायेदार",
        bookedDuration: "बुक की गई अवधि",
        rentalCharge: "किराया शुल्क",
        securityDeposit: "वापसी योग्य सुरक्षा जमा",
        totalEscrowAmount: "कुल एस्क्रो राशि",
        extensionCharges: "विस्तार शुल्क",
        overtimeCharges: "अतिरिक्त समय शुल्क",
        refundToRenter: "किरायेदार को वापसी",
        payoutToOwner: "मालिक को भुगतान",
        rentalReceiptNote:
            "सुरक्षा जमा और किराया शुल्क वनसोसाइटी एस्क्रो सत्यापन और स्थिति जांच रिकॉर्ड के अनुसार प्रबंधित होते हैं।",
        salarySubtitle: "आधिकारिक वेतन भुगतान रसीद",
        salaryTagline: "वनसोसाइटी सुरक्षा स्टाफ वेतन खाता",
        salaryDetails: "वेतन और भुगतान विवरण",
        staffMember: "गार्ड / कर्मचारी का नाम",
        payrollMonth: "वेतन माह",
        voucherEntryNumber: "वाउचर / प्रविष्टि सं.",
        dateCredited: "भुगतान की तिथि",
        descriptionLabel: "विवरण",
        salaryReceiptNote:
            "सोसाइटी अध्यक्ष द्वारा सोसाइटी रखरखाव निधि खाते से सीधे भुगतान किया गया।",
        auditReportTitle: "सुविधा मरम्मत और ऑडिट रिपोर्ट",
        auditReportTagline: "वनसोसाइटी शिकायतें, एसएलए और व्यय विश्लेषण",
        auditOverview: "कार्यकारी ऑडिट सारांश",
        totalIssuesReported: "कुल दर्ज समस्याएं",
        issuesSolved: "सुलझाई गई समस्याएं",
        reopenRate: "पुनः खोलने की दर",
        totalRepairSpend: "कुल मरम्मत व्यय",
        repeatAreas: "बार-बार समस्या वाले क्षेत्र",
        categoryDistribution: "श्रेणी के अनुसार समस्याएं",
        blockDistribution: "ब्लॉक / क्षेत्र के अनुसार समस्याएं",
        repairSpendByCategory: "श्रेणी के अनुसार मरम्मत व्यय",
        auditReportNote:
            "रीयल-टाइम सोसाइटी शिकायत क्लस्टर, मरम्मत बिल और विक्रेता समाधान रिकॉर्ड से तैयार किया गया।",
        noDataAvailable: "कोई विवरण उपलब्ध नहीं है।",
        hoursUnit: "घंटे",
        daysUnit: "दिन",
        monthsUnit: "महीने",
        issuesCountUnit: "समस्याएं",
        istLabel: "भा.मा.स.",
        amLabel: "सुबह",
        pmLabel: "शाम",
    },
};

const STATUS_LABELS = {
    PAID: { en: "PAID", te: "చెల్లించబడింది", hi: "भुगतान किया गया" },
    PENDING: { en: "PENDING", te: "పెండింగ్", hi: "लंबित" },
    OVERDUE: { en: "OVERDUE", te: "గడువు మీరినది", hi: "अतिदेय" },
    CONFIRMED: { en: "CONFIRMED", te: "ధృవీకరించబడింది", hi: "पुष्ट" },
    PAID_PENDING_CONFIRMATION: { en: "AWAITING CONFIRMATION", te: "ధృవీకరణ కోసం వేచి ఉంది", hi: "पुष्टि की प्रतीक्षा में" },
    CREDITED: { en: "CREDITED", te: "జమ చేయబడింది", hi: "जमा किया गया" },
    PAID_IN_ESCROW: { en: "PAID IN ESCROW", te: "ఎస్క్రోలో చెల్లించబడింది", hi: "एस्क्रो में भुगतान" },
    PICKUP_PENDING: { en: "PICKUP PENDING", te: "పికప్ పెండింగ్", hi: "पिकअप लंबित" },
    IN_USE: { en: "IN USE", te: "వాడుకలో ఉంది", hi: "उपयोग में" },
    RETURN_PENDING: { en: "RETURN PENDING", te: "వాపసు పెండింగ్", hi: "वापसी लंबित" },
    RETURNED: { en: "RETURNED", te: "తిరిగి ఇవ్వబడింది", hi: "लौटाया गया" },
    SETTLED: { en: "SETTLED", te: "సెటిల్ చేయబడింది", hi: "निपटान पूर्ण" },
    REFUNDED: { en: "REFUNDED", te: "వాపసు చేయబడింది", hi: "धनवापसी की गई" },
    CANCELLED: { en: "CANCELLED", te: "రద్దు చేయబడింది", hi: "रद्द" },
    INCOME: { en: "INCOME", te: "ఆదాయం", hi: "आय" },
    EXPENSE: { en: "EXPENSE", te: "ఖర్చు", hi: "व्यय" },
};

const PAYMENT_MODE_LABELS = {
    RAZORPAY_SANDBOX: {
        en: "Online Payment (Razorpay)",
        te: "ఆన్‌లైన్ చెల్లింపు (రేజర్‌పే)",
        hi: "ऑनलाइन भुगतान (रेज़रपे)",
    },
    RAZORPAY: {
        en: "Online Payment (Razorpay)",
        te: "ఆన్‌లైన్ చెల్లింపు (రేజర్‌పే)",
        hi: "ऑनलाइन भुगतान (रेज़रपे)",
    },
    IN_APP: {
        en: "Online Payment (In-App / Razorpay)",
        te: "ఆన్‌లైన్ చెల్లింపు (యాప్‌లో / రేజర్‌పే)",
        hi: "ऑनलाइन भुगतान (इन-ऐप / रेज़रपे)",
    },
    UPI: { en: "UPI Transfer", te: "యూపీఐ బదిలీ", hi: "यूपीआई ट्रांसफर" },
    UPI_OFFLINE: { en: "UPI (Offline)", te: "యూపీఐ (ఆఫ్‌లైన్)", hi: "यूपीआई (ऑफ़लाइन)" },
    BANK_TRANSFER: {
        en: "Bank Transfer (NEFT / IMPS)",
        te: "బ్యాంక్ బదిలీ (ఎన్‌ఈఎఫ్‌టీ / ఐఎంపీఎస్)",
        hi: "बैंक ट्रांसफर (एनईएफटी / आईएमपीएस)",
    },
    CASH: { en: "Cash", te: "నగదు", hi: "नकद" },
    CHEQUE: { en: "Cheque", te: "చెక్", hi: "चेक" },
    ONLINE: { en: "Online Payment", te: "ఆన్‌లైన్ చెల్లింపు", hi: "ऑनलाइन भुगतान" },
};

const MONTH_NAMES = {
    en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
    hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
};

const HINDI_0_99 = [
    "शून्य", "एक", "दो", "तीन", "चार", "पांच", "छह", "सात", "आठ", "नौ",
    "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
    "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
    "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
    "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
    "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
    "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
    "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उनासी",
    "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सतासी", "अठासी", "नवासी",
    "नब्बे", "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
];

function tPdf(key, lang = "en") {
    const l = normalizePdfLang(lang);
    return PDF_STRINGS[l]?.[key] || PDF_STRINGS.en[key] || key;
}

function formatStatus(status, lang = "en") {
    const l = normalizePdfLang(lang);
    const key = String(status || "PENDING").toUpperCase();
    return STATUS_LABELS[key]?.[l] || translateStaticSync(key.replace(/_/g, " "), l);
}

function formatPaymentMode(mode, lang = "en") {
    const l = normalizePdfLang(lang);
    const key = String(mode || "RAZORPAY_SANDBOX").toUpperCase();
    if (PAYMENT_MODE_LABELS[key]) {
        return PAYMENT_MODE_LABELS[key][l] || PAYMENT_MODE_LABELS[key].en;
    }
    return translateStaticSync(String(mode || "Online Payment").replace(/_/g, " "), l);
}

function formatCurrency(paise, lang = "en", useRupeeSymbol = true) {
    const num = Number(paise || 0) / 100;
    const formatted = num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return useRupeeSymbol ? `₹${formatted}` : `Rs. ${formatted}`;
}

function formatBillingMonth(ym, lang = "en") {
    const l = normalizePdfLang(lang);
    if (!ym || !/^\d{4}-\d{2}$/.test(String(ym))) return String(ym || "-");
    const [y, m] = String(ym).split("-").map(Number);
    const monthIdx = Math.max(0, Math.min(11, m - 1));
    const names = MONTH_NAMES[l] || MONTH_NAMES.en;
    return `${names[monthIdx]} ${y}`;
}

function formatIstDateTime(val, lang = "en") {
    const l = normalizePdfLang(lang);
    const dt = val ? new Date(val) : new Date();
    if (Number.isNaN(dt.getTime())) return "-";
    // Shift UTC timestamp by +5:30 to extract exact IST components deterministically across platforms
    const ist = new Date(dt.getTime() + 330 * 60 * 1000);
    const day = String(ist.getUTCDate()).padStart(2, "0");
    const monthName = (MONTH_NAMES[l] || MONTH_NAMES.en)[ist.getUTCMonth()];
    const year = ist.getUTCFullYear();
    let hours = ist.getUTCHours();
    const minutes = String(ist.getUTCMinutes()).padStart(2, "0");
    const isPm = hours >= 12;
    hours = hours % 12 || 12;
    const hh = String(hours).padStart(2, "0");
    const ampm = isPm ? tPdf("pmLabel", l) : tPdf("amLabel", l);
    return `${day} ${monthName} ${year}, ${hh}:${minutes} ${ampm} ${tPdf("istLabel", l)}`;
}

function formatIsoDateLocalized(val, lang = "en") {
    const l = normalizePdfLang(lang);
    const dt = val ? new Date(val) : new Date();
    if (Number.isNaN(dt.getTime())) return "-";
    const ist = new Date(dt.getTime() + 330 * 60 * 1000);
    const day = String(ist.getUTCDate()).padStart(2, "0");
    const monthName = (MONTH_NAMES[l] || MONTH_NAMES.en)[ist.getUTCMonth()];
    const year = ist.getUTCFullYear();
    return l === "en" ? `${year}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}-${day}` : `${day} ${monthName} ${year}`;
}

function numberToTeluguWords(n) {
    if (n === 0) return "సున్నా";
    const ones = ["", "ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది", "పది",
        "పదకొండు", "పన్నెండు", "పదమూడు", "పద్నాలుగు", "పదిహేను", "పదహారు", "పదిహేడు", "పద్దెనిమిది", "పందొమ్మిది"];
    const tens = ["", "", "ఇరవై", "ముప్పై", "నలభై", "యాభై", "అరవై", "డెబ్బై", "ఎనభై", "తొంభై"];
    const hundreds = ["", "వంద", "రెండు వందల", "మూడు వందల", "నాలుగు వందల", "ఐదు వందల", "ఆరు వందల", "ఏడు వందల", "ఎనిమిది వందల", "తొమ్మిది వందల"];
    const two = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`);
    const three = (x) => {
        const h = Math.floor(x / 100);
        const r = x % 100;
        if (h === 1 && r === 0) return "వంద";
        if (h === 1) return `నూట ${two(r)}`;
        return `${h ? hundreds[h] : ""}${h && r ? " " : ""}${r ? two(r) : ""}`;
    };
    const parts = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    if (crore) parts.push(`${crore === 1 ? "ఒక కోటి" : two(crore) + " కోట్ల"}`);
    if (lakh) parts.push(`${lakh === 1 ? "ఒక లక్ష" : two(lakh) + " లక్షల"}`);
    if (thousand) parts.push(`${thousand === 1 ? "ఒక వెయ్యి" : two(thousand) + " వేల"}`);
    if (rest) parts.push(three(rest));
    return parts.join(" ").trim();
}

function numberToHindiWords(n) {
    if (n === 0) return HINDI_0_99[0];
    const two = (x) => HINDI_0_99[x] || "";
    const three = (x) => {
        const h = Math.floor(x / 100);
        const r = x % 100;
        return `${h ? two(h) + " सौ" : ""}${h && r ? " " : ""}${r ? two(r) : ""}`;
    };
    const parts = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    if (crore) parts.push(`${two(crore)} करोड़`);
    if (lakh) parts.push(`${two(lakh)} लाख`);
    if (thousand) parts.push(`${two(thousand)} हजार`);
    if (rest) parts.push(three(rest));
    return parts.join(" ").trim();
}

function numberToEnglishWords(n) {
    if (n === 0) return "Zero";
    const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
        "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const two = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? " " + ones[x % 10] : ""}`);
    const three = (x) => {
        const h = Math.floor(x / 100);
        const r = x % 100;
        return `${h ? ones[h] + " Hundred" : ""}${h && r ? " " : ""}${r ? two(r) : ""}`;
    };
    const parts = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    if (crore) parts.push(`${two(crore)} Crore`);
    if (lakh) parts.push(`${two(lakh)} Lakh`);
    if (thousand) parts.push(`${two(thousand)} Thousand`);
    if (rest) parts.push(three(rest));
    return parts.join(" ").trim();
}

function numberToIndianWords(num, lang = "en") {
    const l = normalizePdfLang(lang);
    const n = Math.floor(Number(num) || 0);
    if (l === "te") return numberToTeluguWords(n);
    if (l === "hi") return numberToHindiWords(n);
    return numberToEnglishWords(n);
}

function isPureCodeToken(str) {
    if (!str || typeof str !== "string") return true;
    const s = str.trim();
    if (!/[A-Za-z]/.test(s)) return true;
    // Receipt/Txn/Flat/Payment codes like REC-202612-A-102, A-102, TXN-0001, pay_123, mock_order_1
    if (/^(REC|TXN|OFFLINE|ORD|GRP|PAY|SRV|RNT|SAL|CMP|FLT)[-_][A-Z0-9_-]+$/i.test(s)) return true;
    if (/^(pay|order|mock|rzp)[_-][A-Za-z0-9_-]+$/i.test(s)) return true;
    if (/^[A-Z]{1,3}-?\d+[A-Z]?$/i.test(s)) return true;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s)) return true;
    return false;
}

function translateStructuredPattern(str, lang) {
    const clean = str.trim();
    const l = normalizePdfLang(lang);
    if (l === "en") return clean;

    const flatResMatch = clean.match(/^Flat\s+([A-Z0-9-]+)\s+Resident$/i);
    if (flatResMatch) {
        return l === "te" ? `ఫ్లాట్ ${flatResMatch[1]} నివాసి` : `फ्लैट ${flatResMatch[1]} निवासी`;
    }

    const maintMatch = clean.match(/^Monthly maintenance for (\d{4}-\d{2})(?:\s*\(Receipt #([^)]+)\))?$/i);
    if (maintMatch) {
        const bm = formatBillingMonth(maintMatch[1], l);
        const rec = maintMatch[2];
        if (l === "te") {
            return rec ? `${bm} నెలవారీ నిర్వహణ రుసుము (రసీదు #${rec})` : `${bm} నెలవారీ నిర్వహణ రుసుము`;
        }
        return rec ? `${bm} का मासिक रखरखाव शुल्क (रसीद #${rec})` : `${bm} का मासिक रखरखाव शुल्क`;
    }

    const salMatch = clean.match(/^Watchman salary for (\d{4}-\d{2})(?:\s*\(Ref:\s*([^)]+)\))?$/i);
    if (salMatch) {
        const bm = formatBillingMonth(salMatch[1], l);
        const ref = salMatch[2];
        if (l === "te") {
            return ref ? `${bm} వాచ్‌మన్ వేతనం (సూచన: ${ref})` : `${bm} వాచ్‌మన్ వేతనం`;
        }
        return ref ? `${bm} का वॉचमैन वेतन (संदर्भ: ${ref})` : `${bm} का वॉचमैन वेतन`;
    }

    const watchmanPayeeMatch = clean.match(/^(.+?)\s*\(Watchman Salary\)$/i);
    if (watchmanPayeeMatch) {
        const guardName = translateStaticSync(watchmanPayeeMatch[1].trim(), l);
        return l === "te" ? `${guardName} (వాచ్‌మన్ వేతనం)` : `${guardName} (वॉचमैन वेतन)`;
    }

    const residentUnitMatch = clean.match(/^(.+?)\s*\(Flat\s+([A-Z0-9-]+)\)$/i);
    if (residentUnitMatch) {
        const name = translateStaticSync(residentUnitMatch[1].trim(), l);
        return l === "te" ? `${name} (ఫ్లాట్ ${residentUnitMatch[2]})` : `${name} (फ्लैट ${residentUnitMatch[2]})`;
    }

    return null;
}

const COMMON_TERMS_DICT = {
    hi: new Map([
        ["maintenance fee", "रखरखाव शुल्क"],
        ["maintenance collection", "रखरखाव संग्रह"],
        ["electricity", "बिजली"],
        ["electricity for common areas", "सामान्य क्षेत्रों के लिए बिजली"],
        ["water", "पानी"],
        ["lift maintenance contract", "लिफ्ट रखरखाव अनुबंध"],
        ["security staff salary", "सुरक्षा कर्मचारी वेतन"],
        ["cleaning staff", "सफाई कर्मचारी"],
        ["garden and landscaping", "बगीचा और भूनिर्माण"],
        ["repairs and emergency work", "मरम्मत और आपातकालीन कार्य"],
        ["plumbing", "प्लंबिंग"],
        ["electrical", "विद्युत"],
        ["lifts", "लिफ्ट"],
        ["cleanliness", "स्वच्छता"],
        ["common", "सामान्य क्षेत्र"],
        ["general", "सामान्य"],
        ["security guard", "सुरक्षा गार्ड"],
        ["service", "सेवा"],
        ["group order", "समूह ऑर्डर"],
        ["rental item", "किराये की वस्तु"],
        ["owner", "मालिक"],
        ["renter", "किरायेदार"],
        ["resident", "निवासी"],
        ["flat resident", "फ्लैट निवासी"],
        ["green valley apartments", "ग्रीन वैली अपार्टमेंट्स"],
        ["sunrise residency", "सनराइज रेजीडेंसी"],
        ["ramu", "रामू"],
        ["ramesh", "रमेश"],
        ["suresh kumar", "सुरेश कुमार"],
        ["ananya rao", "अनन्या राव"],
        ["priya", "प्रिया"],
        ["arjun", "अर्जुन"],
        ["laxmi", "लक्ष्मी"],
        ["navitha", "नविता"],
        ["krishna", "कृष्णा"],
        ["rice", "चावल"],
        ["wheat", "गेहूं"],
        ["toor dal", "तूर दाल"],
        ["cooking oil", "खाना पकाने का तेल"],
        ["sunflower oil", "सूरजमुखी तेल"],
        ["tsspdcl electricity board", "टीएसएसपीडीसीएल बिजली बोर्ड"],
        ["common area street lights & corridor meter bill", "सामान्य क्षेत्र की स्ट्रीट लाइट और कॉरिडोर मीटर बिल"],
        ["units", "इकाइयां"],
        ["unit", "इकाई"],
        ["kg", "किलो"],
        ["litre", "लीटर"],
        ["litres", "लीटर"],
        ["pack", "पैक"],
    ]),
    te: new Map([
        ["maintenance fee", "నిర్వహణ రుసుము"],
        ["maintenance collection", "నిర్వహణ వసూలు"],
        ["electricity", "విద్యుత్"],
        ["electricity for common areas", "ఉమ్మడి ప్రాంతాల విద్యుత్"],
        ["water", "నీరు"],
        ["lift maintenance contract", "లిఫ్ట్ నిర్వహణ ఒప్పందం"],
        ["security staff salary", "భద్రతా సిబ్బంది వేతనం"],
        ["cleaning staff", "పారిశుద్ధ్య సిబ్బంది"],
        ["garden and landscaping", "తోటపని మరియు ల్యాండ్‌స్కేపింగ్"],
        ["repairs and emergency work", "మరమ్మతులు మరియు అత్యవసర పనులు"],
        ["plumbing", "ప్లంబింగ్"],
        ["electrical", "విద్యుత్"],
        ["lifts", "లిఫ్ట్‌లు"],
        ["cleanliness", "శుభ్రత"],
        ["common", "సాధారణ ప్రాంతం"],
        ["general", "సాధారణ"],
        ["security guard", "సెక్యూరిటీ గార్డ్"],
        ["service", "సేవ"],
        ["group order", "గ్రూప్ ఆర్డర్"],
        ["rental item", "అద్దె వస్తువు"],
        ["owner", "యజమాని"],
        ["renter", "అద్దెదారు"],
        ["resident", "నివాసి"],
        ["flat resident", "ఫ్లాట్ నివాసి"],
        ["green valley apartments", "గ్రీన్ వ్యాలీ అపార్ట్‌మెంట్స్"],
        ["sunrise residency", "సన్‌రైజ్ రెసిడెన్సీ"],
        ["ramu", "రాము"],
        ["ramesh", "రమేష్"],
        ["suresh kumar", "సురేష్ కుమార్"],
        ["ananya rao", "అనన్య రావు"],
        ["priya", "ప్రియ"],
        ["arjun", "అర్జున్"],
        ["laxmi", "లక్ష్మి"],
        ["navitha", "నవిత"],
        ["krishna", "కృష్ణ"],
        ["rice", "బియ్యం"],
        ["wheat", "గోధుమలు"],
        ["toor dal", "కందిపప్పు"],
        ["cooking oil", "వంట నూనె"],
        ["sunflower oil", "సన్‌ఫ్లవర్ నూనె"],
        ["tsspdcl electricity board", "టీఎస్‌ఎస్‌పీడీసీఎల్ విద్యుత్ బోర్డు"],
        ["common area street lights & corridor meter bill", "సాధారణ ప్రాంతపు వీధి దీపాలు & కారిడార్ మీటర్ బిల్లు"],
        ["units", "యూనిట్లు"],
        ["unit", "యూనిట్"],
        ["kg", "కిలో"],
        ["litre", "లీటరు"],
        ["litres", "లీటర్లు"],
        ["pack", "ప్యాక్"],
    ]),
};

function translateStaticSync(text, lang = "en") {
    const l = normalizePdfLang(lang);
    if (!text || typeof text !== "string" || l === "en") return String(text ?? "");
    const clean = text.trim();
    if (!clean || isPureCodeToken(clean)) return clean;

    const structured = translateStructuredPattern(clean, l);
    if (structured) return structured;

    const lower = clean.toLowerCase();
    const spaced = clean.replace(/[_]+/g, " ").trim().toLowerCase();
    const commonHit = COMMON_TERMS_DICT[l]?.get(lower) || COMMON_TERMS_DICT[l]?.get(spaced);
    if (commonHit) return commonHit;

    const dict = mobileDictionaries[l];
    if (dict) {
        const direct = dict.get(lower) || dict.get(spaced);
        if (direct) return direct;
    }
    return clean;
}

async function translateDynamicText(text, lang = "en") {
    const l = normalizePdfLang(lang);
    if (!text || typeof text !== "string" || l === "en") return String(text ?? "");
    const clean = text.trim();
    if (!clean || isPureCodeToken(clean)) return clean;

    const syncHit = translateStaticSync(clean, l);
    if (syncHit !== clean) return syncHit;

    // Avoid external HTTP requests inside automated unit tests
    if (process.env.NODE_ENV === "test") return clean;

    try {
        const result = await Promise.race([
            translateText(clean, l),
            new Promise((resolve) => setTimeout(() => resolve(clean), 2500)),
        ]);
        return typeof result === "string" && result.trim() ? result.trim() : clean;
    } catch {
        return clean;
    }
}

async function resolveDynamicMap(strings, lang = "en") {
    const l = normalizePdfLang(lang);
    const map = new Map();
    const unique = Array.from(new Set((strings || []).filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim())));
    if (l === "en" || unique.length === 0) {
        for (const s of unique) map.set(s, s);
        return map;
    }
    const entries = await Promise.all(
        unique.map(async (s) => [s, await translateDynamicText(s, l)])
    );
    for (const [orig, val] of entries) {
        map.set(orig, val);
    }
    return map;
}

module.exports = {
    normalizePdfLang,
    resolveRequestLang,
    tPdf,
    formatStatus,
    formatPaymentMode,
    formatCurrency,
    formatBillingMonth,
    formatIstDateTime,
    formatIsoDateLocalized,
    numberToIndianWords,
    translateStaticSync,
    translateDynamicText,
    resolveDynamicMap,
};
