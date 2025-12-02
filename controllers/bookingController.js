const Razorpay = require('razorpay');
require('dotenv').config();

exports.createRazorpayOrder = async (req, res) => {
  console.log('--- Razorpay order creation endpoint hit ---');
  console.log('Request body:', req.body);
  try {
    // Initialize Razorpay within the function for better error handling
    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    
    console.log('Razorpay keys:', {
      key_id: process.env.RAZORPAY_KEY_ID ? 'Present' : 'Missing',
      key_secret: process.env.RAZORPAY_KEY_SECRET ? 'Present' : 'Missing'
    });

    const { amount, currency = 'INR', receipt, bookingData } = req.body;
    console.log('Parsed values - raw amount:', amount, 'type:', typeof amount, 'currency:', currency, 'receipt:', receipt, 'bookingDataPresent:', !!bookingData);
    if (bookingData) console.log('Parsed values - bookingData.totalAmount:', bookingData.totalAmount, 'type:', typeof bookingData.totalAmount);

    // Prefer bookingData.totalAmount if provided (use as authoritative source)
    let amountInRupees = NaN;
    if (bookingData && bookingData.totalAmount) {
      const parsed = parseFloat(bookingData.totalAmount);
      if (!isNaN(parsed) && parsed > 0) {
        amountInRupees = parsed;
        console.log('[Razorpay] Using bookingData.totalAmount as authoritative amountInRupees:', amountInRupees);
      }
    }
    if (isNaN(amountInRupees)) {
      amountInRupees = parseFloat(amount);
      console.log('[Razorpay] bookingData.totalAmount not present, using req.body.amount parsed:', amountInRupees);
    }

    if (!amountInRupees || isNaN(amountInRupees) || !receipt) {
      console.error('Missing or invalid amount or receipt', { amountInRupees, receipt });
      return res.status(400).json({ success: false, error: 'Valid amount and receipt are required' });
    }

    const amountInPaise = Math.round((amountInRupees || 0) * 100);
    const options = {
      amount: amountInPaise, // Razorpay expects amount in paise
      currency,
      receipt,
      payment_capture: 1,
    };
    console.log('[Razorpay] Final amountInRupees:', amountInRupees, 'amountInPaise:', amountInPaise);
    console.log('Creating Razorpay order with options:', options);
    const order = await razorpay.orders.create(options);
    console.log('Razorpay order created successfully:', order);
    res.json({ success: true, order });
  } catch (error) {
    console.error('Razorpay order creation error:', error);
    console.error('Error details:', error.message, error.stack);
    res.status(500).json({ success: false, error: error.message || 'Unknown error' });
  }
};

exports.createRazorpayCheckoutUrl = async (req, res) => {
  console.log('--- Razorpay checkout URL creation endpoint hit ---');
  console.log('Request body:', req.body);
  try {
    const { orderId, amount, currency = 'INR', receipt, customerName, customerEmail, customerPhone, bookingData } = req.body;

    // Allow both 'orderId' and legacy 'order_id' for compatibility with some clients
    const orderIdValue = orderId || req.body.order_id;
    const receiptValue = receipt || req.body.receipt;

    if (!orderIdValue || !amount || !receiptValue) {
      return res.status(400).json({ success: false, error: 'Order ID, amount and receipt are required' });
    }

    // Encode bookingData in base64 so it can be passed in the query safely
    // bookingData may be a string or object. Preserve strings as-is, otherwise stringify.
    // For URL safety we will encode the JSON with encodeURIComponent so the checkout page can parse it via decodeURIComponent + JSON.parse.
    let bookingRaw = '';
    if (bookingData) bookingRaw = typeof bookingData === 'string' ? bookingData : JSON.stringify(bookingData);
    const encodedBooking = bookingRaw ? encodeURIComponent(bookingRaw) : '';

    // Build a server-side checkout page URL that will render the checkout and POST verification back
    const host = req.get('host');
    const protocol = req.protocol;
    // Pass amount in paise so the checkout page which expects paise displays correctly
    const amountPaise = bookingData && bookingData.totalAmount ? Math.round(parseFloat(bookingData.totalAmount) * 100) : Math.round(parseFloat(amount) * 100);
    // Include the Razorpay publishable key in the query so the checkout page always has it
    const razorpayKey = process.env.RAZORPAY_KEY_ID || '';
    // Use query parameter names expected by the static checkout page.
    // Provide both canonical (`order_id`, `key_id`, `booking_data`) and legacy/different names for compatibility.
    const serverCheckoutUrl = `${protocol}://${host}/api/razorpay-checkout?order_id=${encodeURIComponent(orderIdValue)}&orderId=${encodeURIComponent(orderIdValue)}&amount=${encodeURIComponent(amountPaise)}&currency=${encodeURIComponent(currency)}&customer_name=${encodeURIComponent(customerName || '')}&customer_phone=${encodeURIComponent(customerPhone || '')}&customer_email=${encodeURIComponent(customerEmail || '')}&booking_data=${encodedBooking}&booking=${encodedBooking}&receipt=${encodeURIComponent(receiptValue)}&key_id=${encodeURIComponent(razorpayKey)}&key=${encodeURIComponent(razorpayKey)}`;

    console.log('Generated server-hosted checkout URL:', serverCheckoutUrl);
    // If Razorpay publishable key is missing, return an error so client doesn't open a broken checkout
    if (!razorpayKey) {
      console.error('Razorpay publishable key missing (RAZORPAY_KEY_ID). Cannot create checkout URL.');
      return res.status(500).json({ success: false, error: 'Server misconfiguration: RAZORPAY_KEY_ID missing' });
    }

    res.json({ success: true, checkoutUrl: serverCheckoutUrl });
  } catch (error) {
    console.error('Razorpay checkout URL creation error:', error);
    res.status(500).json({ success: false, error: error.message || 'Unknown error' });
  }
};

exports.verifyPayment = async (req, res) => {
  console.log('--- Payment verification endpoint hit ---');
  console.log('Request body:', req.body);
  try {
    const crypto = require('crypto');
    const { razorpay_payment_id, razorpay_order_id, razorpay_signature, receipt } = req.body;
    let { bookingData } = req.body || {};
    try {
      if (bookingData && typeof bookingData === 'string') {
        bookingData = JSON.parse(bookingData);
      }
    } catch (e) {
      console.warn('verifyPayment: could not parse bookingData string, leaving as-is', e.message || e);
    }
    
    if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Missing payment verification data' });
    }

    // Verify signature
    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
                                   .update(body.toString())
                                   .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      console.error('Payment signature verification failed');
      return res.status(400).json({ success: false, error: 'Payment verification failed' });
    }

    console.log('Payment signature verified successfully');

    // Try to fetch Razorpay payment details so we can use the authoritative amount paid
    let razorpayPaidAmountRupees = null;
    try {
      const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
      const paymentDetails = await razorpay.payments.fetch(razorpay_payment_id);
      console.log('[verifyPayment] Razorpay payment fetched:', { id: paymentDetails.id, amount_paise: paymentDetails.amount });
      if (paymentDetails && paymentDetails.amount) {
        razorpayPaidAmountRupees = Number((Number(paymentDetails.amount || 0) / 100).toFixed(2));
        console.log('[verifyPayment] Using Razorpay paid amount (INR):', razorpayPaidAmountRupees);
      }
    } catch (err) {
      console.warn('[verifyPayment] Failed to fetch Razorpay payment details; fallback to bookingData total amount if provided.', err.message || err);
    }

    // If booking data is provided, normalize and create the booking
    if (bookingData) {
      // bookingData may be string or object; ensure it is parsed
      const raw = typeof bookingData === 'object' ? bookingData : (() => { try { return JSON.parse(bookingData); } catch(e) { return null; } })();
      if (!raw) {
        console.error('verifyPayment: bookingData could not be parsed or is empty', bookingData);
        return res.status(400).json({ success: false, error: 'Invalid booking data' });
      }

      // Choose the correct booking model and create the booking depending on bookingType
      const bookingType = (raw.bookingType || raw.booking_type || '').toLowerCase();
      const NotificationService = require('../services/notificationService');
      let createdBooking = null;

      if (bookingType === 'home_visit' || bookingType === 'homevisit') {
        const HomeVisitBooking = require('../models/HomeVisitBooking');
        const homePayload = {
          patientPhone: raw.phoneNumber || raw.patientPhone || raw.phone || '',
          patientName: raw.patientName || raw.patient || '',
          physioId: raw.physioId || raw.physio || null,
          physioPhone: raw.physioPhone || raw.physioPhone || raw.physioNumber || '',
          physioName: raw.physioName || raw.physioName || raw.physioName || '',
          bookingType: 'home_visit',
          bookingDate: raw.bookingDate ? new Date(raw.bookingDate) : new Date(),
          timeSlot: raw.timeSlot || raw.time || '',
          patientAddress: raw.patientAddress || raw.address || '',
          patientPincode: raw.patientPincode || raw.pincode || raw.postalCode || '',
          location: raw.location || null,
          problemDescription: raw.problemDescription || raw.problem || '',
          estimatedAmount: Number(raw.estimatedAmount || raw.totalAmount || raw.packagePrice || raw.estimatedAmount || 0) || 0,
          charges: Number(razorpayPaidAmountRupees || raw.charges || raw.totalAmount || raw.estimatedAmount || 0) || 0,
          totalAmount: Number(razorpayPaidAmountRupees || raw.totalAmount || raw.estimatedAmount || raw.charges || 0) || 0,
          sessionFee: Number(raw.sessionFee || raw.packagePrice || raw.totalAmount || 0),
          totalAmount: Number(raw.totalAmount || raw.estimatedAmount || raw.packagePrice || raw.sessionFee || 0),
          packageType: raw.packageType || 'perConsultation',
          parentPackageBookingId: raw.parentPackageBookingId || null,
          paymentMethod: 'online',
          paymentStatus: 'paid',
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
        };
        // basic validation for fields required by HomeVisitBooking
        const requiredHome = ['patientPhone', 'patientName', 'physioId', 'physioName', 'bookingDate', 'timeSlot', 'patientAddress', 'patientPincode'];
        const missingHome = requiredHome.filter(k => !homePayload[k]);
        if (missingHome.length > 0) {
          console.error('verifyPayment: missing home visit required fields:', missingHome, 'raw', raw);
          return res.status(400).json({ success: false, error: `Missing fields for home visit: ${missingHome.join(', ')}` });
        }
        const homeBooking = new HomeVisitBooking(homePayload);
        createdBooking = await homeBooking.save();
        console.log('HomeVisit booking created with payment ID:', razorpay_payment_id, 'savedBooking:', {
          id: createdBooking._id,
          charges: createdBooking.charges,
          estimatedAmount: createdBooking.estimatedAmount,
          sessionFee: createdBooking.sessionFee,
          totalAmount: createdBooking.totalAmount
        });
      } else if (bookingType === 'online_consultation' || bookingType === 'onlineconsultation' || bookingType === 'online') {
        const OnlineBooking = require('../models/OnlineBooking');
        // Normalize consultationType: do not accept `serviceType` as consultationType
        const consultationTypeCandidate = (raw.consultationType || raw.consultation_type || raw.type || '').toLowerCase();
        const normalizedConsultationType = ['general', 'followup', 'assessment'].includes(consultationTypeCandidate) ? consultationTypeCandidate : 'general';

        const onlinePayload = {
          patientPhone: raw.phoneNumber || raw.patientPhone || raw.phone || '',
          patientName: raw.patientName || raw.patient || '',
          physioId: raw.physioId || raw.physio || null,
          physioPhone: raw.physioPhone || raw.physioPhone || raw.physioNumber || '',
          physioName: raw.physioName || raw.physioName || raw.physioName || '',
          bookingType: 'online_consultation',
          bookingDate: raw.bookingDate ? new Date(raw.bookingDate) : new Date(),
          timeSlot: raw.timeSlot || raw.time || '',
          consultationType: normalizedConsultationType,
          problemDescription: raw.problemDescription || raw.problem || '',
          consultationFee: Number(raw.consultationFee || raw.sessionFee || raw.totalAmount || 0) || 0,
          estimatedAmount: Number(raw.estimatedAmount || raw.totalAmount || raw.packagePrice || 0) || 0,
          charges: Number(razorpayPaidAmountRupees || raw.charges || raw.totalAmount || raw.estimatedAmount || raw.consultationFee || 0) || 0,
          totalAmount: Number(razorpayPaidAmountRupees || raw.totalAmount || raw.estimatedAmount || raw.charges || 0) || 0,
          packageType: raw.packageType || 'perConsultation',
          numberOfSessions: Number(raw.numberOfSessions || raw.numberOfSessions || 1),
          packagePrice: Number(raw.packagePrice || raw.totalAmount || 0),
          // totalAmount set above; keep it consistent
          paymentMethod: 'online',
          paymentStatus: 'paid',
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
        };
        console.log('[verifyPayment] onlinePayload prepared:', {
          patientPhone: onlinePayload.patientPhone,
          physioPhone: onlinePayload.physioPhone,
          bookingDate: onlinePayload.bookingDate,
          timeSlot: onlinePayload.timeSlot,
          consultationType: onlinePayload.consultationType,
          totalAmount: onlinePayload.totalAmount,
        });
        const requiredOnline = ['patientPhone', 'patientName', 'physioId', 'physioName', 'bookingDate', 'timeSlot'];
        const missingOnline = requiredOnline.filter(k => !onlinePayload[k]);
        if (missingOnline.length > 0) {
          console.error('verifyPayment: missing online booking required fields:', missingOnline, 'raw', raw);
          return res.status(400).json({ success: false, error: `Missing fields for online booking: ${missingOnline.join(', ')}` });
        }
        const onlineBooking = new OnlineBooking(onlinePayload);
        createdBooking = await onlineBooking.save();
        console.log('Online booking created with payment ID:', razorpay_payment_id, 'savedBooking:', {
          id: createdBooking._id,
          charges: createdBooking.charges,
          estimatedAmount: createdBooking.estimatedAmount,
          consultationFee: createdBooking.consultationFee,
          totalAmount: createdBooking.totalAmount
        });
      } else if (bookingType === 'offline_appointment' || bookingType === 'offline' || bookingType === 'offline_appointment') {
        // If slotId/centerId are provided, create a center-based OfflineAppointment instead of OfflineBooking
        if (raw.centerId || raw.slotId) {
          const OfflineAppointment = require('../models/OfflineAppointment');
          const offlineApptPayload = {
            patientPhoneNumber: raw.phoneNumber || raw.patientPhone || raw.phone || '',
            patientName: raw.patientName || raw.patient || '',
            patientPhone: raw.patientPhone || raw.phone || raw.phoneNumber || '',
            centerId: raw.centerId || null,
            centerName: raw.centerName || '',
            slotId: raw.slotId || null,
            date: raw.bookingDate || raw.date || '',
            time: raw.timeSlot || raw.time || '',
            appointmentNotes: raw.appointmentNotes || raw.problemDescription || '',
          };
          const requiredOfflineAppt = ['patientPhoneNumber', 'patientName', 'centerId', 'slotId', 'date', 'time'];
          const missingOfflineAppt = requiredOfflineAppt.filter(k => !offlineApptPayload[k]);
          if (missingOfflineAppt.length > 0) {
            console.error('verifyPayment: missing offline appointment required fields:', missingOfflineAppt, 'raw', raw);
            return res.status(400).json({ success: false, error: `Missing fields for offline appointment: ${missingOfflineAppt.join(', ')}` });
          }
          const offlineAppt = new OfflineAppointment(offlineApptPayload);
          createdBooking = await offlineAppt.save();
          console.log('Offline Center Appointment created with payment ID:', razorpay_payment_id);
        } else {
          const OfflineBooking = require('../models/OfflineBooking');
          const offlinePayload = {
            patientPhone: raw.phoneNumber || raw.patientPhone || raw.phone || '',
            patientName: raw.patientName || raw.patient || '',
            physioId: raw.physioId || raw.physio || null,
            physioPhone: raw.physioPhone || raw.physioPhone || raw.physioNumber || '',
            physioName: raw.physioName || raw.physioName || raw.physioName || '',
            bookingType: 'offline_appointment',
            bookingDate: raw.bookingDate ? new Date(raw.bookingDate) : new Date(),
            timeSlot: raw.timeSlot || raw.time || '',
            clinicAddress: raw.clinicAddress || raw.clinicAddress || raw.clinicAddress || raw.patientAddress || '',
            clinicLocation: raw.clinicLocation || raw.location || null,
            problemDescription: raw.problemDescription || raw.problem || '',
            estimatedAmount: Number(raw.estimatedAmount || raw.totalAmount || 0) || 0,
            consultationFee: Number(raw.consultationFee || raw.totalAmount || 0),
            paymentMethod: 'online',
            paymentStatus: 'paid',
            razorpayOrderId: razorpay_order_id,
            razorpayPaymentId: razorpay_payment_id,
            razorpaySignature: razorpay_signature,
          };
          const requiredOffline = ['patientPhone', 'patientName', 'physioId', 'physioName', 'bookingDate', 'timeSlot', 'clinicAddress'];
          const missingOffline = requiredOffline.filter(k => !offlinePayload[k]);
          if (missingOffline.length > 0) {
            console.error('verifyPayment: missing offline booking required fields:', missingOffline, 'raw', raw);
            return res.status(400).json({ success: false, error: `Missing fields for offline booking: ${missingOffline.join(', ')}` });
          }
          const offlineBooking = new OfflineBooking(offlinePayload);
          createdBooking = await offlineBooking.save();
          console.log('Offline booking created with payment ID:', razorpay_payment_id);
        }
        const OfflineBooking = require('../models/OfflineBooking');
        const offlinePayload = {
          patientPhone: raw.phoneNumber || raw.patientPhone || raw.phone || '',
          patientName: raw.patientName || raw.patient || '',
          physioId: raw.physioId || raw.physio || null,
          physioPhone: raw.physioPhone || raw.physioPhone || raw.physioNumber || '',
          physioName: raw.physioName || raw.physioName || raw.physioName || '',
          bookingType: 'offline_appointment',
          bookingDate: raw.bookingDate ? new Date(raw.bookingDate) : new Date(),
          timeSlot: raw.timeSlot || raw.time || '',
          clinicAddress: raw.clinicAddress || raw.clinicAddress || raw.clinicAddress || raw.patientAddress || '',
          clinicLocation: raw.clinicLocation || raw.location || null,
          problemDescription: raw.problemDescription || raw.problem || '',
            estimatedAmount: Number(raw.estimatedAmount || raw.totalAmount || 0) || 0,
            charges: Number(razorpayPaidAmountRupees || raw.charges || raw.totalAmount || raw.estimatedAmount || 0) || 0,
            totalAmount: Number(razorpayPaidAmountRupees || raw.totalAmount || raw.estimatedAmount || raw.charges || 0) || 0,
          consultationFee: Number(raw.consultationFee || raw.totalAmount || 0),
          paymentMethod: 'online',
          paymentStatus: 'paid',
          razorpayOrderId: razorpay_order_id,
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
        };
        const requiredOffline = ['patientPhone', 'patientName', 'physioId', 'physioName', 'bookingDate', 'timeSlot', 'clinicAddress'];
        const missingOffline = requiredOffline.filter(k => !offlinePayload[k]);
        if (missingOffline.length > 0) {
          console.error('verifyPayment: missing offline booking required fields:', missingOffline, 'raw', raw);
          return res.status(400).json({ success: false, error: `Missing fields for offline booking: ${missingOffline.join(', ')}` });
        }
        const offlineBooking = new OfflineBooking(offlinePayload);
        createdBooking = await offlineBooking.save();
        console.log('Offline booking created with payment ID:', razorpay_payment_id);
      } else {
        // fallback to generic Booking (legacy model)
        const Booking = require('../models/Booking');
        const normalizedBooking = {
          patientPhone: raw.phoneNumber || raw.patientPhone || raw.phone || raw.mobile || '',
          physioPhone: raw.physioPhone || raw.physioPhone || raw.physioNumber || raw.physio || '',
          date: raw.bookingDate || raw.date || (new Date()).toISOString().split('T')[0],
          time: raw.timeSlot || raw.time || raw.slot || '',
          duration: Number(raw.duration || raw.numberOfSessions || 1),
          charges: Number(razorpayPaidAmountRupees || raw.totalAmount || raw.estimatedAmount || raw.packagePrice || raw.sessionFee || 0) || 0,
          serviceType: raw.bookingType || raw.serviceType || 'General',
          paymentMethod: 'online',
          paymentStatus: 'done',
          paymentId: razorpay_payment_id,
        };
        const required = ['patientPhone', 'physioPhone', 'date', 'time', 'duration', 'charges', 'serviceType'];
        const missing = required.filter(k => normalizedBooking[k] === undefined || normalizedBooking[k] === null || normalizedBooking[k] === '' || (k === 'charges' && Number.isNaN(normalizedBooking[k])));
        if (missing.length > 0) {
          console.error('verifyPayment: Missing required booking fields after normalization (fallback):', missing, 'raw bookingData', raw);
          return res.status(400).json({ success: false, error: `Missing booking fields: ${missing.join(', ')}` });
        }
        const booking = new Booking(normalizedBooking);
        createdBooking = await booking.save();
        console.log('Generic booking created with payment ID:', razorpay_payment_id);
      }
      
      // If this booking is a package booking (packageType provided & not perConsultation), create a TherapyPackage record
      try {
        const TherapyPackage = require('../models/TherapyPackage');
        let therapyPackage = null;
        const pkg = raw.packageType || raw.package_type || raw.package || null;
        if (pkg && pkg !== 'perConsultation') {
          const packageTypeMap = {
            'sevenDays': '7-day', '7-day': '7-day',
            'fourteenDays': '14-day', '14-day': '14-day',
            'twentyFiveDays': '25-day', '25-day': '25-day'
          };
          const mapped = packageTypeMap[pkg] || null;
          if (mapped) {
            const startDate = new Date();
            const endDate = new Date(startDate);
            if (mapped === '7-day') endDate.setDate(startDate.getDate() + 7);
            else if (mapped === '14-day') endDate.setDate(startDate.getDate() + 14);
            else if (mapped === '25-day') endDate.setDate(startDate.getDate() + 25);
            const totalSessions = raw.numberOfSessions || (mapped ? parseInt(mapped.split('-')[0]) : 1);
            therapyPackage = new TherapyPackage({ patientId: raw.phoneNumber || raw.patientPhone || '', packageType: mapped, startDate, endDate, isActive: true, physioPhone: raw.physioPhone || raw.physioPhone || '' , totalSessions });
            await therapyPackage.save();
            // If createdBooking supports parentPackageBookingId, set and save reference for children handling
            if (createdBooking && createdBooking.parentPackageBookingId === undefined) {
              createdBooking.parentPackageBookingId = createdBooking._id;
              await createdBooking.save();
            }
            console.log('Therapy package created after payment verification:', therapyPackage._id);
          }
        }
      } catch (pkgErr) {
        console.error('Error creating therapy package post-payment:', pkgErr.message || pkgErr);
      }

      // Send notifications
      try {
        await NotificationService.sendAppointmentConfirmation(createdBooking);
        await NotificationService.sendPaymentConfirmation(createdBooking);
        await NotificationService.sendAppointmentReminder(createdBooking, 24);
      } catch (notificationError) {
        console.error('Error sending notifications after payment:', notificationError);
      }
      // Attempt to create a bill for this booking (Razorpay invoice + Bill doc)
      try {
        const billController = require('./billController');
        // Create bill locally (skip Razorpay invoice creation)
        const bill = await billController.createBillForBooking(createdBooking._id, razorpay_payment_id, { skipRazorpay: true });
        console.log('✅ Bill created for booking in verifyPayment flow (local):', bill ? bill._id : 'NO BILL');
      } catch (billErr) {
        console.error('❌ Failed to create bill after payment verification:', billErr.message || billErr);
      }
      
      res.json({ success: true, message: 'Payment verified and booking created', bookingId: createdBooking._id });
    } else {
      // No bookingData (e.g., user paid for an existing booking). Support bookingId to generate bill.
      const bookingIdFromBody = req.body.bookingId || req.body.booking_id || null;
      if (bookingIdFromBody) {
        try {
          const billController = require('./billController');
          // Update booking payment status across models
          const Booking = require('../models/Booking');
          let booking = await Booking.findById(bookingIdFromBody);
          if (!booking) {
            const HomeVisitBooking = require('../models/HomeVisitBooking');
            booking = await HomeVisitBooking.findById(bookingIdFromBody);
          }
          if (!booking) {
            const OnlineBooking = require('../models/OnlineBooking');
            booking = await OnlineBooking.findById(bookingIdFromBody);
          }
          if (!booking) {
            const OfflineBooking = require('../models/OfflineBooking');
            booking = await OfflineBooking.findById(bookingIdFromBody);
          }
          if (!booking) {
            const OfflineAppointment = require('../models/OfflineAppointment');
            booking = await OfflineAppointment.findById(bookingIdFromBody);
          }
          if (booking) {
            // Set payment fields and save
            booking.paymentMethod = 'online';
            booking.paymentStatus = 'paid';
            booking.razorpayOrderId = razorpay_order_id;
            booking.razorpayPaymentId = razorpay_payment_id;
            // If we know the Razorpay paid amount, persist it in booking totals as canonical source of truth
            try {
              if (razorpayPaidAmountRupees) {
                booking.totalAmount = Number(razorpayPaidAmountRupees);
                booking.charges = Number(razorpayPaidAmountRupees);
              }
            } catch (err) {
              console.warn('[verifyPayment] Could not set booking totals from fetched Razorpay amount:', err.message || err);
            }
            await booking.save();
            console.log('✔ Updated existing booking payment info for booking:', bookingIdFromBody);
            // Create bill for this booking
            try {
              const bill = await billController.createBillForBooking(bookingIdFromBody, razorpay_payment_id, { skipRazorpay: true });
              console.log('✅ Bill created for existing booking after payment:', bill ? bill._id : 'NO BILL');
            } catch (err) {
              console.error('❌ Failed to create bill for existing booking after payment:', err.message || err);
            }
            return res.json({ success: true, message: 'Payment verified and existing booking updated.', bookingId: bookingIdFromBody });
          } else {
            console.warn('verifyPayment: bookingId provided but no booking found across models:', bookingIdFromBody);
            return res.json({ success: true, message: 'Payment verified; booking not found locally', bookingId: bookingIdFromBody });
          }
        } catch (err) {
          console.error('Error during existing booking bill creation after payment:', err);
          return res.status(500).json({ success: false, error: 'Failed to create bill for existing booking' });
        }
      }
      res.json({ success: true, message: 'Payment verified successfully' });
    }
  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ success: false, error: error.message || 'Unknown error' });
  }
};
