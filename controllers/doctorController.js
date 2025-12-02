const Doctor = require('../models/Doctor');
const Patient = require('../models/Patient');
const jwt = require('jsonwebtoken');
const fast2smsService = require('../services/fast2smsService');
const twilio = require('twilio');
const dotenv = require('dotenv');
dotenv.config();

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioClient = twilio(accountSid, authToken);
const twilioPhone = process.env.TWILIO_PHONE_NUMBER;

// In-memory OTP store (use Redis for production)
const otpStore = {};

// Helper to normalize phone number into digits only (e.g., '+919876543210' -> '919876543210')
const normalizePhone = (phone) => String(phone || '').replace(/[^0-9]/g, '').replace(/^0+/, '');

module.exports = {
  // Doctor signup (OTP initiation)
  signup: async (req, res) => {
    try {
      console.log('DEBUG: Doctor signup endpoint hit');
      const { phoneNumber, fullName, specialization, clinicName, registrationNumber, email } = req.body;
      const digits = normalizePhone(phoneNumber).slice(-10);
      if (!phoneNumber || !fullName) {
        return res.status(400).json({ message: 'Phone number and full name are required.' });
      }

      // Check if phone number exists in OTHER roles (patient or physiotherapist)
      const Patient = require('../models/Patient');
      const Physiotherapist = require('../models/Physiotherapist');

      let existingRole = null;
      let existingUser = null;

      // Check if phone exists as patient - try all formats
      existingUser = await Patient.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      });
      if (existingUser) {
        existingRole = 'patient';
      }

      // Check if phone exists as physiotherapist - try all formats
      if (!existingUser) {
        existingUser = await Physiotherapist.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
        if (existingUser) {
          existingRole = 'physiotherapist';
        }
      }

      // If phone exists with a different role, reject
      if (existingRole) {
        console.log('[doctorController.signup] Phone number already exists as:', existingRole);
        return res.status(409).json({
          success: false,
          code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
          error: `This phone number is already registered as a ${existingRole}. You cannot create a doctor account with this number.`,
          existingRole: existingRole,
          message: `This phone number is already registered as a ${existingRole}.`
        });
      }

      // Generate OTP for sending
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      otpStore[digits] = { otp, expires: Date.now() + 5 * 60 * 1000, data: { phoneNumber: digits, fullName, specialization, clinicName, registrationNumber, email } };

      // If Fast2SMS is configured, send WhatsApp template
      if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_PHONE_NUMBER_ID) {
        try {
          const vars = [otp];
          const sendRes = await fast2smsService.sendWhatsAppTemplate(digits, process.env.FAST2SMS_OTP_MESSAGE_ID, vars, process.env.FAST2SMS_PHONE_NUMBER_ID);
          console.log('[doctorController.signup] Fast2SMS response:', sendRes);
          return res.json({ success: true, method: 'whatsapp', message: 'OTP sent via WhatsApp', data: sendRes });
        } catch (err) {
          console.error('[doctorController.signup] Fast2SMS failed:', err.message || err);
          // fallback to Twilio or dev bypass
        }
      }

      // Fallback: dev bypass or Twilio
      console.log('[doctorController.signup] Using development bypass for OTP (fallback)');
      return res.json({ success: true, method: 'dev', message: 'OTP bypassed for development. Use ' + otp });
    } catch (err) {
      res.status(500).json({ message: 'Error in dev signup', error: err.message });
    }
  },

  // Doctor login (OTP initiation)
  login: async (req, res) => {
    try {
      console.log('DEBUG: Doctor login endpoint hit');
      const { phoneNumber } = req.body;
      if (!phoneNumber) {
        return res.status(400).json({ message: 'Phone number required.' });
      }
      const digits = normalizePhone(phoneNumber).slice(-10);

      // Check if phone number exists in OTHER roles (patient or physiotherapist)
      const Patient = require('../models/Patient');
      const Physiotherapist = require('../models/Physiotherapist');

      let existingRole = null;
      let existingUser = null;

      // Check if phone exists as patient - try all formats
      existingUser = await Patient.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      });
      if (existingUser) {
        existingRole = 'patient';
      }

      // Check if phone exists as physiotherapist - try all formats
      if (!existingUser) {
        existingUser = await Physiotherapist.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
        if (existingUser) {
          existingRole = 'physiotherapist';
        }
      }

      // If phone exists with a different role, reject
      if (existingRole) {
        console.log('[doctorController.login] Phone number already exists as:', existingRole);
        return res.status(409).json({
          success: false,
          code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
          error: `This phone number is already registered as a ${existingRole}. You cannot use it to login as a doctor.`,
          existingRole: existingRole,
          message: `This phone number is already registered as a ${existingRole}.`
        });
      }

      const doctor = await Doctor.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      }) || await Doctor.findOne({ phoneNumber });
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      otpStore[digits] = { otp, expires: Date.now() + 5 * 60 * 1000 };

      // Check for OTP bypass in development
      if (process.env.BYPASS_OTP === 'true') {
        console.log('[doctorController.login] OTP bypass enabled - skipping send');
      } else {
        // Send via Fast2SMS if configured (WhatsApp template)
        if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_PHONE_NUMBER_ID) {
          try {
            const sendRes = await fast2smsService.sendWhatsAppTemplate(digits, process.env.FAST2SMS_OTP_MESSAGE_ID, [otp], process.env.FAST2SMS_PHONE_NUMBER_ID);
            console.log('[doctorController.login] Fast2SMS response:', sendRes);
          } catch (err) {
            console.error('[doctorController.login] Fast2SMS send failed:', err.message || err);
          }
        } else {
          console.log('[doctorController.login] FAST2SMS not configured; using development bypass');
        }
      }

      // If doctor not found, tell frontend to signup
      if (!doctor) {
        console.log('[doctorController.login] Doctor not found; prompting signup');
        return res.json({ success: true, action: 'signup', message: 'OTP sent; proceed to signup', method: 'sms_or_dev' });
      }

      res.json({ success: true, message: 'OTP sent successfully', method: 'sms_or_dev' });
    } catch (err) {
      res.status(500).json({ message: 'Error in dev login', error: err.message });
    }
  },

  // OTP verification (BYPASSED for development)
  verifyOtp: async (req, res) => {
    try {
      // Support both 'code' and 'otp' as payload key (consistent with authRoutes)
      const { phoneNumber } = req.body;
      const code = req.body.code || req.body.otp;
      if (!phoneNumber) {
        return res.status(400).json({ message: 'Phone number required.' });
      }
      const digits = normalizePhone(phoneNumber).slice(-10);

      // Check if phone number exists in OTHER roles (patient or physiotherapist)
      const Patient = require('../models/Patient');
      const Physiotherapist = require('../models/Physiotherapist');

      let existingRole = null;
      let existingUser = null;

      // Check if phone exists as patient - try all formats
      existingUser = await Patient.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      });
      if (existingUser) {
        existingRole = 'patient';
      }

      // Check if phone exists as physiotherapist - try all formats
      if (!existingUser) {
        existingUser = await Physiotherapist.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
        if (existingUser) {
          existingRole = 'physiotherapist';
        }
      }

      // If phone exists with a different role, reject
      if (existingRole) {
        console.log('[doctorController.verifyOtp] Phone number already exists as:', existingRole);
        return res.status(409).json({
          success: false,
          code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
          error: `This phone number is already registered as a ${existingRole}. You cannot use it to login as a doctor.`,
          existingRole: existingRole,
          message: `This phone number is already registered as a ${existingRole}.`
        });
      }

      // Check for OTP bypass in development
      if (process.env.BYPASS_OTP === 'true') {
        console.log('[doctorController.verifyOtp] OTP bypass enabled - skipping verification');
      } else {
        // Validate code when using Fast2SMS (local otpStore)
        if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_PHONE_NUMBER_ID) {
          const entry = otpStore[digits];
          if (!entry || Date.now() > entry.expires) {
            return res.status(400).json({ message: 'OTP expired or not found.' });
          }
          if (!code || String(code) !== String(entry.otp)) {
            return res.status(400).json({ message: 'Invalid OTP.' });
          }
          // Valid - remove from store
          delete otpStore[digits];
        } else {
          // Fallback to Twilio verify if configured
          if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID) {
            try {
              const verificationCheck = await twilioClient.verify.v2
                .services(process.env.TWILIO_VERIFY_SERVICE_SID)
                .verificationChecks.create({ to: phoneNumber, code: code || '' });
              if (verificationCheck.status !== 'approved') {
                return res.status(400).json({ message: 'Invalid OTP' });
              }
            } catch (err) {
              console.error('[doctorController.verifyOtp] Twilio verify failed:', err.message || err);
              return res.status(500).json({ message: 'Failed to verify OTP', error: err.message });
            }
          } else {
            // No Twilio and no Fast2SMS - in dev allow bypass
            console.warn('[doctorController.verifyOtp] No Fast2SMS/Twilio configured, proceeding without strict verification (dev only)');
          }
        }
      }

      // Try to find the doctor by all phone formats
      console.log('[doctorController.verifyOtp] Looking up doctor with digits:', digits);
      let doctor = await Doctor.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      });

      // If still not found, try last-10 fallback strategies (handles stored formats like '9226...', '+91922...')
      if (!doctor && req.user == null) {
        try {
          const fallbackDigits = String(phoneNumber || '').replace(/[^0-9]/g, '').slice(-10);
          if (fallbackDigits) {
            console.log('[doctorController.verifyOtp] Trying phone fallback with last10:', fallbackDigits);
            const orQueries = [
              { phoneNumber: fallbackDigits },
              { phoneNumber: `+91${fallbackDigits}` },
              { phoneNumber: { $regex: `${fallbackDigits}$` } }
            ];
            doctor = await Doctor.findOne({ $or: orQueries });
            if (doctor) console.log('[doctorController.verifyOtp] Found doctor via fallback. id:', doctor._id.toString(), 'storedPhone:', doctor.phoneNumber);
          }
        } catch (fallbackErr) {
          console.warn('[doctorController.verifyOtp] Fallback lookup error:', fallbackErr.message || fallbackErr);
        }
      }
      const existingDoctor = doctor;
      let newlyCreated = false;
      if (!doctor) {
        // Do NOT auto-create a doctor in non-development environments.
        // If running in development and explicit dev auto-create is desired, set NODE_ENV=development.
        if (process.env.NODE_ENV === 'development') {
          doctor = new Doctor({ phoneNumber: digits, fullName: 'Dev Doctor', status: 'pending' });
          await doctor.save();
          newlyCreated = true;
        } else {
          // Tell frontend to route user to signup (no token is issued)
          console.log('[doctorController.verifyOtp] Doctor not found, prompting frontend signup (no auto-create)');
          return res.json({ success: true, action: 'signup', message: 'Doctor not found. Please complete signup.', missingFields: [] });
        }
      }
      // Determine if onboarding (signup form) is required for this doctor
      const missingFields = [];
      if (!doctor.fullName || doctor.fullName === 'Dev Doctor') missingFields.push('fullName');
      if (!doctor.clinicName) missingFields.push('clinicName');
      if (!doctor.registrationNumber) missingFields.push('registrationNumber');
      if (!doctor.email) missingFields.push('email');

      const onboardingRequired = missingFields.length > 0;
      console.log('[doctorController.verifyOtp] onboardingRequired:', onboardingRequired, 'missingFields:', missingFields, 'newlyCreated:', newlyCreated, 'doctorId:', doctor?._id?.toString());

      // If doctor was newly created (i.e., not present in DB), ask client to redirect to signup
      if (newlyCreated) {
        return res.json({ success: true, action: 'signup', doctorId: doctor._id.toString(), missingFields });
      }

      // Otherwise, if doctor exists but has incomplete profile, return token and onboardingRequired flag
      if (onboardingRequired) {
        const token = jwt.sign({ id: doctor._id, role: 'doctor', phoneNumber: doctor.phoneNumber }, process.env.JWT_SECRET, { expiresIn: '7d' });
        return res.json({ token, doctor, onboardingRequired, missingFields });
      }

      // Else return token for immediate authentication
      const token = jwt.sign({ id: doctor._id, role: 'doctor', phoneNumber: doctor.phoneNumber }, process.env.JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, doctor, onboardingRequired: false, missingFields: [] });
    } catch (err) {
      res.status(500).json({ message: 'OTP verification failed', error: err.message });
    }
  },

  // Doctor refers a patient
  referPatient: async (req, res) => {
    try {
      const doctorId = req.user.id;
      const { patientId, referralNotes } = req.body;
      if (!patientId) {
        return res.status(400).json({ message: 'Patient ID required.' });
      }
      const doctor = await Doctor.findById(doctorId);
      if (!doctor) {
        return res.status(404).json({ message: 'Doctor not found.' });
      }
      const patient = await Patient.findById(patientId);
      if (!patient) {
        return res.status(404).json({ message: 'Patient not found.' });
      }
      // Update patient referral fields
      patient.referredBy = doctor._id;
      patient.referredDoctorName = doctor.fullName;
      if (referralNotes) patient.referralNotes = referralNotes;
      await patient.save();
      // Add patient to doctor's referredPatients if not already present
      if (!doctor.referredPatients.includes(patient._id)) {
        doctor.referredPatients.push(patient._id);
        await doctor.save();
      }
      res.json({ message: 'Patient referred successfully.', patient });
    } catch (err) {
      res.status(500).json({ message: 'Referral failed', error: err.message });
    }
  },

  // Get all referred patients
  getReferredPatients: async (req, res) => {
    try {
      const doctorId = req.user.id;
      const doctor = await Doctor.findById(doctorId).populate({
        path: 'referredPatients',
        select: 'fullName dateOfBirth gender medicalHistory status profilePicture phoneNumber',
      });
      if (!doctor) {
        return res.status(404).json({ message: 'Doctor not found.' });
      }

      // For each patient, calculate appointmentCount and lastVisit
      const patientsWithStats = await Promise.all(doctor.referredPatients.map(async (patient) => {
        const patientObj = patient.toObject();

        // Count bookings across all models
        const bookingModels = [
          require('../models/Booking'),
          require('../models/HomeVisitBooking'),
          require('../models/OnlineBooking'),
          require('../models/OfflineBooking'),
          require('../models/OfflineAppointment')
        ];

        let totalBookings = 0;
        let lastVisit = null;

        for (const Model of bookingModels) {
          try {
            const bookings = await Model.find({ patientPhone: patient.phoneNumber }).select('date bookingDate createdAt');
            totalBookings += bookings.length;

            // Find the latest date
            bookings.forEach(booking => {
              const date = booking.date || booking.bookingDate || booking.createdAt;
              if (date && (!lastVisit || new Date(date) > new Date(lastVisit))) {
                lastVisit = date;
              }
            });
          } catch (err) {
            console.warn(`Error fetching bookings for model ${Model.modelName}:`, err.message);
          }
        }

        patientObj.appointmentCount = totalBookings;
        patientObj.lastVisit = lastVisit;

        return patientObj;
      }));

      res.json({ patients: patientsWithStats });
    } catch (err) {
      res.status(500).json({ message: 'Failed to fetch referred patients', error: err.message });
    }
  },

  // Get patient progress
  getPatientProgress: async (req, res) => {
    try {
      const doctorId = req.user.id;
      const patientId = req.params.id;
      // Ensure doctor is allowed to view this patient
      const doctor = await Doctor.findById(doctorId);
      if (!doctor || !doctor.referredPatients.includes(patientId)) {
        return res.status(403).json({ message: 'Access denied.' });
      }
      // Fetch patient profile and progress (assuming progress fields exist)
      const patient = await Patient.findById(patientId)
        .select('fullName dateOfBirth gender medicalHistory status profilePicture progress referredBy referredDoctorName referralNotes phoneNumber')
        .populate({
          path: 'progress.sessions',
          select: 'date notes exercises therapistComments milestones files images',
        });
      if (!patient) {
        return res.status(404).json({ message: 'Patient not found.' });
      }
      res.json({ patient });
    } catch (err) {
      res.status(500).json({ message: 'Failed to fetch patient progress', error: err.message });
    }
  },

  // Download progress report (PDF)
  downloadProgressReport: async (req, res) => {
    // TODO: Implement PDF download
    res.status(501).json({ message: 'Not implemented' });
  },

  // Get doctor profile (used for /profile and /me)
  getProfile: async (req, res) => {
    try {
      console.log('DEBUG: /api/doctor/me hit, user:', req.user);
      const doctorId = req.user.id;
      let doctor = await Doctor.findById(doctorId).select('-__v');
      if (!doctor && req.user && req.user.phoneNumber) {
        console.warn('[doctorController.getProfile] Doctor not found by id, attempting fallback lookup. token.phoneNumber:', req.user.phoneNumber);
        try {
          const rawPhone = String(req.user.phoneNumber || '');
          const digits = rawPhone.replace(/[^0-9]/g, '');
          const last10 = digits.slice(-10);
          // Try multiple matching strategies: exact, last10, +91last10, endsWith
          const orQueries = [
            { phoneNumber: rawPhone },
            { phoneNumber: last10 },
            { phoneNumber: `+91${last10}` },
            { phoneNumber: { $regex: `${last10}$` } }
          ];
          doctor = await Doctor.findOne({ $or: orQueries }).select('-__v');
          if (doctor) {
            console.log('[doctorController.getProfile] Found doctor by phone fallback, id:', doctor._id.toString(), 'storedPhone:', doctor.phoneNumber);
          } else {
            console.warn('[doctorController.getProfile] Fallback lookup did not find a doctor for last10:', last10);
          }
        } catch (lookupErr) {
          console.error('[doctorController.getProfile] Fallback lookup error:', lookupErr.message || lookupErr);
        }
      }
      if (!doctor) {
        return res.status(404).json({ message: 'Doctor not found.' });
      }
      res.json({ doctor });
    } catch (err) {
      res.status(500).json({ message: 'Failed to fetch profile', error: err.message });
    }
  },

  // Update doctor profile
  updateProfile: async (req, res) => {
    try {
      const doctorId = req.user.id;
      const updateFields = {};
      const allowedFields = ['fullName', 'specialization', 'clinicName', 'registrationNumber', 'email', 'profilePicture', 'status'];
      allowedFields.forEach(field => {
        if (req.body[field] !== undefined) updateFields[field] = req.body[field];
      });
      const doctor = await Doctor.findByIdAndUpdate(doctorId, updateFields, { new: true, runValidators: true }).select('-__v');
      if (!doctor) {
        return res.status(404).json({ message: 'Doctor not found.' });
      }
      res.json({ doctor });
    } catch (err) {
      res.status(500).json({ message: 'Failed to update profile', error: err.message });
    }
  },

  // Get all patients (for doctor dashboard)
  getAllPatients: async (req, res) => {
    try {
      const doctorId = req.user.id;
      const doctor = await Doctor.findById(doctorId).populate({
        path: 'referredPatients',
        select: 'fullName dateOfBirth gender medicalHistory status profilePicture phoneNumber referredBy referredDoctorName',
      });
      if (!doctor) {
        return res.status(404).json({ message: 'Doctor not found.' });
      }

      // Get all patients who have this doctor as referredBy
      const patients = await Patient.find({ referredBy: doctorId })
        .select('fullName dateOfBirth gender medicalHistory status profilePicture phoneNumber referredBy referredDoctorName referralNotes')
        .sort({ createdAt: -1 });

      // For each patient, calculate appointmentCount, lastVisit, and latestAppointment
      const patientsWithStats = await Promise.all(patients.map(async (patient) => {
        const patientObj = patient.toObject();

        // Count bookings across all models
        const bookingModels = [
          require('../models/Booking'),
          require('../models/HomeVisitBooking'),
          require('../models/OnlineBooking'),
          require('../models/OfflineBooking'),
          require('../models/OfflineAppointment')
        ];

        let totalBookings = 0;
        let lastVisit = null;
        let latestAppointment = null;

        for (const Model of bookingModels) {
          try {
            const bookings = await Model.find({ patientPhone: patient.phoneNumber })
              .select('date bookingDate createdAt physioName serviceType status time')
              .sort({ createdAt: -1 }); // Sort to get latest first
            totalBookings += bookings.length;

            // Find the latest date
            bookings.forEach(booking => {
              const date = booking.date || booking.bookingDate || booking.createdAt;
              if (date && (!lastVisit || new Date(date) > new Date(lastVisit))) {
                lastVisit = date;
                latestAppointment = {
                  date: date,
                  time: booking.time || 'N/A',
                  physioName: booking.physioName || 'N/A',
                  serviceType: booking.serviceType || 'N/A',
                  status: booking.status || 'unknown'
                };
              }
            });
          } catch (err) {
            console.warn(`Error fetching bookings for model ${Model.modelName}:`, err.message);
          }
        }

        patientObj.appointmentCount = totalBookings;
        patientObj.lastVisit = lastVisit;
        patientObj.latestAppointment = latestAppointment;
        patientObj.source = 'referred'; // Since they are referred by this doctor

        return patientObj;
      }));

      res.json({ patients: patientsWithStats });
    } catch (err) {
      res.status(500).json({ message: 'Failed to fetch all patients', error: err.message });
    }
  },
};
