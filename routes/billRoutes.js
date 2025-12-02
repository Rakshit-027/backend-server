const express = require('express');
const router = express.Router();
const billController = require('../controllers/billController');
const authMiddleware = require('../middleware/authMiddleware');

/**
 * Bill Management Routes
 * All routes require authentication
 */

// Generate bill after payment
router.post('/generate-bill', authMiddleware.protect, billController.generateBill);

// Get bill details for a specific booking
router.get('/bill-details/:bookingId', authMiddleware.protect, billController.getBillDetails);

// Get all bills for a patient
router.get('/patient-bills/:phoneNumber', authMiddleware.protect, billController.getPatientBills);

// Download bill
router.get('/download-bill/:bookingId', authMiddleware.protect, billController.downloadBill);

// Resend bill to patient
router.post('/resend-bill/:bookingId', authMiddleware.protect, billController.resendBill);

// Diagnostic endpoint to check patient's bookings and bills
router.get('/diagnosis/patient-bookings/:phoneNumber', authMiddleware.protect, billController.diagnosisPatientBookings);

module.exports = router;
