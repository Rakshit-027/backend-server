const mongoose = require('mongoose');

const PhysiotherapistSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true,
    unique: true,
  },
  fullName: {
    type: String,
    required: false,  // Made optional - filled in Step 2
  },
  qualifications: {
    type: String,
    required: false,  // Made optional - filled in Step 2
  },
  specializations: {
    type: String,
    required: false,  // Made optional - filled in Step 2 or Step 6
  },
  hourlyRate: {
    type: Number,
    required: false,  // Made optional - filled in Step 2
  },
  availableHours: {
    type: String,
    required: false,  // Made optional - filled in Step 2
  },
  location: {
    lat: { type: Number, required: false },  // Made optional - filled in Step 2
    lng: { type: Number, required: false },  // Made optional - filled in Step 2
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  // Signup flow fields
  otp: {
    type: String,
    required: false,
  },
  otpExpiry: {
    type: Date,
    required: false,
  },
  phoneVerified: {
    type: Boolean,
    default: false,
  },
  signupStep: {
    type: Number,
    default: 1,
  },
  applicationStatus: {
    type: String,
    enum: ['in_progress', 'pending_verification', 'verified', 'rejected'],
    default: 'in_progress',
  },
  role: {
    type: String,
    default: 'physiotherapist',
  },
  // Step 2: Basic Details fields
  gender: {
    type: String,
    enum: ['male', 'female', 'other'],
    required: false,
  },
  dateOfBirth: {
    type: Date,
    required: false,
  },
  email: {
    type: String,
    required: false,
    lowercase: true,
  },
  qualification: {
    type: String,
    required: false,
  },
  address: {
    type: String,
    required: false,
  },
  city: {
    type: String,
    required: false,
  },
  state: {
    type: String,
    required: false,
  },
  pinCode: {
    type: String,
    required: false,
  },
  councilName: {
    type: String,
    required: false,
  },
  registrationNumber: {
    type: String,
    required: false,
  },
  registrationYear: {
    type: Number,
    required: false,
  },
  acceptsOnlineConsultation: {
    type: Boolean,
    default: false,
  },
  // Step 3: Bank Details fields
  upiId: {
    type: String,
    required: false,
  },
  accountHolderName: {
    type: String,
    required: false,
  },
  bankAccountNumber: {
    type: String,
    required: false,
  },
  ifscCode: {
    type: String,
    required: false,
  },
  // Step 4: Documents fields
  governmentId: {
    type: String,
    required: false,
  },
  educationCertificate: {
    type: String,
    required: false,
  },
  registrationCertificate: {
    type: String,
    required: false,
  },
  experienceCertificate: {
    type: String,
    required: false,
  },
  addressProof: {
    type: String,
    required: false,
  },
  documents: {
    type: Object,
    default: {},
  },
  // Step 5: Consent fields
  consentFormSignedUrl: {
    type: String,
    required: false,
  },
  termsAccepted: {
    type: Boolean,
    default: false,
  },
  // Bank Details (nested object for backward compatibility)
  bankDetails: {
    accountHolder: { type: String, required: false },
    bankName: { type: String, required: false },
    accountNumber: { type: String, required: false },
    ifscCode: { type: String, required: false },
    pan: { type: String, required: false },
    upiId: { type: String, required: false },
    cancelledChequeUrl: { type: String, required: false },
  },
  // Consent Form (nested object for backward compatibility)
  consentForm: {
    generatedUrl: { type: String, required: false },
    signedFormUrl: { type: String, required: false },
    submittedAt: { type: Date, required: false },
  },
  profilePicture: {
    type: String,
    required: false,
  },
  // Pricing packages offered by the physiotherapist
  packages: {
    perConsultation: { type: Number, required: false },
    sevenDays: { type: Number, required: false },
    fourteenDays: { type: Number, required: false },
    twentyFiveDays: { type: Number, required: false },
  },
  // Number of sessions associated with each package (configurable)
  sessionCounts: {
    sevenDays: { type: Number, default: 7 },
    fourteenDays: { type: Number, default: 14 },
    twentyFiveDays: { type: Number, default: 25 },
  },
  yearsOfExperience: {
    type: Number,
    required: false,
  },
  designation: {
    type: String,
    enum: ['Junior', 'Senior'],
    required: false,
  },
  bio: {
    type: String,
    required: false,
  },
  certifications: {
    type: [String],
    required: false,
  },
  languagesSpoken: {
    type: [String],
    required: false,
  },
  serviceTypes: {
    type: [String],
    required: false,
  },
  serviceRadiusKm: {
    type: Number,
    required: false,
  },
  maxPatientsPerDay: {
    type: Number,
    required: false,
  },
  travelPreferences: {
    daysAvailable: { type: [String], required: false },
    timeSlots: { type: [String], required: false },
  },
  governmentIdVerification: {
    idType: { type: String, required: false },
    idNumber: { type: String, required: false },
    documentUrl: { type: String, required: false },
    verified: { type: Boolean, default: false },
  },
  ratings: {
    average: { type: Number, default: 0 },
    count: { type: Number, default: 0 },
  },
  availabilityCalendar: [{
    date: { type: Date, required: true },
    available: { type: Boolean, default: true },
    timeSlots: { type: [String], required: false },
  }],
  payoutDetails: {
    // Note: upiId, bankAccountNumber, and ifscCode are now stored at root level
    // These fields kept for backward compatibility if needed
  },
  cancellationPolicy: {
    type: String,
    required: false,
  },
  pushToken: {
    type: String,
    required: false,
  },
  notificationPreferences: {
    push: { type: Boolean, default: true },
    sms: { type: Boolean, default: true },
    whatsapp: { type: Boolean, default: true },
  },
  lastActive: {
    type: Date,
    default: Date.now,
  },
  // Demerit point system for appointment rejections
  demeritPoints: {
    type: Number,
    default: 110,
    min: 0,
  },
  isBanned: {
    type: Boolean,
    default: false,
  },
  banExpiry: {
    type: Date,
    required: false,
  },
  banReason: {
    type: String,
    required: false,
  },
  warningIssued: {
    type: Boolean,
    default: false,
  },
  warningDate: {
    type: Date,
    required: false,
  },
});

module.exports = mongoose.model('Physiotherapist', PhysiotherapistSchema);