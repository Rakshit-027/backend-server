const express = require('express');
const router = express.Router();
const Patient = require('../models/Patient');
const { uploadProfilePicture } = require('../config/s3Upload');
const { protect: auth } = require('../middleware/authMiddleware');

// Get patient profile
router.get('/patients/:phoneNumber', auth, async (req, res) => {
  try {
    const patient = await Patient.findOne({ phoneNumber: req.params.phoneNumber });
    if (!patient) {
      return res.status(404).json({ msg: 'Patient not found' });
    }
    res.json(patient);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// Update patient profile
router.put('/patients/:phoneNumber', auth, uploadProfilePicture.single('profilePicture'), async (req, res) => {
  // Defensive: ensure req.body is defined before destructuring
  const body = req.body || {};
  const {
    fullName,
    dateOfBirth,
    gender,
    profilePicture,
    medicalHistory,
    conditionDetails,
    addresses,
    emergencyContact,
    preferredLanguage,
    notificationPreferences,
    referredBy,
    referralNotes,
  } = body;

  const profileFields = {
    fullName,
    dateOfBirth,
    gender,
    profilePicture,
    medicalHistory,
    conditionDetails,
    addresses,
    emergencyContact,
    preferredLanguage,
    notificationPreferences,
    referredBy,
    referralNotes,
  };

  // If a file was uploaded via multer-s3, set profilePicture to the S3 URL
  if (req.file && req.file.location) {
    profileFields.profilePicture = req.file.location;
  }

  try {
    let patient = await Patient.findOne({ phoneNumber: req.params.phoneNumber });

    if (patient) {
      // Update
      patient = await Patient.findOneAndUpdate(
        { phoneNumber: req.params.phoneNumber },
        { $set: profileFields },
        { new: true }
      );
      // If referredBy is set, add to doctor's referredPatients
      if (referredBy) {
        const Doctor = require('../models/Doctor');
        const doctor = await Doctor.findById(referredBy);
        if (doctor && !doctor.referredPatients.includes(patient._id)) {
          doctor.referredPatients.push(patient._id);
          await doctor.save();
        }
        // Also set referredDoctorName if not set
        if (doctor && !patient.referredDoctorName) {
          patient.referredDoctorName = doctor.fullName;
          await patient.save();
        }
      }
      return res.json(patient);
    }

    // Create (include phoneNumber from params)
    const createFields = { ...profileFields, phoneNumber: req.params.phoneNumber, role: 'patient' };
    patient = new Patient(createFields);
    await patient.save();
    // If referredBy is set, add to doctor's referredPatients
    if (referredBy) {
      const Doctor = require('../models/Doctor');
      const doctor = await Doctor.findById(referredBy);
      if (doctor && !doctor.referredPatients.includes(patient._id)) {
        doctor.referredPatients.push(patient._id);
        await doctor.save();
      }
      // Set referredDoctorName
      if (doctor) {
        patient.referredDoctorName = doctor.fullName;
        await patient.save();
      }
    }
    res.json(patient);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// Save or update patient location (from mobile app)
router.post('/patients/:phoneNumber/location', auth, async (req, res) => {
  const { phoneNumber } = req.params;
  const { latitude, longitude, address, postalCode, city, state } = req.body || {};

  // Validate lat/lng presence and types
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return res.status(400).json({ success: false, error: 'latitude and longitude are required and must be numbers' });
  }

  try {
    let patient = await Patient.findOne({ phoneNumber });
    const locationObj = {
      type: 'Point',
      coordinates: [parseFloat(longitude), parseFloat(latitude)],
    };

    // Use provided address parts when available; keep empty strings only where acceptable
    // Provide non-empty defaults for required schema fields to avoid validation errors
    const addressEntry = {
      label: 'Home',
      addressLine: (address && String(address).trim()) ? String(address).trim() : 'Unknown address',
      city: (city && String(city).trim()) ? String(city).trim() : 'Unknown',
      state: (state && String(state).trim()) ? String(state).trim() : 'Unknown',
      postalCode: (postalCode && String(postalCode).trim()) ? String(postalCode).trim() : '',
      location: locationObj,
    };

    if (patient) {
      // Replace first address or push
      if (Array.isArray(patient.addresses) && patient.addresses.length > 0) {
        patient.addresses[0] = addressEntry;
      } else {
        patient.addresses = [addressEntry];
      }
      // Also set top-level location for easier queries
      try {
        patient.location = locationObj;
      } catch (e) {
        console.warn('Could not set top-level patient.location:', e && e.message ? e.message : e);
      }
      await patient.save();
      return res.json({ success: true, message: 'Location saved', patient });
    }

    // Create patient record with minimal fields
    patient = new Patient({ phoneNumber, fullName: 'Unknown', role: 'patient', addresses: [addressEntry] });
    // Set top-level location for the newly created patient
    try { patient.location = locationObj; } catch (e) { }
    await patient.save();
    res.json({ success: true, message: 'Patient created with location', patient });
  } catch (err) {
    console.error('Error saving patient location:', err && err.stack ? err.stack : err);
    res.status(500).json({ success: false, error: `Failed to save location: ${err.message || String(err)}` });
  }
});

module.exports = router;
