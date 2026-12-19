"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSupplier = registerSupplier;
exports.listSuppliers = listSuppliers;
exports.getMyProfile = getMyProfile;
exports.getSupplierById = getSupplierById;
exports.updateMyProfile = updateMyProfile;
exports.verifySupplier = verifySupplier;
exports.deleteSupplier = deleteSupplier;
const supplier_schema_1 = require("./supplier.schema");
const supplierService = __importStar(require("./supplier.service"));
async function registerSupplier(req, res) {
    const data = supplier_schema_1.createSupplierSchema.parse(req.body);
    const { supplier, gstWarning } = await supplierService.createSupplier(data, req.user.userId, req.user.societyId);
    res.status(201).json({
        message: 'Supplier account created',
        supplier: sanitize(supplier),
        ...(gstWarning ? { gstWarning } : {}),
    });
}
async function listSuppliers(req, res) {
    const query = supplier_schema_1.listSuppliersQuerySchema.parse(req.query);
    const { suppliers, total } = await supplierService.listSuppliers(req.user.societyId, query);
    res.json({
        suppliers: suppliers.map(sanitize),
        total,
        page: query.page,
        limit: query.limit,
    });
}
async function getMyProfile(req, res) {
    const supplier = await supplierService.getMySupplierProfile(req.user.userId);
    res.json({ supplier: sanitize(supplier) });
}
async function getSupplierById(req, res) {
    const supplier = await supplierService.getSupplierById(req.params.id, req.user.userId, req.user.societyId, req.user.role);
    res.json({ supplier: sanitize(supplier) });
}
async function updateMyProfile(req, res) {
    const data = supplier_schema_1.updateSupplierProfileSchema.parse(req.body);
    const { supplier, gstWarning } = await supplierService.updateMyProfile(req.user.userId, data);
    res.json({
        message: 'Profile updated',
        supplier: sanitize(supplier),
        ...(gstWarning ? { gstWarning } : {}),
    });
}
async function verifySupplier(req, res) {
    const data = supplier_schema_1.verifySupplierSchema.parse(req.body);
    const supplier = await supplierService.verifySupplier(req.params.id, req.user.userId, req.user.societyId, data);
    res.json({
        message: `Supplier ${data.action === 'approve' ? 'approved' : 'rejected'}`,
        supplier: sanitize(supplier),
    });
}
async function deleteSupplier(req, res) {
    const result = await supplierService.deleteSupplier(req.params.id, req.user.userId, req.user.societyId);
    res.json({ message: 'Supplier removed', supplier: result });
}
function sanitize(doc) {
    if (doc && typeof doc.toObject === 'function') {
        return doc.toObject();
    }
    return doc;
}
