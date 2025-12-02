/**
 * Physiotherapist Package Bookings Routes
 * Provides endpoints for physiotherapists to manage package bookings
 */

const express = require('express');
const router = express.Router();
const physioPackageBookingsController = require('../controllers/physioPackageBookingsController');
const { checkPhysioBan } = require('../middleware/banCheckMiddleware');

/**
 * GET /api/physio/package-bookings/:physioPhone
 * Get all package bookings for a physiotherapist
 * Query params:
 *   - status: filter by booking status (pending, confirmed, completed, cancelled)
 *   - packageType: filter by package type (sevenDays, fourteenDays, twentyFiveDays)
 *   - startDate: filter bookings from this date (YYYY-MM-DD)
 *   - endDate: filter bookings until this date (YYYY-MM-DD)
 *   - sortBy: sort results (bookingDate, status, endDate)
 */
router.get('/package-bookings/:physioPhone', physioPackageBookingsController.getPhysioPackageBookings);

/**
 * GET /api/physio/package-stats/:physioPhone
 * Get package booking statistics and dashboard metrics
 */
router.get('/package-stats/:physioPhone', physioPackageBookingsController.getPackageBookingStats);

/**
 * GET /api/physio/package-booking/:bookingId
 * Get detailed information about a specific package booking
 */
router.get('/package-booking/:bookingId', physioPackageBookingsController.getPackageBookingDetails);

/**
 * POST /api/physio/package-booking/:bookingId/complete-session
 * Mark a session as completed within a package
 * Body: { feedback?: string }
 */
router.post('/package-booking/:bookingId/complete-session', physioPackageBookingsController.completePackageSession);

/**
 * PUT /api/physio/package-booking/:bookingId/notes
 * Update booking notes
 * Body: { notes: string }
 */
router.put('/package-booking/:bookingId/notes', physioPackageBookingsController.updateBookingNotes);

/**
 * PUT /api/physio/package-booking/:bookingId/accept
 * Accept a package booking and create time slots for all days
 * Body: {
 *   physioPhone: string (required for ban check),
 *   packageType: 'sevenDays' | 'fourteenDays' | 'twentyFiveDays',
 *   numberOfSessions: number,
 *   timeSlots: [{ date: 'YYYY-MM-DD', timeSlot: '10:00 AM' }, ...]
 * }
 */
router.put('/package-booking/:bookingId/accept', checkPhysioBan, physioPackageBookingsController.acceptPackageBooking);

/**
 * PUT /api/physio/package-booking/:bookingId/reject
 * Reject a package booking
 * Body: { reason?: string }
 */
router.put('/package-booking/:bookingId/reject', physioPackageBookingsController.rejectPackageBooking);

module.exports = router;
