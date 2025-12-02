const express = require('express');
const router = express.Router();
const Physiotherapist = require('../models/Physiotherapist');
const Booking = require('../models/Booking');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');
const OfflineBooking = require('../models/OfflineBooking');
const Patient = require('../models/Patient');
const physioController = require('../controllers/physioController');
const auth = require('../middleware/authMiddleware');
const { calculateDistance } = require('../services/distanceService');

// Get Nearby Physiotherapists
router.get('/physiotherapists', async (req, res) => {
  const { lat, lng, language, specialization } = req.query;

  try {
    // Support both new `applicationStatus` and legacy `status` fields
    let query = {
      $or: [
        { applicationStatus: 'verified' },
        { status: 'verified' },
        { status: 'active' }
      ]
    };

    if (language) {
      query.languagesSpoken = { $in: [new RegExp(language, 'i')] };
    }
    if (specialization) {
      query.specializations = { $in: [new RegExp(specialization, 'i')] };
    }

    const physios = await Physiotherapist.find(query);

    // Normalize location into { lat, lng } from multiple possible shapes
    const normalized = physios.map(p => {
      const obj = p.toObject ? p.toObject() : { ...p };
      // Backwards compatibility: expose `experience` field expected by frontend
      if (obj.yearsOfExperience && !obj.experience) obj.experience = obj.yearsOfExperience;
      else if (!obj.experience) obj.experience = obj.yearsOfExperience || 0;
      let loc = null;
      if (obj.location) {
        // shape: { lat, lng }
        if (typeof obj.location.lat === 'number' && typeof obj.location.lng === 'number') {
          loc = { lat: obj.location.lat, lng: obj.location.lng };
        }
        // GeoJSON shape: { type: 'Point', coordinates: [lng, lat] }
        else if (obj.location.coordinates && Array.isArray(obj.location.coordinates) && obj.location.coordinates.length >= 2) {
          loc = { lat: obj.location.coordinates[1], lng: obj.location.coordinates[0] };
        }
      }
      // legacy flat fields
      if (!loc && typeof obj.lat === 'number' && typeof obj.lng === 'number') {
        loc = { lat: obj.lat, lng: obj.lng };
      }

      obj._normalizedLocation = loc; // may be null
      return obj;
    });

    // Separate physios with and without location
    let withLocation = normalized.filter(d => d._normalizedLocation && d._normalizedLocation.lat != null && d._normalizedLocation.lng != null);
    const withoutLocation = normalized.filter(d => !d._normalizedLocation);

    if (lat && lng) {
      withLocation = withLocation.map(data => ({
        ...data,
        distance: calculateDistance(parseFloat(lat), parseFloat(lng), data._normalizedLocation.lat, data._normalizedLocation.lng),
      }));
      withLocation.sort((a, b) => a.distance - b.distance);
    }

    // Append physios without location at the end so UI still shows them
    const physiosWithDistance = [...withLocation, ...withoutLocation];

    console.log(`Returning ${physiosWithDistance.length} physiotherapists (${withLocation.length} with location${lat && lng ? ', sorted by distance' : ''})`);
    // Ensure returned objects include `experience` for compatibility
    const mapped = physiosWithDistance.map(p => {
      if (p.yearsOfExperience && !p.experience) p.experience = p.yearsOfExperience;
      if (!p.experience) p.experience = p.yearsOfExperience || 0;
      return p;
    });
    res.json(mapped);
  } catch (error) {
    console.error(`Error fetching physiotherapists:`, error.message);
    res.status(500).json({ success: false, error: `Failed to fetch physiotherapists: ${error.message}` });
  }
});

// Get Available Physiotherapists (filtered for booking types)
router.get('/available', async (req, res) => {
  const { bookingType, latitude, longitude, lat, lng, language, specialization } = req.query;
  try {
    // Support both new `applicationStatus` and legacy `status` fields
    let query = {
      $or: [
        { applicationStatus: 'verified' },
        { status: 'verified' },
        { status: 'active' }
      ]
    };

    if (language) {
      query.languagesSpoken = { $in: [new RegExp(language, 'i')] };
    }
    if (specialization) {
      query.specializations = { $in: [new RegExp(specialization, 'i')] };
    }

    // For online consultations only return physiotherapists who accept online consultations
    if (String(bookingType).toLowerCase() === 'online_consultation') {
      query.acceptsOnlineConsultation = true;
    }

    const physios = await Physiotherapist.find(query);

    const normalized = physios.map(p => {
      const obj = p.toObject ? p.toObject() : { ...p };
      if (obj.yearsOfExperience && !obj.experience) obj.experience = obj.yearsOfExperience;
      else if (!obj.experience) obj.experience = obj.yearsOfExperience || 0;
      let loc = null;
      if (obj.location) {
        if (typeof obj.location.lat === 'number' && typeof obj.location.lng === 'number') loc = { lat: obj.location.lat, lng: obj.location.lng };
        else if (obj.location.coordinates && Array.isArray(obj.location.coordinates) && obj.location.coordinates.length >= 2) loc = { lat: obj.location.coordinates[1], lng: obj.location.coordinates[0] };
      }
      if (!loc && typeof obj.lat === 'number' && typeof obj.lng === 'number') loc = { lat: obj.lat, lng: obj.lng };
      obj._normalizedLocation = loc;
      return obj;
    });

    let withLocation = normalized.filter(d => d._normalizedLocation && d._normalizedLocation.lat != null && d._normalizedLocation.lng != null);
    const withoutLocation = normalized.filter(d => !d._normalizedLocation);

    const effectiveLat = lat || latitude;
    const effectiveLng = lng || longitude;
    if (effectiveLat && effectiveLng) {
      withLocation = withLocation.map(data => ({
        ...data,
        distance: calculateDistance(parseFloat(effectiveLat), parseFloat(effectiveLng), data._normalizedLocation.lat, data._normalizedLocation.lng),
      }));
      withLocation.sort((a, b) => a.distance - b.distance);
    }

    const physiosWithDistance = [...withLocation, ...withoutLocation];
    const mapped = physiosWithDistance.map(p => {
      if (p.yearsOfExperience && !p.experience) p.experience = p.yearsOfExperience;
      if (!p.experience) p.experience = p.yearsOfExperience || 0;
      return p;
    });

    return res.json({ success: true, data: mapped });
  } catch (error) {
    console.error('Error in /available:', error.message || error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Get Physiotherapist Profile
router.get('/physiotherapist/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  try {
    const profile = await Physiotherapist.findOne({ phoneNumber });
    if (profile) {
      const obj = profile.toObject ? profile.toObject() : { ...profile };
      // Backwards compatibility: expose `experience` prop
      if (obj.yearsOfExperience && !obj.experience) obj.experience = obj.yearsOfExperience;
      else if (!obj.experience) obj.experience = obj.yearsOfExperience || 0;
      res.json(obj);
    } else {
      res.status(404).json({ success: false, error: 'Physiotherapist not found' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get Physiotherapist Bookings
router.get('/physiotherapist/:phoneNumber/bookings', async (req, res) => {
  const { phoneNumber } = req.params;
  try {
    // Fetch across different booking collections
    const [legacyBookings, homeVisits, onlineBookings, offlineBookings] = await Promise.all([
      Booking.find({ physioPhone: phoneNumber }),
      HomeVisitBooking.find({ physioPhone: phoneNumber }),
      OnlineBooking.find({ physioPhone: phoneNumber }),
      OfflineBooking.find({ physioPhone: phoneNumber }),
    ]);

    const allBookings = [];

    // Normalize legacy bookings
    for (const b of legacyBookings) {
      const obj = b.toObject();
      const serviceToken = obj.serviceType || obj.bookingType || 'appointment';
      let serviceLabel = 'General';
      if (String(serviceToken).toLowerCase().includes('home')) serviceLabel = 'Home visit';
      else if (String(serviceToken).toLowerCase().includes('online')) serviceLabel = 'Online consultation';
      else if (String(serviceToken).toLowerCase().includes('offline')) serviceLabel = 'Offline appointment';
      allBookings.push({
        ...obj,
        bookingType: obj.bookingType || 'appointment',
        serviceType: serviceToken,
        serviceLabel,
        completedSessions: obj.completedSessions || [],
        progressForm: obj.progressForm || null,
        parentPackageBookingId: obj.parentPackageBookingId || null,
      });
    }

    // Normalize home visit bookings
    for (const hv of homeVisits) {
      const obj = hv.toObject();
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'home_visit',
        date: obj.bookingDate,
        bookingDate: obj.bookingDate,
        timeSlot: obj.timeSlot,
        time: obj.timeSlot,
        patientName: obj.patientName,
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioId: obj.physioId,
        physioName: obj.physioName,
        status: obj.status,
        packageType: obj.packageType,
        totalAmount: obj.totalAmount || obj.estimatedAmount || obj.sessionFee || 0,
        estimatedAmount: obj.estimatedAmount || obj.totalAmount || obj.sessionFee || 0,
        // Provide a unified 'charges' field for UI consistency
        charges: obj.charges || obj.totalAmount || obj.estimatedAmount || obj.sessionFee || 0,
        duration: obj.duration || obj.numberOfSessions || 1,
        problemDescription: obj.problemDescription,
        location: obj.location || null,
        patientProfilePicture: obj.patientProfilePicture || null,
        serviceType: obj.bookingType || 'home_visit',
        serviceLabel: 'Home visit',
        paymentMethod: obj.paymentMethod || 'cash',
        completedSessions: obj.completedSessions || [],
        progressForm: obj.progressForm || null,
        parentPackageBookingId: obj.parentPackageBookingId || null,
      });
    }

    // Normalize online bookings
    for (const ob of onlineBookings) {
      const obj = ob.toObject();
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'online_consultation',
        date: obj.bookingDate,
        bookingDate: obj.bookingDate,
        timeSlot: obj.timeSlot,
        time: obj.timeSlot,
        patientName: obj.patientName,
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioId: obj.physioId,
        physioName: obj.physioName,
        status: obj.status,
        packageType: obj.packageType,
        totalAmount: obj.totalAmount || obj.estimatedAmount || obj.consultationFee || obj.sessionFee || 0,
        estimatedAmount: obj.estimatedAmount || obj.totalAmount || obj.consultationFee || 0,
        // Provide a unified 'charges' field for UI consistency
        charges: obj.charges || obj.totalAmount || obj.consultationFee || obj.sessionFee || 0,
        duration: obj.duration || obj.numberOfSessions || 30,
        problemDescription: obj.problemDescription,
        patientProfilePicture: obj.patientProfilePicture || null,
        serviceType: obj.bookingType || 'online_consultation',
        serviceLabel: 'Online consultation',
        meetingLink: obj.meetingLink || null,
        paymentMethod: 'online', // Online bookings always have online payment
        completedSessions: obj.completedSessions || [],
        progressForm: obj.progressForm || null,
        parentPackageBookingId: obj.parentPackageBookingId || null,
      });
    }

    // Normalize offline bookings
    for (const off of offlineBookings) {
      const obj = off.toObject();
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'offline_appointment',
        date: obj.bookingDate,
        bookingDate: obj.bookingDate,
        timeSlot: obj.timeSlot,
        time: obj.timeSlot,
        patientName: obj.patientName,
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioId: obj.physioId,
        physioName: obj.physioName,
        status: obj.status,
        packageType: obj.packageType,
        totalAmount: obj.totalAmount || obj.estimatedAmount || obj.consultationFee || 0,
        estimatedAmount: obj.estimatedAmount || obj.totalAmount || obj.consultationFee || 0,
        // Unified 'charges' field
        charges: obj.charges || obj.totalAmount || obj.estimatedAmount || obj.consultationFee || 0,
        duration: obj.duration || 1,
        clinicAddress: obj.clinicAddress,
        clinicLocation: obj.clinicLocation || obj.location || null,
        patientProfilePicture: obj.patientProfilePicture || null,
        serviceType: obj.bookingType || 'offline_appointment',
        serviceLabel: 'Offline appointment',
        paymentMethod: obj.paymentMethod || 'cash',
        completedSessions: obj.completedSessions || [],
        progressForm: obj.progressForm || null,
        parentPackageBookingId: obj.parentPackageBookingId || null,
      });
    }

    // Enrich with patient info (name, gender) where available
    const enriched = await Promise.all(allBookings.map(async (booking) => {
      try {
        const patient = booking.patientPhone ? await Patient.findOne({ phoneNumber: booking.patientPhone }) : null;
        return {
          ...booking,
          patientName: booking.patientName || (patient ? patient.fullName : 'Unknown Patient'),
          patientGender: patient ? patient.gender : 'Not specified',
        };
      } catch (e) {
        return booking;
      }
    }));

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});


// Update Physiotherapist Profile
router.put('/physiotherapist/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  const updateData = req.body;
  console.log('PUT /physiotherapist/:phoneNumber called with:', phoneNumber, updateData);
  try {
    const updated = await Physiotherapist.findOneAndUpdate(
      { phoneNumber },
      updateData,
      { new: true }
    );
    if (updated) {
      res.json(updated);
    } else {
      res.status(404).json({ success: false, error: 'Physiotherapist not found' });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Save progress for appointment (physio)
router.post('/progress', auth.protect, auth.checkRole('physiotherapist'), physioController.saveProgress);

module.exports = router;
