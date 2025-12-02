const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/reviewController');
const { protect: auth } = require('../middleware/authMiddleware');

// Test route to verify endpoint exists
router.get('/test', (req, res) => {
  res.json({ success: true, message: 'Review routes are working!' });
});

// Submit review and rating (patient only)
router.post('/add', auth, reviewController.createReview);
router.post('/review', auth, reviewController.createReview);

// Get reviews for a physiotherapist
router.get('/physiotherapist/:physioId', reviewController.getReviewsForPhysio);
router.get('/reviews/:physioId', reviewController.getReviewsForPhysio);

// Get review by booking ID
router.get('/booking/:bookingId', auth, reviewController.getReviewByBookingId);

module.exports = router;
