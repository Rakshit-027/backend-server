const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const doctorDashboardController = require('../controllers/doctorDashboardController');
const doctorController = require('../controllers/doctorController');

// Auth Routes (no auth required)
router.post('/signup', doctorController.signup);
router.post('/login', doctorController.login);
router.post('/verify-otp', doctorController.verifyOtp);

// Dashboard Routes (auth required)
router.get('/dashboard', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getDoctorDashboard);
router.get('/packages-overview', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getPackagesOverview);
router.get('/me', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getDoctorProfile);
router.get('/stats', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getDoctorStats);
router.get('/appointments/upcoming', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getUpcomingAppointments);
router.get('/appointments/today', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getTodayAppointments);
router.get('/referred-appointments/upcoming', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getReferredUpcomingAppointments);
router.get('/referred-appointments/completed', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getReferredCompletedAppointments);
router.get('/patients', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getPatients);
router.get('/earnings', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getEarnings);
router.get('/ratings', auth.protect, auth.checkRole('doctor'), doctorDashboardController.getRatings);

// Patient Management Routes
router.post('/refer', auth.protect, auth.checkRole('doctor'), doctorController.referPatient);
router.get('/referred-patients', auth.protect, auth.checkRole('doctor'), doctorController.getReferredPatients);
router.get('/patient/:id/progress', auth.protect, auth.checkRole('doctor'), doctorController.getPatientProgress);
router.get('/patient/:id/progress-report', auth.protect, auth.checkRole('doctor'), doctorController.downloadProgressReport);

// Profile Management
router.put('/profile', auth.protect, auth.checkRole('doctor'), doctorDashboardController.updateProfile);
router.put('/profile/picture', auth.protect, auth.checkRole('doctor'), doctorDashboardController.updateProfilePicture);

// Appointment Management
router.post('/appointments', auth.protect, auth.checkRole('doctor'), doctorDashboardController.createAppointment);
router.put('/appointments/:id', auth.protect, auth.checkRole('doctor'), doctorDashboardController.updateAppointment);
router.delete('/appointments/:id', auth.protect, auth.checkRole('doctor'), doctorDashboardController.cancelAppointment);

module.exports = router;