const mongoose = require('mongoose');

const OnlineBookingSchema = new mongoose.Schema({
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
    enum: ['online_consultation'],
    default: 'online_consultation',
  },
  bookingDate: {
    type: Date,
    required: true,
  },
  timeSlot: {
    type: String,
    required: true,
  },
  consultationType: {
    type: String,
    enum: ['general', 'followup', 'assessment'],
    default: 'general',
  },
  problemDescription: {
    type: String,
    required: true,
  },
  estimatedAmount: {
    type: Number,
    required: true,
    default: 300,
  },
  consultationFee: {
    type: Number,
    default: 300,
  },
  // Package fields
  packageType: {
    type: String,
    enum: ['perConsultation', 'sevenDays', 'fourteenDays', 'twentyFiveDays'],
    default: 'perConsultation',
  },
  numberOfSessions: {
    type: Number,
    default: 1,
  },
  packagePrice: {
    type: Number,
    required: false,
  },
  sessionFee: {
    type: Number,
    required: false,
  },
  totalAmount: {
    type: Number,
    required: false,
  },
  // For package bookings - link to parent booking
  parentPackageBookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'OnlineBooking',
    default: null,
  },
  // Lock status for package child bookings
  isLocked: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'completed', 'cancelled'],
    default: 'pending',
  },
  paymentStatus: {
    type: String,
    enum: ['unpaid', 'pending', 'paid', 'done', 'failed'],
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
  billId: {
    type: String,
  },
  billNumber: {
    type: String,
  },
  billUrl: {
    type: String,
  },
  billData: {
    type: mongoose.Schema.Types.Mixed,
  },
  billGeneratedAt: {
    type: Date,
  },
  meetingLink: {
    type: String,
  },
  meetingPassword: {
    type: String,
  },
  // Timestamp when appointment was confirmed
  confirmedAt: {
    type: Date,
    default: null,
  },
  // Record of last WhatsApp template send attempt via Fast2SMS
  lastWhatsAppSend: {
    success: { type: Boolean, default: false },
    providerResponse: { type: mongoose.Schema.Types.Mixed, default: null },
    attemptedAt: { type: Date, default: null },
  },
  notes: {
    type: String,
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

// Virtual field for backward compatibility - 'time' returns 'timeSlot'
OnlineBookingSchema.virtual('time').get(function() {
  return this.timeSlot;
});

// Ensure virtuals are included in JSON serialization
OnlineBookingSchema.set('toJSON', { virtuals: true });
OnlineBookingSchema.set('toObject', { virtuals: true });

// Update the updatedAt field before saving
OnlineBookingSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('OnlineBooking', OnlineBookingSchema);
