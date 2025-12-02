const Review = require('../models/Review');
const Booking = require('../models/Booking');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');

// Create a review and rating for a physiotherapist
exports.createReview = async (req, res) => {
  try {
    const { bookingId, rating, review, reviewText } = req.body;
    console.log('📨 Review submission request:', { bookingId, rating, reviewText: reviewText?.substring(0, 50) });
    console.log('👤 User from token:', req.user);
    
    if (!bookingId || !rating || !(review || reviewText)) {
      console.log('❌ Missing required fields');
      return res.status(400).json({ success: false, message: 'Missing required fields.' });
    }
    
    // Find booking - try all three booking types
    let booking = await Booking.findById(bookingId);
    
    if (!booking) {
      console.log('⚠️  Booking not found in regular bookings, checking home visit bookings...');
      booking = await HomeVisitBooking.findById(bookingId);
    }

    if (!booking) {
      console.log('⚠️  Booking not found in home visit bookings, checking online bookings...');
      booking = await OnlineBooking.findById(bookingId);
    }
    
    if (!booking) {
      console.log('❌ Booking not found in any collection:', bookingId);
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    console.log('✅ Booking found:', { bookingId, status: booking.status, patientPhone: booking.patientPhone, bookingType: booking.bookingType });

    // Validate booking is completed
    if (booking.status !== 'completed') {
      console.log('❌ Booking not completed:', booking.status);
      return res.status(400).json({ 
        success: false, 
        message: 'Cannot review an appointment that is not completed' 
      });
    }

    // Check if already reviewed
    const existing = await Review.findOne({ bookingId });
    if (existing) {
      console.log('❌ Already reviewed:', bookingId);
      return res.status(400).json({ success: false, message: 'You have already reviewed this appointment.' });
    }

    // Get patient from token
    const patientPhone = req.user.phoneNumber;
    let patient = await Patient.findOne({ phoneNumber: patientPhone });
    
    // If patient doesn't exist in DB, create a minimal patient record or use booking data
    if (!patient) {
      console.log('⚠️  Patient not found in DB, will use booking data:', patientPhone);
      // Don't fail - we can still create the review using booking data
    }

    // Check if booking belongs to this patient
    if (booking.patientPhone !== patientPhone) {
      console.log('❌ Booking does not belong to patient:', { bookingPatientPhone: booking.patientPhone, tokenPhone: patientPhone });
      return res.status(403).json({ 
        success: false, 
        message: 'You can only review your own appointments' 
      });
    }

    // Get physiotherapist by phone number
    const physiotherapist = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
    if (!physiotherapist) {
      console.log('❌ Physiotherapist not found:', booking.physioPhone);
      return res.status(404).json({ success: false, message: 'Physiotherapist not found' });
    }

    // Create review
    const newReview = new Review({
      patientId: patient?._id || null,  // Can be null if patient doesn't exist
      physioId: physiotherapist._id,
      bookingId,
      rating,
      review: reviewText || review,
      reviewText: reviewText || review,
      patientName: booking.patientName || 'Anonymous',
      physioName: booking.physioName || 'Physiotherapist'
    });
    await newReview.save();

    console.log('✅ Review saved successfully:', { reviewId: newReview._id, rating, physioName: newReview.physioName });

    res.status(201).json({ 
      success: true, 
      message: 'Review submitted successfully.',
      review: newReview
    });
  } catch (error) {
    console.error('❌ Error creating review:', error);
    res.status(500).json({ message: 'Internal server error.' });
  }
};

// Get reviews for a physiotherapist
exports.getReviewsForPhysio = async (req, res) => {
  try {
    const { physioId } = req.params;
    console.log('[getReviewsForPhysio] Request for physioId:', physioId);
    
    let query = {};
    
    // Check if physioId is a valid ObjectId or a phone number
    if (physioId.match(/^[0-9a-fA-F]{24}$/)) {
      // It's a valid ObjectId
      query = { physioId };
      console.log('[getReviewsForPhysio] Using ObjectId query:', query);
    } else {
      // It's likely a phone number, find the physiotherapist first
      const Physiotherapist = require('../models/Physiotherapist');
      const physio = await Physiotherapist.findOne({ phoneNumber: physioId });
      if (physio) {
        query = { physioId: physio._id };
        console.log('[getReviewsForPhysio] Found physio by phone, using query:', query);
      } else {
        // If not found by phone, try to use it directly (for backwards compatibility)
        query = { physioPhone: physioId };
        console.log('[getReviewsForPhysio] Physio not found by phone, using backwards compatible query:', query);
      }
    }
    
    const reviews = await Review.find(query).populate('patientId', 'fullName profilePicture');
    console.log('[getReviewsForPhysio] Found', reviews.length, 'reviews');
    
    // Calculate average rating
    let totalRating = 0;
    reviews.forEach(review => {
      totalRating += review.rating;
    });
    
    const averageRating = reviews.length > 0 ? (totalRating / reviews.length).toFixed(1) : 0;
    console.log('[getReviewsForPhysio] Average rating:', averageRating);
    
    res.json({ 
      success: true, 
      reviews,
      count: reviews.length,
      averageRating
    });
  } catch (error) {
    console.error('[getReviewsForPhysio] Error fetching reviews:', error.message);
    console.error('[getReviewsForPhysio] Full error:', error);
    res.status(500).json({ success: false, message: 'Internal server error.', error: error.message });
  }
};

// Get review by booking ID
exports.getReviewByBookingId = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const review = await Review.findOne({ bookingId });
    
    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }
    
    res.json({ success: true, review });
  } catch (error) {
    console.error('Error fetching review:', error);
    res.status(500).json({ success: false, message: 'Internal server error.' });
  }
};
