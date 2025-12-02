const express = require('express');
const path = require('path');
const router = express.Router();
const Booking = require('../models/Booking');
const bookingController = require('../controllers/bookingController');
const NotificationService = require('../services/notificationService');
const auth = require('../middleware/authMiddleware');
const { PackagePrice, getPackagePrice } = require('../models/PhysiotherapyPackages');
const pricingService = require('../services/pricingService');

// Helper: format value to YYYY-MM-DD if possible
const formatDateYYYYMMDD = (value) => {
  if (!value) return null;
  const dt = new Date(value);
  if (isNaN(dt.getTime())) return null;
  return dt.toISOString().split('T')[0];
};

// Get a single booking by ID (searches across all booking models)
router.get('/booking/:bookingId', async (req, res) => {
  try {
    const { bookingId } = req.params;
    
    // Search across all booking models
    let booking = null;
    let modelName = '';
    
    // Try legacy Booking first
    booking = await Booking.findById(bookingId);
    if (booking) modelName = 'Booking';
    
    // Try HomeVisitBooking
    if (!booking) {
      const HomeVisitBooking = require('../models/HomeVisitBooking');
      booking = await HomeVisitBooking.findById(bookingId);
      if (booking) modelName = 'HomeVisitBooking';
    }
    
    // Try OnlineBooking
    if (!booking) {
      const OnlineBooking = require('../models/OnlineBooking');
      booking = await OnlineBooking.findById(bookingId);
      if (booking) modelName = 'OnlineBooking';
    }
    
    // Try OfflineBooking
    if (!booking) {
      const OfflineBooking = require('../models/OfflineBooking');
      booking = await OfflineBooking.findById(bookingId);
      if (booking) modelName = 'OfflineBooking';
    }
    
    // Try OfflineAppointment
    if (!booking) {
      const OfflineAppointment = require('../models/OfflineAppointment');
      booking = await OfflineAppointment.findById(bookingId);
      if (booking) modelName = 'OfflineAppointment';
    }
    
    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }
    
    // Return the booking data
    const bookingData = booking.toObject ? booking.toObject() : booking;
    res.json({ success: true, data: bookingData });
  } catch (error) {
    console.error('Error fetching booking:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Book Appointment
router.post('/book-appointment', async (req, res) => {
  console.log('--- /book-appointment endpoint hit ---');
  const { patientPhone, physioPhone, date, time, duration, charges, serviceType, paymentMethod, paymentId } = req.body;
  console.log('Received booking payload:', req.body);
  Object.entries({ patientPhone, physioPhone, date, time, duration, charges, serviceType }).forEach(([key, value]) => {
    console.log(`Field: ${key}, Value: ${value}, Type: ${typeof value}`);
  });
  if (!patientPhone || !physioPhone || !date || !time || !duration || !charges || !serviceType) {
    const missingFields = [];
    if (!patientPhone) missingFields.push('patientPhone');
    if (!physioPhone) missingFields.push('physioPhone');
    if (!date) missingFields.push('date');
    if (!time) missingFields.push('time');
    if (!duration) missingFields.push('duration');
    if (!charges) missingFields.push('charges');
    if (!serviceType) missingFields.push('serviceType');
    console.error(`Missing fields in book-appointment: ${missingFields.join(', ')} | Payload: ${JSON.stringify(req.body)}`);
    return res.status(400).json({ success: false, error: `Missing fields: ${missingFields.join(', ')}` });
  }
  if (isNaN(parseFloat(duration)) || parseFloat(duration) <= 0) {
    console.error(`Invalid duration: ${duration} | Payload: ${JSON.stringify(req.body)}`);
    return res.status(400).json({ success: false, error: 'Duration must be a positive number' });
  }
  if (isNaN(parseFloat(charges)) || parseFloat(charges) <= 0) {
    console.error(`Invalid charges: ${charges} | Payload: ${JSON.stringify(req.body)}`);
    return res.status(400).json({ success: false, error: 'Charges must be a positive number' });
  }
  try {
    // Determine payment status based on payment method
    let paymentStatus = 'pending';
    if (paymentMethod === 'online' && paymentId) {
      paymentStatus = 'done'; // Online payment successful
    } else if (paymentMethod === 'cash') {
      paymentStatus = 'pending'; // Cash payment to be confirmed by physiotherapist
    }

    const booking = new Booking({
      patientPhone,
      physioPhone,
      date,
      time,
      duration: parseFloat(duration),
      charges: parseFloat(charges),
      serviceType,
      paymentMethod: paymentMethod || 'cash',
      paymentStatus,
      paymentId: paymentId || null,
    });
    await booking.save();
    console.log(`Appointment booked: ${patientPhone} with ${physioPhone}`);
    res.json({ success: true });
  } catch (error) {
    console.error(`Error booking appointment for ${patientPhone || 'unknown'}:`, error.message, '| Payload:', JSON.stringify(req.body));
    res.status(500).json({ success: false, error: `Failed to book appointment: ${error.message}` });
  }
});

// Razorpay order creation for online payment
router.post('/create-razorpay-order', bookingController.createRazorpayOrder);

// Razorpay checkout URL creation for web browser
router.post('/create-razorpay-checkout-url', bookingController.createRazorpayCheckoutUrl);

// Verify Razorpay payment
router.post('/verify-payment', bookingController.verifyPayment);

// Serve Razorpay checkout page
router.get('/razorpay-checkout', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/razorpay-checkout.html'));
});

router.get('/patient-appointments/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  try {
    // Log incoming request for debugging
    console.log('[GET /patient-appointments] phoneNumber param:', phoneNumber);
    // Normalize phone number search to match both forms
    const normalizedPhone = String(phoneNumber || '').trim();
    const last10 = normalizedPhone.replace(/[^0-9]/g, '').slice(-10);
    const phoneQuery = [{ patientPhone: normalizedPhone }, { patientPhone: last10 }];

    // Gather bookings across multiple models
    // Execute model queries individually to isolate errors and log each result
    let legacyBookings = [], homeVisits = [], onlineBookings = [], offlineBookings = [], offlineAppointments = [];
    try { legacyBookings = await Booking.find({ $or: phoneQuery }); } catch (e) { console.error('Error querying Booking:', e); }
    try { homeVisits = await require('../models/HomeVisitBooking').find({ $or: phoneQuery }); } catch (e) { console.error('Error querying HomeVisitBooking:', e); }
    try { onlineBookings = await require('../models/OnlineBooking').find({ $or: phoneQuery }); } catch (e) { console.error('Error querying OnlineBooking:', e); }
    try { offlineBookings = await require('../models/OfflineBooking').find({ $or: phoneQuery }); } catch (e) { console.error('Error querying OfflineBooking:', e); }
    try { offlineAppointments = await require('../models/OfflineAppointment').find({ $or: phoneQuery }); } catch (e) { console.error('Error querying OfflineAppointment:', e); }
    console.log('[GET /patient-appointments] counts -> legacy:', (legacyBookings||[]).length, 'home:', (homeVisits||[]).length, 'online:', (onlineBookings||[]).length, 'offline:', (offlineBookings||[]).length, 'offlineAppts:', (offlineAppointments||[]).length);

    const allBookings = [];

    // Normalize legacy bookings (Booking)
    for (const b of legacyBookings) {
      const obj = b.toObject ? b.toObject() : b;
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'appointment',
        date: obj.date,
        time: obj.time,
        patientName: obj.patientName || obj.patientFullName || '',
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioName: obj.physioName || '',
        status: obj.status,
        packageType: obj.packageType || 'perConsultation',
        charges: obj.charges || 0,
        serviceType: obj.serviceType || '',
        createdAt: obj.createdAt,
      });
    }

    // Home visits
    for (const hv of homeVisits) {
      const obj = hv.toObject ? hv.toObject() : hv;
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'home_visit',
        date: formatDateYYYYMMDD(obj.bookingDate) || formatDateYYYYMMDD(obj.date),
        time: obj.timeSlot || obj.time || null,
        patientName: obj.patientName || '',
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioName: obj.physioName || '',
        status: obj.status,
        packageType: obj.packageType || 'perConsultation',
        charges: obj.charges || obj.totalAmount || obj.estimatedAmount || obj.sessionFee || 0,
        serviceType: obj.bookingType || 'home_visit',
        createdAt: obj.createdAt,
      });
    }

    // Online bookings
    for (const ob of onlineBookings) {
      const obj = ob.toObject ? ob.toObject() : ob;
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'online_consultation',
        date: formatDateYYYYMMDD(obj.bookingDate) || formatDateYYYYMMDD(obj.date),
        time: obj.timeSlot || obj.time || null,
        patientName: obj.patientName || '',
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioName: obj.physioName || '',
        status: obj.status,
        packageType: obj.packageType || 'perConsultation',
        charges: obj.charges || obj.totalAmount || obj.estimatedAmount || obj.consultationFee || 0,
        serviceType: obj.bookingType || 'online_consultation',
        meetingLink: obj.meetingLink || null,
        createdAt: obj.createdAt,
      });
    }

    // Offline bookings
    for (const off of offlineBookings) {
      const obj = off.toObject ? off.toObject() : off;
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'offline_appointment',
        date: formatDateYYYYMMDD(obj.bookingDate) || formatDateYYYYMMDD(obj.date),
        time: obj.timeSlot || obj.time || null,
        patientName: obj.patientName || '',
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone,
        physioName: obj.physioName || '',
        status: obj.status,
        packageType: obj.packageType || 'perConsultation',
        charges: obj.charges || obj.totalAmount || obj.estimatedAmount || obj.consultationFee || 0,
        serviceType: obj.bookingType || 'offline_appointment',
        createdAt: obj.createdAt,
      });
    }

    // Offline appointments (center-based)
    for (const off of offlineAppointments) {
      const obj = off.toObject ? off.toObject() : off;
      allBookings.push({
        _id: obj._id,
        bookingType: obj.bookingType || 'offline_appointment',
        date: formatDateYYYYMMDD(obj.bookingDate) || formatDateYYYYMMDD(obj.date),
        time: obj.timeSlot || obj.time || null,
        patientName: obj.patientName || '',
        patientPhone: obj.patientPhone,
        physioPhone: obj.physioPhone || null,
        physioName: obj.physioName || '',
        status: obj.status,
        packageType: obj.packageType || 'perConsultation',
        charges: obj.charges || obj.totalAmount || obj.estimatedAmount || obj.consultationFee || 0,
        serviceType: obj.bookingType || 'offline_appointment',
        createdAt: obj.createdAt,
      });
    }

    // Sort by date ascending
    allBookings.sort((a, b) => {
      const da = a.date ? new Date(a.date) : new Date(a.createdAt);
      const db = b.date ? new Date(b.date) : new Date(b.createdAt);
      return da - db;
    });

    res.json(allBookings);
  } catch (error) {
    console.error('Error fetching patient appointments:', error.message || error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/update-appointment-status', auth.protect, auth.checkRole('physiotherapist', 'admin'), async (req, res) => {
  const { bookingId, status, bookingType } = req.body;
  if (!bookingId || !status) {
    return res.status(400).json({ success: false, error: 'Booking ID and status are required' });
  }
  try {
    // Determine which collection contains this booking
    let modelFound = null;
    let bookingDoc = null;
    if (bookingType) {
      const type = String(bookingType).toLowerCase();
      if (type === 'home_visit' || type === 'homevisit') {
        const HomeVisitBooking = require('../models/HomeVisitBooking');
        bookingDoc = await HomeVisitBooking.findById(bookingId);
        modelFound = 'home';
      } else if (type === 'online_consultation' || type === 'onlineconsultation' || type === 'online') {
        const OnlineBooking = require('../models/OnlineBooking');
        bookingDoc = await OnlineBooking.findById(bookingId);
        modelFound = 'online';
      } else if (type === 'offline_appointment' || type === 'offline') {
        // offline could be OfflineBooking (physio-based) or OfflineAppointment (center-based). We'll try both.
        const OfflineBooking = require('../models/OfflineBooking');
        const OfflineAppointment = require('../models/OfflineAppointment');
        bookingDoc = (await OfflineBooking.findById(bookingId)) || (await OfflineAppointment.findById(bookingId));
        modelFound = 'offline';
      } else {
        // Fallback to legacy Booking
        bookingDoc = await Booking.findById(bookingId);
        modelFound = 'legacy';
      }
    } else {
      // Search across models in order
      bookingDoc = await Booking.findById(bookingId);
      if (!bookingDoc) {
        const HomeVisitBooking = require('../models/HomeVisitBooking');
        bookingDoc = await HomeVisitBooking.findById(bookingId);
        if (bookingDoc) modelFound = 'home';
      } else modelFound = 'legacy';
      if (!bookingDoc) {
        const OnlineBooking = require('../models/OnlineBooking');
        bookingDoc = await OnlineBooking.findById(bookingId);
        if (bookingDoc) modelFound = 'online';
      }
      if (!bookingDoc) {
        const OfflineBooking = require('../models/OfflineBooking');
        bookingDoc = await OfflineBooking.findById(bookingId);
        if (bookingDoc) modelFound = 'offline';
      }
      if (!bookingDoc) {
        const OfflineAppointment = require('../models/OfflineAppointment');
        bookingDoc = await OfflineAppointment.findById(bookingId);
        if (bookingDoc) modelFound = 'offline_appointment';
      }
      // If still not found, leave bookingDoc null
    }
    if (!bookingDoc) {
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }
    // Authorization: ensure the caller is either admin or the assigned physiotherapist
    try {
      const callerRole = req.user?.role || '';
      const callerPhone = req.user?.phoneNumber || '';
      const callerId = req.user?.id || req.user?._id || '';
      if (callerRole !== 'admin') {
        const physioPhone = String(bookingDoc.physioPhone || bookingDoc.physio?.phone || bookingDoc.physio?.phoneNumber || '').replace(/[^0-9]/g, '');
        const normalizedCallerPhone = String(callerPhone || '').replace(/[^0-9]/g, '');
        if (physioPhone && normalizedCallerPhone && physioPhone.slice(-10) !== normalizedCallerPhone.slice(-10) && String(bookingDoc.physioId || bookingDoc.physio?._id || '') !== String(callerId || '')) {
          return res.status(403).json({ success: false, error: 'Not authorized to update status for this booking' });
        }
      }
    } catch (authErr) {
      console.warn('[update-appointment-status] Could not validate caller authorization', authErr.message || authErr);
    }
    console.log(`[update-appointment-status] Found booking in model: ${modelFound || 'unknown'} id: ${bookingId}. Updating status to: ${status}`);
    // Update status field(s)
    if (String(modelFound).startsWith('home') || (bookingDoc.bookingType && bookingDoc.bookingType === 'home_visit')) {
      bookingDoc.status = status;
    } else if (String(modelFound).startsWith('online') || (bookingDoc.bookingType && bookingDoc.bookingType === 'online_consultation')) {
      bookingDoc.status = status;
    } else if (String(modelFound).startsWith('offline') || (bookingDoc.bookingType && bookingDoc.bookingType && bookingDoc.bookingType.includes('offline'))) {
      bookingDoc.status = status;
    } else {
      // generic Booking model
      bookingDoc.status = status;
    }
    await bookingDoc.save();
    // If the booking was confirmed, trigger notifications
    if (String(status).toLowerCase() === 'confirmed') {
      try {
        const NotificationService = require('../services/notificationService');
        await NotificationService.sendAppointmentConfirmation(bookingDoc);
      } catch (notifErr) {
        console.error('[update-appointment-status] Error sending confirmation notifications:', notifErr.message || notifErr);
      }
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Physiotherapist confirms an online appointment by providing a meet link
router.post('/appointments/:bookingId/confirm-online', auth.protect, auth.checkRole('physiotherapist'), async (req, res) => {
  try {
    const bookingId = req.params.bookingId;
    const { meet_link } = req.body || {};
    const meetLinkVal = (meet_link || req.body.meet_link || '').trim();
    if (!meetLinkVal) {
      return res.status(400).json({ success: false, error: 'meet_link is required' });
    }
    // Basic validation for Google Meet link
    const isValid = (l) => { if (!l) return false; const t = String(l).trim(); return /^(?:https?:\/\/)?(?:www\.)?meet\.google\.com\/.+$/i.test(t); };
    if (!isValid(meetLinkVal)) return res.status(400).json({ success: false, error: 'Invalid meet_link' });

    const OnlineBooking = require('../models/OnlineBooking');
    const Booking = require('../models/Booking');
    const HomeVisitBooking = require('../models/HomeVisitBooking');
    // Try OnlineBooking first; fallback to legacy Booking or HomeVisitBooking if not found
    let booking = await OnlineBooking.findById(bookingId);
    let bookingModel = 'online';
    if (!booking) {
      booking = await Booking.findById(bookingId);
      bookingModel = booking ? 'legacy' : bookingModel;
    }
    if (!booking) {
      booking = await HomeVisitBooking.findById(bookingId);
      bookingModel = booking ? 'home' : bookingModel;
    }
    if (!booking) return res.status(404).json({ success: false, error: 'Booking not found' });
    // Authorization: ensure the caller is the assigned physiotherapist or an admin
    try {
      const callerRole = req.user?.role || '';
      const callerPhone = req.user?.phoneNumber || '';
      const callerId = req.user?.id || req.user?._id || '';
      if (callerRole !== 'admin') {
        const physioPhone = String(booking.physioPhone || '').replace(/[^0-9]/g, '');
        const normalizedCallerPhone = String(callerPhone || '').replace(/[^0-9]/g, '');
        if (physioPhone && normalizedCallerPhone && physioPhone.slice(-10) !== normalizedCallerPhone.slice(-10) && String(booking.physioId || '') !== String(callerId || '')) {
          return res.status(403).json({ success: false, error: 'Not authorized to confirm this booking' });
        }
      }
    } catch (authErr) {
      console.warn('[confirm-online] Could not validate caller authorization', authErr.message || authErr);
    }

    booking.meetingLink = meetLinkVal;
    booking.status = 'confirmed';
    booking.confirmedAt = new Date();
    await booking.save();
    console.log(`[confirm-online] Booking ${booking._id} (model: ${bookingModel}) updated with meetingLink: ${booking.meetingLink}`);
    console.log(`[confirm-online] Booking ${booking._id} updated with meetingLink: ${booking.meetingLink}`);

    // Send notifications (push & whatsapp)
    const NotificationService = require('../services/notificationService');
    try {
      const result = await NotificationService.sendAppointmentConfirmation(booking);
      console.log('[confirm-online] NotificationService result:', !!result);
    } catch (err) {
      console.error('Error sending appointment confirmation after confirm-online:', err);
    }

    // Return the updated booking for immediate client-side UI refresh
    res.json({ success: true, message: 'Online appointment confirmed', booking: booking.toObject() });
  } catch (err) {
    console.error('Error in confirm-online:', err);
    res.status(500).json({ success: false, error: err.message || 'Server error' });
  }
});

// Resend WhatsApp template for an appointment (patient-focused)
router.post('/appointments/:bookingId/resend-whatsapp', auth.protect, auth.checkRole('physiotherapist'), async (req, res) => {
  try {
    const bookingId = req.params.bookingId;
    const OnlineBooking = require('../models/OnlineBooking');
    let booking = await OnlineBooking.findById(bookingId);
    if (!booking) {
      // try other booking models too (fallback)
      const Booking = require('../models/Booking');
      const HomeVisitBooking = require('../models/HomeVisitBooking');
      booking = await Booking.findById(bookingId) || await HomeVisitBooking.findById(bookingId);
    }
    if (!booking) return res.status(404).json({ success: false, error: 'Booking not found' });
    try {
      const callerRole = req.user?.role || '';
      const callerPhone = req.user?.phoneNumber || '';
      const callerId = req.user?.id || req.user?._id || '';
      if (callerRole !== 'admin') {
        const physioPhone = String(booking.physioPhone || '').replace(/[^0-9]/g, '');
        const normalizedCallerPhone = String(callerPhone || '').replace(/[^0-9]/g, '');
        if (physioPhone && normalizedCallerPhone && physioPhone.slice(-10) !== normalizedCallerPhone.slice(-10) && String(booking.physioId || '') !== String(callerId || '')) {
          return res.status(403).json({ success: false, error: 'Not authorized to resend WhatsApp for this booking' });
        }
      }
    } catch (authErr) {}

    const NotificationService = require('../services/notificationService');
    try {
      // Use existing sendAppointmentConfirmation which will send WhatsApp template as configured
      await NotificationService.sendAppointmentConfirmation(booking);
      return res.json({ success: true, message: 'WhatsApp message resend attempted' });
    } catch (err) {
      console.error('Error in resend-whatsapp:', err);
      return res.status(500).json({ success: false, error: 'Failed to resend WhatsApp' });
    }
  } catch (err) {
    console.error('Error in resend-whatsapp route:', err);
    res.status(500).json({ success: false, error: err.message || 'Server error' });
  }
});

// Update payment status (for physiotherapists to mark cash payments as received)
router.post('/update-payment-status', auth.protect, auth.checkRole('physiotherapist', 'admin'), async (req, res) => {
  const { bookingId, paymentStatus, bookingType } = req.body;
  console.log('Payment status update request:', req.body);
  
  if (!bookingId || !paymentStatus) {
    return res.status(400).json({ success: false, error: 'Booking ID and payment status are required' });
  }
  
  if (!['pending', 'done', 'failed', 'paid'].includes(paymentStatus)) {
    return res.status(400).json({ success: false, error: 'Invalid payment status' });
  }
  
  try {
    // Find booking in correct collection (support new booking models)
    let booking = null;
    let modelFound = null;
    if (bookingType) {
      const type = String(bookingType).toLowerCase();
      if (type === 'home_visit' || type === 'homevisit') {
        const HomeVisitBooking = require('../models/HomeVisitBooking');
        booking = await HomeVisitBooking.findById(bookingId);
      } else if (type === 'online_consultation' || type === 'onlineconsultation' || type === 'online') {
        const OnlineBooking = require('../models/OnlineBooking');
        booking = await OnlineBooking.findById(bookingId);
      } else if (type === 'offline_appointment' || type === 'offline') {
        const OfflineBooking = require('../models/OfflineBooking');
        booking = await OfflineBooking.findById(bookingId);
        if (!booking) {
          const OfflineAppointment = require('../models/OfflineAppointment');
          booking = await OfflineAppointment.findById(bookingId);
        }
      } else {
        booking = await Booking.findById(bookingId);
      }
    } else {
      booking = await Booking.findById(bookingId) || await require('../models/HomeVisitBooking').findById(bookingId) || await require('../models/OnlineBooking').findById(bookingId) || await require('../models/OfflineBooking').findById(bookingId) || await require('../models/OfflineAppointment').findById(bookingId);
    }
    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }
    // Authorization: ensure the caller is admin or the assigned physiotherapist
    try {
      const callerRole = req.user?.role || '';
      const callerPhone = req.user?.phoneNumber || '';
      const callerId = req.user?.id || req.user?._id || '';
      if (callerRole !== 'admin') {
        const physioPhone = String(booking.physioPhone || booking.physio?.phone || booking.physio?.phoneNumber || '').replace(/[^0-9]/g, '');
        const normalizedCallerPhone = String(callerPhone || '').replace(/[^0-9]/g, '');
        if (physioPhone && normalizedCallerPhone && physioPhone.slice(-10) !== normalizedCallerPhone.slice(-10) && String(booking.physioId || booking.physio?._id || '') !== String(callerId || '')) {
          return res.status(403).json({ success: false, error: 'Not authorized to update payment status for this booking' });
        }
      }
    } catch (authErr) {
      console.warn('[update-payment-status] Could not validate caller authorization', authErr.message || authErr);
    }

    // Determine modelFound: prefer explicit bookingType param when present
    if (bookingType) {
      const type = String(bookingType).toLowerCase();
      if (type === 'home_visit' || type === 'homevisit') modelFound = 'home';
      else if (type === 'online_consultation' || type === 'onlineconsultation' || type === 'online') modelFound = 'online';
      else if (type === 'offline_appointment' || type === 'offline') modelFound = 'offline';
      else modelFound = 'legacy';
    } else {
      const bt = String(booking.bookingType || booking.serviceType || '').toLowerCase();
      if (bt.includes('home')) modelFound = 'home';
      else if (bt.includes('online')) modelFound = 'online';
      else if (bt.includes('offline')) modelFound = 'offline';
      else modelFound = 'legacy';
    }
    console.log('[update-payment-status] Found booking id:', bookingId, 'in model:', modelFound, 'updating paymentStatus to', paymentStatus);

    // Map client-facing 'done' to model-specific canonical value
    let canonicalPaymentStatus = String(paymentStatus).toLowerCase();
    if (canonicalPaymentStatus === 'done') {
      // Legacy Booking expects 'done'; new models expect 'paid'
      if (modelFound === 'legacy') canonicalPaymentStatus = 'done';
      else canonicalPaymentStatus = 'paid';
    }

    // For safety, allowed values for new models: unpaid, pending, paid, failed
    // For legacy: pending, done, failed
    // Normalize synonyms
    if (canonicalPaymentStatus === 'paid' && modelFound === 'legacy') {
      // If client sent 'paid' but model is legacy, keep 'done' for legacy compatibility
      canonicalPaymentStatus = 'done';
    }

    booking.paymentStatus = canonicalPaymentStatus;
    await booking.save();
    
    console.log(`Payment status updated for booking ${bookingId}: ${paymentStatus}`);
    // If payment is now paid/done and there's no bill, create a bill doc
    try {
      if ((canonicalPaymentStatus === 'paid' || canonicalPaymentStatus === 'done') && !booking.billId) {
      const billController = require('../controllers/billController');
      // Use booking.razorpayPaymentId when available
      const paymentIdToUse = booking.razorpayPaymentId || booking.paymentId || null;
      console.log(`Invoking bill creation for booking ${bookingId} (paymentId: ${paymentIdToUse})`);
      await billController.createBillForBooking(booking._id, paymentIdToUse, { skipRazorpay: true });
        console.log('Bill creation attempted for booking', bookingId);
      } else {
        console.log('No bill creation needed: either payment not completed or bill already exists.');
      }
    } catch (billErr) {
      console.error('Error while creating bill after payment status update:', billErr.message || billErr);
    }
    res.json({ success: true, message: 'Payment status updated successfully' });
  } catch (error) {
    console.error('Error updating payment status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Reschedule Appointment
router.put('/reschedule-appointment/:bookingId', async (req, res) => {
  const { bookingId } = req.params;
  const { date, time, serviceType } = req.body;

  if (!date || !time) {
    return res.status(400).json({ success: false, error: 'New date and time are required for rescheduling' });
  }

  try {
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, error: 'Booking not found' });
    }

    booking.date = date;
    booking.time = time;
    if (serviceType) {
      booking.serviceType = serviceType;
    }
    booking.status = 'rescheduled'; // Or a new status like 'confirmed' after reschedule
    await booking.save();
    res.json({ success: true, message: 'Appointment rescheduled successfully' });
  } catch (error) {
    console.error(`Error rescheduling appointment ${bookingId}:`, error.message);
    res.status(500).json({ success: false, error: `Failed to reschedule appointment: ${error.message}` });
  }
});

// Submit progress form for doctor-linked appointments
router.post('/submit-progress-form', auth.protect, auth.checkRole('physiotherapist'), async (req, res) => {
  try {
    const { bookingId, bookingType, physioPhone, progressForm } = req.body;
    
    if (!bookingId || !bookingType || !physioPhone || !progressForm) {
      return res.status(400).json({ success: false, message: 'Missing required fields.' });
    }

    // Find the booking
    let booking;
    if (bookingType === 'home_visit') {
      booking = await HomeVisitBooking.findById(bookingId);
    } else if (bookingType === 'online_consultation') {
      const OnlineBooking = require('../models/OnlineBooking');
      booking = await OnlineBooking.findById(bookingId);
    } else if (bookingType === 'offline_appointment') {
      const OfflineBooking = require('../models/OfflineBooking');
      booking = await OfflineBooking.findById(bookingId);
      if (!booking) {
        const OfflineAppointment = require('../models/OfflineAppointment');
        booking = await OfflineAppointment.findById(bookingId);
      }
    } else {
      booking = await Booking.findById(bookingId);
    }

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found.' });
    }

    // Authorize: ensure the physiotherapist is the assigned one
    if (booking.physioPhone !== physioPhone) {
      return res.status(403).json({ success: false, message: 'Unauthorized.' });
    }

    // Find the patient
    const patient = await Patient.findOne({ phoneNumber: booking.patientPhone });
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    // Create a new Session document with remarks for doctor
    const session = new Session({
      patientId: patient._id,
      date: new Date().toISOString(),
      notes: `Treatment Summary: ${progressForm.treatmentSummary}\n\nProgress Notes: ${progressForm.progressNotes}`,
      therapistComments: progressForm.physiotherapistRemarks || '', // This is the notes for doctor
      exercises: progressForm.exercisesRecommended || '',
      milestones: progressForm.outcomeAssessment || ''
    });
    await session.save();

    // Add session reference to patient's progress
    if (!patient.progress) patient.progress = { sessions: [] };
    patient.progress.sessions.push(session._id);
    await patient.save();

    // Save progress form to booking
    booking.progressForm = {
      ...progressForm,
      completedAt: new Date(),
      completedBy: physioPhone
    };
    booking.status = 'completed';
    booking.paymentStatus = 'paid'; // Assuming payment is handled
    await booking.save();

    res.json({ success: true, message: 'Progress form submitted successfully.' });
  } catch (error) {
    console.error('Error submitting progress form:', error);
    res.status(500).json({ success: false, message: 'Internal server error.', error: error.message });
  }
});

// Pricing endpoint for appointments (legacy clients expect this)
router.get('/pricing/:phoneNumber', async (req, res) => {
  const { phoneNumber } = req.params;
  try {
    // Try to find a physiotherapist
    const physio = await require('../models/Physiotherapist').findOne({ phoneNumber });

    // Default response shape
    const pricing = { perSessionPrice: 0, packages: null, source: 'none' };
    let designation = null;
    let specialization = null;
    let physioName = null;

    if (physio) {
      physioName = physio.displayName || physio.name || null;
      // Ensure we have a computed designation and specialization so pricingService can query DB
      try {
        // Infer designation from years of experience if missing
        let inferredDesignation = physio.designation;
        if (!inferredDesignation) {
          const exp = parseInt(physio.yearsOfExperience || physio.experience || 0, 10) || 0;
          inferredDesignation = exp >= 3 ? 'Senior' : 'Junior';
        }

        // Infer specialization from common fields
        let inferredSpecialization = physio.specialization || physio.specializations || '';
        if (Array.isArray(inferredSpecialization)) inferredSpecialization = inferredSpecialization[0];
        if (typeof inferredSpecialization === 'string') inferredSpecialization = inferredSpecialization.split(',')[0].trim();
        if (!inferredSpecialization) inferredSpecialization = 'Orthopedic';

        // Prepare a normalized physio object for the pricing service
        const physioForPricing = typeof physio.toObject === 'function' ? physio.toObject() : { ...physio };
        physioForPricing.designation = inferredDesignation;
        physioForPricing.specialization = inferredSpecialization;

        const pkgResult = await pricingService.getAllPackagesForPhysio(physioForPricing);
        if (pkgResult && pkgResult.success) {
          designation = pkgResult.designation || physioForPricing.designation || null;
          specialization = pkgResult.specialization || physioForPricing.specialization || null;
          pricing.perSessionPrice = pkgResult.perConsultation || pkgResult.perSessionPrice || 0;
          pricing.packages = pkgResult.packages || null;
          pricing.source = pkgResult.source || 'computed';
          return res.json({ success: true, data: { designation, specialization, physioName, physioPhone: phoneNumber, pricing } });
        }
      } catch (svcErr) {
        console.error('Error using pricingService for pricing endpoint:', svcErr.message || svcErr);
      }
    }

    // Fallback: check DB PackagePrice collection
    try {
      const dbPrice = await PackagePrice.findOne({});
      if (dbPrice) {
        pricing.perSessionPrice = dbPrice.perConsultation || 0;
        pricing.packages = dbPrice.packages || null;
        pricing.source = 'db';
        return res.json({ success: true, data: { designation, specialization, physioName, physioPhone: phoneNumber, pricing } });
      }
    } catch (err) {
      console.error('Error querying PackagePrice for pricing endpoint:', err.message || err);
    }

    // Final fallback
    return res.json({ success: true, data: { designation, specialization, physioName, physioPhone: phoneNumber, pricing } });
  } catch (error) {
    console.error('Error in pricing endpoint for', phoneNumber, error.message || error);
    res.status(500).json({ success: false, error: `Failed to fetch pricing: ${error.message}` });
  }
});

    // Calculate charges for a booking (used by frontend to preview totals)
    router.post('/calculate-charges', async (req, res) => {
      const { physioPhone, packageType = 'perConsultation', numberOfSessions = 1 } = req.body || {};
      if (!physioPhone) return res.status(400).json({ success: false, error: 'physioPhone is required' });

      try {
        // Find physio
        const physio = await require('../models/Physiotherapist').findOne({ phoneNumber: physioPhone });

        // Determine per-session price and package price fallbacks
        let perSession = null;
        let packagePrice = null;

        if (physio && physio.packages) {
          perSession = physio.packages.perConsultation || null;
          packagePrice = physio.packages[packageType] || null;
        }

        // If still missing, attempt to use in-memory defaults
        if ((!perSession || (packageType !== 'perConsultation' && !packagePrice))) {
          // Try to infer designation/specialization for defaults
          let designation = physio?.designation;
          if (!designation) {
            const exp = parseInt(physio?.yearsOfExperience || physio?.experience || 0, 10) || 0;
            designation = exp >= 3 ? 'Senior' : 'Junior';
          }
          let specialization = physio?.specialization || physio?.specializations || '';
          if (Array.isArray(specialization)) specialization = specialization[0];
          if (typeof specialization === 'string') specialization = specialization.split(',')[0].trim();
          if (!specialization) specialization = 'Orthopedic';

          const defaultPrice = getPackagePrice(designation, specialization);
          if (!perSession && defaultPrice) perSession = defaultPrice.perConsultation;
          if (!packagePrice && defaultPrice && defaultPrice.packages) {
            // map packageType naming
            if (packageType === 'perConsultation') packagePrice = null;
            else if (defaultPrice.packages[packageType]) packagePrice = defaultPrice.packages[packageType];
          }
        }

        // Fallback to DB PackagePrice (query by designation+specialization)
        if ((!perSession || (packageType !== 'perConsultation' && !packagePrice))) {
          try {
            const dbPrice = await PackagePrice.findOne({ designation, specialization });
            if (!perSession && dbPrice) perSession = dbPrice.perConsultation || perSession || 500;
            if (!packagePrice && dbPrice && dbPrice.packages) packagePrice = dbPrice.packages[packageType] || packagePrice;
          } catch (err) {
            console.warn('Error querying PackagePrice:', err.message || err);
          }
        }

        // Final defaults
        if (!perSession) perSession = 500;

        let totalCharges = null;
        if (packageType === 'perConsultation') {
          totalCharges = perSession * (numberOfSessions || 1);
        } else if (packagePrice) {
          totalCharges = packagePrice;
        } else {
          // If package price is missing, approximate as perSession * sessions
          totalCharges = perSession * (numberOfSessions || 1);
        }

        const result = {
          perSession,
          packagePrice: packagePrice || null,
          packageType,
          numberOfSessions: numberOfSessions || 1,
          totalCharges,
          tax: 0,
        };

        res.json({ success: true, data: result });
      } catch (error) {
        console.error('Error in calculate-charges:', error.message || error);
        res.status(500).json({ success: false, error: error.message || 'Failed to calculate charges' });
      }
    });

module.exports = router;

// Server-hosted Razorpay checkout page (renders a small HTML page that opens checkout and posts verification)
router.get('/razorpay-checkout', (req, res) => {
  try {
    const { orderId, amount, currency = 'INR', name = '', phone = '', email = '', booking = '' } = req.query;
    console.log('[razorpay-checkout] req.query:', req.query);
    const bookingData = booking ? JSON.parse(Buffer.from(booking, 'base64').toString('utf8')) : null;
    // Prefer the key passed in query (generated by serverCheckoutUrl), fallback to env
    const keyId = req.query.key || process.env.RAZORPAY_KEY_ID || '';

    // Minimal HTML page that opens Razorpay Checkout
    const html = `<!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>Pay with Razorpay</title>
      <style>body{font-family:Arial,Helvetica,sans-serif;padding:20px;} .error{color:#b00020}</style>
    </head>
    <body>
      <h3>Redirecting to payment...</h3>
      <div id="status">Preparing payment...</div>
      <div style="margin-top:12px;font-size:13px;color:#333;">Received params: <br/><strong>key:</strong> <span id="pkey"></span> <br/><strong>orderId:</strong> <span id="porder"></span> <br/><strong>amount (paise):</strong> <span id="pamount"></span></div>
      <pre id="raw" style="margin-top:12px;font-size:12px;color:#666;white-space:pre-wrap;"></pre>
      <script src="https://checkout.razorpay.com/v1/checkout.js" onerror="(function(){fetch('/api/razorpay-checkout-debug',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({error:'Failed to load checkout.js', url:location.href})}).catch(()=>{});})()"></script>
      <script>
        (function(){
          try {
            // Parse query params from the browser (robust against encoding differences)
            const params = new URLSearchParams(window.location.search);
            const orderId = params.get('orderId') || params.get('order_id') || '';
            const key = params.get('key') || '';
            const name = params.get('name') || '';
            const email = params.get('email') || '';
            const phone = params.get('phone') || '';
            const amountParamRaw = params.get('amount') || params.get('amountPaise') || '';
            const bookingBase64 = params.get('booking') || '';

            // Decode base64 booking if present
            let bookingData = null;
            try {
              if (bookingBase64) {
                // booking was encoded via encodeURIComponent(base64String)
                const decoded = decodeURIComponent(bookingBase64);
                bookingData = JSON.parse(atob(decoded));
              }
            } catch (e) {
              console.warn('Failed to decode booking param:', e);
            }

            document.getElementById('pkey').innerText = key || '(empty)';
            document.getElementById('porder').innerText = orderId || '(empty)';
            document.getElementById('pamount').innerText = amountParamRaw || '(empty)';
            document.getElementById('raw').innerText = 'Full query string: ' + window.location.search + '\nDecoded booking: ' + (bookingData ? JSON.stringify(bookingData, null, 2) : '(none)');

            // Post parsed params back to server for debugging (helps when browser console isn't available)
            try {
              fetch('/api/razorpay-checkout-debug', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId, key, amount: amountParamRaw, name, email, phone, bookingData, query: window.location.search })
              }).catch(e => console.warn('Debug post failed:', e));
            } catch (e) {
              console.warn('Debug post exception:', e);
            }

            // Global error handlers: capture runtime errors and promise rejections and POST them to server
            window.addEventListener('error', function (ev) {
              try {
                fetch('/api/razorpay-checkout-debug', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ type: 'error', message: ev.message, filename: ev.filename, lineno: ev.lineno, colno: ev.colno, stack: ev.error && ev.error.stack })
                }).catch(()=>{});
              } catch(e){}
            });
            window.addEventListener('unhandledrejection', function (ev) {
              try {
                fetch('/api/razorpay-checkout-debug', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ type: 'unhandledrejection', reason: (ev.reason && (ev.reason.message || JSON.stringify(ev.reason))) || String(ev.reason) })
                }).catch(()=>{});
              } catch(e){}
            });

            if (!key) {
              document.getElementById('status').innerHTML = '<div class="error">Payment parameter missing: key</div>';
              console.error('Checkout init: missing key');
              return;
            }
            if (!orderId) {
              document.getElementById('status').innerHTML = '<div class="error">Payment parameter missing: order_id</div>';
              console.error('Checkout init: missing order_id');
              return;
            }

            const options = {
              key: key,
              order_id: orderId,
              name: 'PhysioPhy',
              description: 'Appointment Booking',
              prefill: { name: name || '', email: email || '', contact: phone || '' },
              handler: function (response) {
                document.getElementById('status').innerText = 'Verifying payment...';
                // Post verification to server
                fetch('/api/verify-payment', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_signature: response.razorpay_signature,
                    bookingData: bookingData
                  })
                }).then(r => r.json()).then(data => {
                  if (data && data.success) {
                    // Include payment and booking info in the deep link so the app can pick them up
                    const bookingId = data.bookingId || '';
                    const pId = response.razorpay_payment_id || '';
                    const oId = response.razorpay_order_id || '';
                    const redirectUrl = 'physiophy://payment-success?payment_id=' + encodeURIComponent(pId) + '&order_id=' + encodeURIComponent(oId) + '&booking_id=' + encodeURIComponent(bookingId);
                    window.location.href = redirectUrl;
                  } else {
                    document.getElementById('status').innerHTML = '<div class="error">Verification failed</div>';
                    setTimeout(() => window.location.href = 'physiophy://payment-cancel', 1500);
                  }
                }).catch(e => { document.getElementById('status').innerHTML = '<div class="error">Verification error</div>'; setTimeout(() => window.location.href = 'physiophy://payment-cancel', 1500); });
              },
              modal: { ondismiss: function() { window.location.href = 'physiophy://payment-cancel'; } }
            };

            // If amount param is present and looks like paise, include it for older checkout usage
            if (amountParamRaw && !isNaN(Number(amountParamRaw))) {
              options.amount = Number(amountParamRaw);
            }

            // Display the options so developer can inspect before opening the checkout
            document.getElementById('status').innerText = 'Ready to open payment dialog';
            const optionsEl = document.createElement('pre');
            optionsEl.id = 'optionsDisplay';
            optionsEl.style = 'background:#f6f6f6;padding:12px;border-radius:6px;margin-top:12px;white-space:pre-wrap;';
            optionsEl.innerText = JSON.stringify(options, null, 2);
            document.body.appendChild(optionsEl);

            const btn = document.createElement('button');
            btn.innerText = 'Open Checkout';
            btn.style = 'display:block;margin-top:12px;padding:10px 16px;font-size:16px;border-radius:6px;cursor:pointer;';
            btn.onclick = function(){
              try {
                console.log('Opening Razorpay with options:', options);
                const rzp = new Razorpay(options);
                rzp.open();
              } catch (err) {
                console.error('Error opening Razorpay:', err);
                document.getElementById('status').innerHTML = '<div class="error">Error opening Razorpay: ' + (err && err.message ? err.message : err) + '</div>';
              }
            };
            document.body.appendChild(btn);
          } catch (err) {
            document.getElementById('status').innerHTML = '<div class="error">Payment initialization error</div>';
            console.error('Checkout init error:', err);
          }
        })();
      </script>
    </body>
    </html>`;

    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch (err) {
    console.error('Error serving razorpay-checkout page:', err);
    res.status(500).send('Error preparing checkout');
  }
});

// Debug endpoint: the checkout page can POST parsed params here so server logs them
router.post('/razorpay-checkout-debug', (req, res) => {
  try {
    console.log('[razorpay-checkout-debug] payload:', req.body);
    res.json({ success: true });
  } catch (err) {
    console.error('[razorpay-checkout-debug] error:', err);
    res.status(500).json({ success: false, error: err.message || 'debug error' });
  }
});
