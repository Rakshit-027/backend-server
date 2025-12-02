const mongoose = require('mongoose');

const RefundSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'bookingType',
  },
  bookingType: {
    type: String,
    required: true,
    enum: ['OnlineBooking', 'HomeVisitBooking', 'OfflineBooking'],
  },
  patientPhone: {
    type: String,
    required: true,
  },
  patientName: {
    type: String,
    required: true,
  },
  physioPhone: {
    type: String,
    required: true,
  },
  physioName: {
    type: String,
    required: true,
  },
  razorpayPaymentId: {
    type: String,
    required: true,
  },
  razorpayOrderId: {
    type: String,
    required: false,
  },
  amount: {
    type: Number,
    required: true,
  },
  rejectionReason: {
    type: String,
    required: false,
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending',
  },
  refundId: {
    type: String,
    required: false,
  },
  refundedAt: {
    type: Date,
    required: false,
  },
  processedBy: {
    type: String,
    required: false,
  },
  notes: {
    type: String,
    required: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

RefundSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Refund', RefundSchema);
