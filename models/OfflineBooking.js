const mongoose = require('mongoose');

const OfflineBookingSchema = new mongoose.Schema({
  patientPhone: {
    type: String,
    required: true,
    index: true,
  },
  patientName: {
    type: String,
    required: true,
  },
  physioId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Physiotherapist',
    required: true,
  },
  physioPhone: {
    type: String,
    required: false,
    index: true,
  },
  physioName: {
    type: String,
    required: true,
  },
  // Referring Doctor Information
  referredDoctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Doctor',
    required: false,
  },
  referredDoctorPhone: {
    type: String,
    required: false,
  },
  referredDoctorName: {
    type: String,
    required: false,
  },
  bookingType: {
    type: String,
    enum: ['offline_appointment'],
    default: 'offline_appointment',
  },
  bookingDate: {
    type: Date,
    required: true,
  },
  timeSlot: {
    type: String,
    required: true,
  },
  clinicAddress: {
    type: String,
    required: true,
  },
  clinicLocation: {
    latitude: Number,
    longitude: Number,
  },
  problemDescription: {
    type: String,
    required: true,
  },
  estimatedAmount: {
    type: Number,
    required: true,
    default: 400,
  },
  consultationFee: {
    type: Number,
    default: 400,
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'completed', 'cancelled'],
    default: 'pending',
  },
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'pending', 'paid', 'failed'],
    default: 'unpaid',
  },
  paymentMethod: {
    type: String,
    enum: ['online', 'cash'],
    default: 'online',
  },
  razorpayOrderId: {
    type: String,
  },
  razorpayPaymentId: {
    type: String,
  },
  razorpaySignature: {
    type: String,
  },
  notes: {
    type: String,
  },
  // WhatsApp notification tracking
  lastWhatsAppSend: {
    success: Boolean,
    providerResponse: mongoose.Schema.Types.Mixed,
    attemptedAt: Date,
    type: String, // e.g., 'clinic_appointment_confirmed'
  },
  // Progress Form - filled by physiotherapist when completing appointment
  progressForm: {
    treatmentSummary: {
      type: String,
      default: '',
    },
    progressNotes: {
      type: String,
      default: '',
    },
    exercisesRecommended: {
      type: String,
      default: '',
    },
    nextSteps: {
      type: String,
      default: '',
    },
    outcomeAssessment: {
      type: String,
      enum: ['excellent', 'good', 'fair', 'poor', ''],
      default: '',
    },
    physiotherapistRemarks: {
      type: String,
      default: '',
    },
    completedAt: {
      type: Date,
      default: null,
    },
    completedBy: {
      type: String, // Physiotherapist phone number
      default: '',
    },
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

// Update the updatedAt field before saving
OfflineBookingSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('OfflineBooking', OfflineBookingSchema);
