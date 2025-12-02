const mongoose = require('mongoose');

const PatientSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true,
    unique: true,
  },
  fullName: {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  role: {
    type: String,
    default: 'patient',
  },
  status: {
    type: String,
    default: 'active',
  },
  dateOfBirth: {
    type: Date,
    required: false,
  },
  gender: {
    type: String,
    enum: ["male", "female", "other"],
    required: false,
  },
  profilePicture: {
    type: String,
    required: false,
  },
  medicalHistory: {
    type: String,
    required: false,
  },
  conditionDetails: {
    type: String,
    required: false,
  },
  addresses: [{
    label: { type: String, required: true },
    addressLine: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    postalCode: { type: String, required: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        index: '2dsphere', // Geospatial index
      },
    },
  }],
  emergencyContact: {
    name: { type: String, required: false },
    phone: { type: String, required: false },
  },
  preferredLanguage: {
    type: String,
    required: false,
  },
  notificationPreferences: {
    push: { type: Boolean, default: true },
    sms: { type: Boolean, default: true },
    whatsapp: { type: Boolean, default: true },
  },
  pushToken: {
    type: String,
    required: false,
  },
  lastActive: {
    type: Date,
    default: Date.now,
  },
  // Top-level location for quick geospatial queries (mirrors addresses[0].location)
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      index: '2dsphere'
    }
  },
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: false,
    },
    referredDoctorName: {
      type: String,
      required: false,
    },
    referralNotes: {
      type: String,
      required: false,
    },
    progress: {
      sessions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Session' }],
    },
});

module.exports = mongoose.model('Patient', PatientSchema);