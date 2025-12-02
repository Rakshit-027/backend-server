const mongoose = require('mongoose');

const ReviewSchema = new mongoose.Schema({
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Patient',
    required: false,
  },
  physioId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Physiotherapist',
    required: true,
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true,
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    required: true,
  },
  review: {
    type: String,
    required: false,
  },
  reviewText: {
    type: String,
    required: false,
  },
  patientName: {
    type: String,
    required: false,
  },
  physioName: {
    type: String,
    required: false,
  },
  replyText: {
    type: String,
    default: null
  },
  replyDate: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: ['active', 'hidden', 'reported'],
    default: 'active'
  },
  
  createdAt: {
    type: Date,
    default: Date.now,
  }
});

module.exports = mongoose.model('Review', ReviewSchema);
