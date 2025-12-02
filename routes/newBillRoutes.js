const express = require('express');
const router = express.Router();
const billController = require('../controllers/newBillController');
const authMiddleware = require('../middleware/authMiddleware');

/**
 * Bill Management Routes using Bill Model
 * All patient routes require authentication
 */

// ==================== PATIENT ROUTES ====================

/**
 * Get all bills for a patient
 * GET /api/bills/patient/:phoneNumber?status=all&limit=20&page=1
 * Status: all, pending, completed, issued
 */
router.get('/patient-bills/:phoneNumber', authMiddleware.protect, billController.getPatientBills);

/**
 * Get bill details
 * GET /api/bills/:billId
 */
router.get('/:billId', authMiddleware.protect, billController.getBillDetails);

/**
 * Mark bill as completed
 * PATCH /api/bills/:billId/complete
 */
router.patch('/:billId/complete', authMiddleware.protect, billController.markBillAsCompleted);

/**
 * Update bill claim information (for insurance)
 * PATCH /api/bills/:billId/claim
 * Body: { claimNumber, claimStatus }
 */
router.patch('/:billId/claim', authMiddleware.protect, billController.updateBillClaim);

/**
 * Resend bill
 * POST /api/bills/:billId/resend
 */
router.post('/:billId/resend', authMiddleware.protect, billController.resendBill);

// ==================== PHYSIOTHERAPIST ROUTES ====================

/**
 * Get bills for a physiotherapist (earnings dashboard)
 * GET /api/bills/physio/:phoneNumber?status=all&limit=20&dateFrom=&dateTo=
 */
router.get('/physio/bills/:phoneNumber', authMiddleware.protect, billController.getPhysiotherapistBills);

// ==================== DIAGNOSTIC ROUTES ====================

/**
 * Diagnostic: Check bill generation status for a patient
 * GET /api/bills/diagnosis/:phoneNumber
 */
router.get('/diagnosis/patient/:phoneNumber', authMiddleware.protect, billController.diagnosisPatientBills);

module.exports = router;
