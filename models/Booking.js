const mongoose = require('mongoose');

const BookingSchema = new mongoose.Schema({
  patientPhone: {
    type: String,
    required: true,
  },
  physioPhone: {
    type: String,
    required: true,
  },
  date: {
    type: String,
    required: true,
  },
  time: {
    type: String,
    required: true,
  },
  duration: {
    type: Number,
    required: true,
  },
  charges: {
    type: Number,
    required: true,
  },
  serviceType: {
    type: String,
    required: true,
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'online'],
    default: 'cash',
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'done', 'failed'],
    default: 'pending',
  },
  paymentId: {
    type: String,
    default: null,
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rescheduled'],
    default: 'pending',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Booking', BookingSchema);