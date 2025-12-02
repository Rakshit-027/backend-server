const mongoose = require('mongoose');

const BillSchema = new mongoose.Schema(
  {
    // Bill Identity
    billNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: () => `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
    },
    billId: {
      type: String,
      default: null,
    },

    // Reference to Booking
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },

    // Patient Information
    patientPhone: {
      type: String,
      required: true,
      index: true,
    },
    patientPhoneNormalized: {
      type: String,
      required: false,
      default: null,
    },
    patientName: {
      type: String,
      default: '',
    },
    patientEmail: {
      type: String,
      default: null,
    },

    // Physiotherapist Information
    physioPhone: {
      type: String,
      required: true,
      index: true,
    },
    physioName: {
      type: String,
      default: '',
    },
    physioId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Physiotherapist',
      default: null,
    },

    // Appointment Details
    appointmentDate: {
      type: String,
      required: true,
      index: true,
    },
    appointmentTime: {
      type: String,
      required: true,
    },
    serviceType: {
      type: String,
      default: 'online_consultation',
      // Allow flexibility with custom validation
      validate: {
        validator: function(value) {
          // Accept both full names and short forms and common variations
          const validTypes = [
            'online_consultation', 'home_visit', 'offline_appointment',
            'consultation', 'online', 'home',
            'General', 'general',
            'appointment'
          ];
          return validTypes.includes(value) || value; // Accept any value if not in standard list
        },
        message: 'Invalid service type: {VALUE}'
      },
      set: function(value) {
        // Normalize service types
        const typeMap = {
          'consultation': 'online_consultation',
          'online': 'online_consultation',
          'home': 'home_visit',
          'General': 'General',
          'general': 'General',
          'appointment': 'online_consultation'
        };
        return typeMap[value] || value;
      }
    },
    duration: {
      type: Number,
      default: 30, // in minutes
    },
    problemDescription: {
      type: String,
      default: '',
    },

    // Pricing Information
    amount: {
      type: Number,
      required: true,
    },
    tax: {
      type: Number,
      required: false,
      default: 0,
    },
    taxRate: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },

    // Package Information
    packageType: {
      type: String,
      enum: ['perConsultation', 'sevenDays', 'fourteenDays', 'twentyFiveDays'],
      default: 'perConsultation',
    },
    numberOfSessions: {
      type: Number,
      default: 1,
    },

    // Payment Information
    paymentMethod: {
      type: String,
      enum: ['cash', 'online'],
      default: 'online',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'done', 'failed'],
      default: 'pending',
      index: true,
    },
    paymentId: {
      type: String,
      default: null,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      default: null,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
    },

    // Bill Status
    status: {
      type: String,
      enum: ['pending', 'issued', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },

    // Bill Details
    invoiceNumber: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    invoiceDate: {
      type: String,
      default: () => new Date().toISOString().split('T')[0],
      required: false,
    },
    billUrl: {
      type: String,
      default: null,
    },
    billData: {
      invoiceNumber: String,
      invoiceDate: String,
      paymentMethod: String,
      description: String,
      taxAmount: Number,
      subtotal: Number,
      totalAmount: Number,
    },

    // Insurance Claim Information
    claimNumber: {
      type: String,
      default: null,
    },
    claimStatus: {
      type: String,
      enum: ['not_claimed', 'claimed', 'approved', 'rejected'],
      default: 'not_claimed',
    },
    claimSubmittedAt: {
      type: Date,
      default: null,
    },

    // Metadata
    notes: {
      type: String,
      default: '',
    },
    issuedAt: {
      type: Date,
      default: null,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes for optimal querying
BillSchema.index({ patientPhone: 1, paymentStatus: 1 });
BillSchema.index({ patientPhone: 1, status: 1 });
BillSchema.index({ physioPhone: 1, appointmentDate: 1 });
BillSchema.index({ paymentStatus: 1, generatedAt: -1 });
// Index for normalized phone lookup
BillSchema.index({ patientPhoneNormalized: 1 });

// Virtual: days remaining for insurance claim (usually 30 days)
BillSchema.virtual('daysUntilClaimDeadline').get(function () {
  if (this.claimStatus !== 'not_claimed') return 0;
  const claimDeadline = new Date(this.generatedAt);
  claimDeadline.setDate(claimDeadline.getDate() + 30);
  const daysRemaining = Math.ceil((claimDeadline - new Date()) / (1000 * 60 * 60 * 24));
  return Math.max(0, daysRemaining);
});

// Virtual: is claim deadline approaching
BillSchema.virtual('isClaimDeadlineApproaching').get(function () {
  return this.daysUntilClaimDeadline > 0 && this.daysUntilClaimDeadline <= 7;
});

module.exports = mongoose.model('Bill', BillSchema);
