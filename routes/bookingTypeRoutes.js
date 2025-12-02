const express = require('express');
const router = express.Router();
const bookingTypeController = require('../controllers/bookingTypeController');
const bookingController = require('../controllers/bookingController');
const { checkPhysioBan } = require('../middleware/banCheckMiddleware');

// Home Visit Booking Routes
router.post('/home-visit', bookingTypeController.createHomeVisitBooking);
router.get('/home-visit/patient', bookingTypeController.getPatientHomeVisitBookings);
router.get('/home-visit/physio', bookingTypeController.getPhysioHomeVisitBookings);
router.get('/home-visit/:bookingId', bookingTypeController.getHomeVisitBookingById);

// Offline Appointment Booking Routes
router.post('/offline-appointment', bookingTypeController.createOfflineBooking);
router.get('/offline-appointment/patient', bookingTypeController.getPatientOfflineBookings);
router.get('/offline-appointment/:bookingId', bookingTypeController.getOfflineBookingById);

// Online Consultation Booking Routes
router.post('/online-consultation', bookingTypeController.createOnlineBooking);
router.get('/online-consultation/patient', bookingTypeController.getPatientOnlineBookings);
router.get('/online-consultation/:bookingId', bookingTypeController.getOnlineBookingById);

// General Booking Management Routes
router.put('/status', bookingTypeController.updateBookingStatus);
router.put('/cancel', bookingTypeController.cancelBooking);
router.post('/submit-progress-form', bookingTypeController.submitProgressForm);

// Razorpay Payment Routes for Home Visit Bookings
router.post('/razorpay-order', bookingController.createRazorpayOrder);
router.post('/razorpay-checkout-url', bookingController.createRazorpayCheckoutUrl);
router.post('/verify-payment', bookingController.verifyPayment);

module.exports = router;
