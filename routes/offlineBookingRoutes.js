const express = require('express');
const router = express.Router();
const offlineBookingController = require('../controllers/offlineBookingController');
const { protect } = require('../middleware/authMiddleware');

// ==================== PUBLIC ROUTES ====================

// Get all offline centers
router.get('/offline-centers', offlineBookingController.getAllCenters);

// Get center by ID
router.get('/offline-centers/:centerId', offlineBookingController.getCenterById);

// Get available slots for a center
router.get('/offline-slots/:centerId', offlineBookingController.getSlotsByCenter);

// ==================== PATIENT ROUTES (Requires Authentication) ====================

// Create offline appointment
router.post('/offline-appointments', protect, offlineBookingController.createAppointment);

// Get patient's appointments
router.get('/patient/:patientPhone/appointments', protect, offlineBookingController.getPatientAppointments);

// Get single appointment details
router.get('/appointments/:appointmentId', protect, offlineBookingController.getAppointmentById);

// Cancel appointment
router.put('/appointments/:appointmentId/cancel', protect, offlineBookingController.cancelAppointment);

// ==================== ADMIN ROUTES ====================

// Create new center
router.post('/offline-centers', protect, offlineBookingController.createCenter);

// Update center
router.put('/offline-centers/:centerId', protect, offlineBookingController.updateCenter);

// Create time slot
router.post('/offline-slots', protect, offlineBookingController.createSlot);

// Create bulk slots
router.post('/offline-slots/bulk/create', protect, offlineBookingController.createBulkSlots);

// Get all appointments (with filters)
router.get('/admin/appointments', protect, offlineBookingController.getAllAppointments);

// Confirm appointment
router.put('/admin/appointments/:appointmentId/confirm', protect, offlineBookingController.confirmAppointment);

// Reject appointment
router.put('/admin/appointments/:appointmentId/reject', protect, offlineBookingController.rejectAppointment);

// Mark appointment as completed
router.put('/admin/appointments/:appointmentId/complete', protect, offlineBookingController.completeAppointment);

// Get statistics
router.get('/admin/statistics', protect, offlineBookingController.getStatistics);

module.exports = router;
