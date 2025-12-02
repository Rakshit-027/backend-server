const mongoose = require('mongoose');

const HomeVisitBookingSchema = new mongoose.Schema({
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
    required: false, // Optional for backward compatibility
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
    enum: ['home_visit'],
    default: 'home_visit',
  },
  bookingDate: {
    type: Date,
    required: true,
  },
  timeSlot: {
    type: String,
    required: true,
  },
  patientAddress: {
    type: String,
    required: true,
  },
  patientPincode: {
    type: String,
    required: true,
  },
  location: {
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
    default: 500,
  },
  sessionFee: {
    type: Number,
    default: 500,
  },
  travelCharge: {
    type: Number,
    default: 0,
  },
  totalAmount: {
    type: Number,
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rescheduled', 'rejected', 'reschedule_pending_patient', 'reschedule_pending_physio'],
    default: 'pending',
  },
  // Reschedule request tracking
  rescheduleRequest: {
    initiatedBy: {
      type: String,
      enum: ['patient', 'physiotherapist'],
    },
    newDate: String,
    newTime: String,
    previousDate: String,
    previousTime: String,
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined'],
      default: 'pending',
    },
    reason: String,
    requestedAt: Date,
    respondedAt: Date,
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
  // Package Details - Track which package patient booked
  packageType: {
    type: String,
    enum: ['perConsultation', 'sevenDays', 'fourteenDays', 'twentyFiveDays'],
    default: 'perConsultation',
  },
  parentPackageBookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeVisitBooking',
    default: null, // ← null for parent bookings, set to parent ID for child bookings
    index: true,
  },
  packageDetails: {
    designation: {
      type: String,
      enum: ['Senior', 'Junior'],
    },
    specialization: String,
    basePrice: Number,
    numberOfSessions: {
      type: Number,
      default: 1, // 1 for perConsultation, 7-12 for packages
    },
    packageDuration: Number, // in days: 0 (per consult), 7, 14, 25
    startDate: Date, // When package started
    endDate: Date, // When package expires
    sessionsCompleted: {
      type: Number,
      default: 0,
    },
    sessionsRemaining: Number,
    tax: Number,
    totalCharges: Number,
  },
  completedSessions: [
    {
      sessionNumber: Number,
      completedDate: Date,
      feedback: String,
    }
  ],
  notes: {
    type: String,
  },
  // WhatsApp notification tracking
  lastWhatsAppSend: {
    success: Boolean,
    providerResponse: mongoose.Schema.Types.Mixed,
    attemptedAt: Date,
    type: String, // e.g., 'home_visit_confirmed', 'appointment_reminder'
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
HomeVisitBookingSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('HomeVisitBooking', HomeVisitBookingSchema);
