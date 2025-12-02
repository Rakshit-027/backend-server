const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctorController');
const { protect } = require('../middleware/authMiddleware');

// Role check middleware for doctor
const requireDoctor = [
	protect,
	(req, res, next) => {
		if (req.user && req.user.role === 'doctor') return next();
		return res.status(403).json({ message: 'Access denied: doctor only.' });
	}
];

// Doctor signup/login with OTP
router.post('/signup', doctorController.signup);
router.post('/login', doctorController.login);
router.post('/verify-otp', doctorController.verifyOtp);

// Referral: Doctor refers a patient
router.post('/refer', requireDoctor, doctorController.referPatient);

// Doctor dashboard endpoints
router.get('/referred-patients', requireDoctor, doctorController.getReferredPatients);
router.get('/patient/:id/progress', requireDoctor, doctorController.getPatientProgress);
router.get('/profile', requireDoctor, doctorController.getProfile);
// Doctor dashboard: get logged-in doctor's profile (for dashboard)
router.get('/me', requireDoctor, doctorController.getProfile);
router.put('/profile', requireDoctor, doctorController.updateProfile);

// Get all patients for doctor dashboard
router.get('/patients', requireDoctor, doctorController.getAllPatients);

// Download progress report
router.get('/patient/:id/progress-report', requireDoctor, doctorController.downloadProgressReport);

module.exports = router;
