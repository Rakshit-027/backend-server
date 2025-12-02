const Razorpay = require('razorpay');
const crypto = require('crypto');
const Booking = require('../models/Booking');
const Bill = require('../models/Bill');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');
require('dotenv').config();

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Small helper to normalize phone numbers to last 10 digits
const normalizePhoneDigits = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/[^0-9]/g, '');
  return digits.slice(-10) || null;
};

/**
 * Generate bill using Razorpay Invoice API
 * Called after successful payment
 */
exports.generateBill = async (req, res) => {
  try {
    const { bookingId, paymentId } = req.body;

    if (!bookingId || !paymentId) {
      return res.status(400).json({
        success: false,
        error: 'Booking ID and Payment ID are required',
      });
    }

    // Try to find booking across known booking models
    let booking = await Booking.findById(bookingId);
    let bookingModelName = 'Booking';
    if (!booking) {
      const HomeVisitBooking = require('../models/HomeVisitBooking');
      booking = await HomeVisitBooking.findById(bookingId);
      bookingModelName = booking ? 'HomeVisitBooking' : bookingModelName;
    }
    if (!booking) {
      const OnlineBooking = require('../models/OnlineBooking');
      booking = await OnlineBooking.findById(bookingId);
      bookingModelName = booking ? 'OnlineBooking' : bookingModelName;
    }
    if (!booking) {
      const OfflineBooking = require('../models/OfflineBooking');
      booking = await OfflineBooking.findById(bookingId);
      bookingModelName = booking ? 'OfflineBooking' : bookingModelName;
    }
    if (!booking) {
      const OfflineAppointment = require('../models/OfflineAppointment');
      booking = await OfflineAppointment.findById(bookingId);
      bookingModelName = booking ? 'OfflineAppointment' : bookingModelName;
    }
    if (!booking) {
      return res.status(404).json({
        success: false,
        error: 'Booking not found',
      });
    }

    // Check if bill already exists
    if (booking.billId) {
      return res.status(400).json({
        success: false,
        error: 'Bill already generated for this booking',
      });
    }

    // Fetch patient details
    const patient = await Patient.findOne({ phoneNumber: booking.patientPhone });
    const physiotherapist = await Physiotherapist.findOne({
      phoneNumber: booking.physioPhone,
    });

    // Generate invoice number
    const billNumber = `INV-${Date.now()}-${Math.random()
      .toString(36)
      .substr(2, 9)
      .toUpperCase()}`;
    const invoiceDate = new Date().toISOString().split('T')[0];

    // No tax for medical services; subtotal is the full amount
    const TAX_RATE = 0; // No GST
    // Determine subtotal from available fields with sensible fallbacks
    // Prefer booking.totalAmount (amount patient paid) over other estimation fields
    let subtotal = Number(booking.totalAmount || booking.charges || booking.estimatedAmount || booking.consultationFee || 0);
    // If paymentId provided, prefer Razorpay payment amount as canonical total if available and different from booking values
    try {
      const { paymentId } = req.body || {};
      if (paymentId) {
        const payment = await razorpay.payments.fetch(paymentId);
        if (payment && payment.amount) {
          const amtFromPayment = Number(payment.amount) / 100;
          if (!subtotal || subtotal === 0 || Math.abs(subtotal - amtFromPayment) > 0.01) {
            console.log('[generateBill] Overriding subtotal from Razorpay payment amount (INR):', amtFromPayment, 'previousSubtotal:', subtotal);
            subtotal = amtFromPayment;
          }
        }
      }
    } catch (err) {
      console.warn('[generateBill] Could not fetch Razorpay payment for subtotal override:', err.message || err);
    }
    if (!subtotal || Number.isNaN(subtotal)) {
      return res.status(400).json({ success: false, error: 'Could not determine booking amount for invoice generation' });
    }
    const taxAmount = 0;
    const totalAmount = subtotal;

    // Logging booking fields used for invoice calculation
    console.log('Generating invoice - booking snapshot:', {
      _id: booking._id,
      bookingType: booking.bookingType || booking.serviceType || '',
      charges: booking.charges,
      estimatedAmount: booking.estimatedAmount,
      consultationFee: booking.consultationFee,
      totalAmount: booking.totalAmount,
    });

    // Prepare invoice data for Razorpay
    const invoiceData = {
      customer_details: {
        name: patient?.fullName || 'Patient',
        email: patient?.email || 'patient@physiophy.com',
        contact_email: patient?.email || 'patient@physiophy.com',
      },
      invoices: [
        {
          date: Math.floor(new Date(invoiceDate).getTime() / 1000),
          line_items: [
            {
              name: `Physiotherapy Session - ${booking.serviceType}`,
              description: `Session on ${booking.date} at ${booking.time} for ${booking.duration} hour(s) with ${
                physiotherapist?.fullName || 'Physiotherapist'
              }`,
              amount: Math.round(subtotal * 100),
              quantity: 1,
              // tax_id omitted intentionally
            },
          ],
           total: Math.round(totalAmount * 100),
        },
      ],
    };

    // Log invoice creation payload and booking model info
    console.log('📤 Creating Razorpay invoice with payload:', {
      bookingModelName,
      patientContact: booking.patientPhone,
      subtotal,
      taxAmount,
      totalAmount,
      invoiceDate
    });

    // Create invoice using Razorpay API. If Razorpay fails (keys missing or error), we'll fallback to creating a local Bill document without an external invoice.
    let invoice = null;
    try {
      invoice = await razorpay.invoices.create({
      type: 'invoice',
      date: Math.floor(new Date(invoiceDate).getTime() / 1000),
      expire_by: Math.floor(new Date(invoiceDate).getTime() / 1000) + 30 * 24 * 60 * 60,
      customer: {
        name: patient?.fullName || 'Patient',
        email: patient?.email || 'patient@physiophy.com',
        contact: booking.patientPhone,
      },
      line_items: [
        {
          name: `Physiotherapy Session - ${booking.serviceType}`,
          description: `Session on ${booking.date} at ${booking.time} for ${booking.duration} hour(s)`,
          amount: Math.round(subtotal * 100),
          currency: 'INR',
          quantity: 1,
        },
      ],
      expire_by: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
      sms_notify: 1,
      email_notify: 1,
      receipt: `receipt_${bookingId}`,
      description: `Invoice for appointment with ${physiotherapist?.fullName || 'Physiotherapist'}`,
    });
    } catch (razorpayErr) {
      console.error('⚠️ Razorpay invoice creation failed; falling back to local Bill doc. Error:', razorpayErr.message || razorpayErr);
      invoice = null; // explicit
    }

    // If invoice exists, store invoice external id in booking; otherwise we'll set booking.billId to the local Bill doc after saving it
    if (invoice) {
      booking.billId = invoice.id;
      booking.billNumber = billNumber;
      booking.billUrl = invoice.short_url || `https://rzp.io/${invoice.id}`;
      booking.billGeneratedAt = new Date();
    }
    booking.billData = {
      invoiceNumber: invoice ? invoice.id : billNumber,
      invoiceDate: invoiceDate,
      paymentMethod: booking.paymentMethod,
      description: `Physiotherapy Session - ${booking.serviceType}`,
      subtotal: subtotal,
      taxAmount: taxAmount,
      totalAmount: totalAmount,
    };

    // Save booking back to whichever model it belongs to (booking.save will operate on the right model)
    try {
      await booking.save();
    } catch (saveErr) {
      console.error('Error saving booking with bill data:', saveErr.message || saveErr);
    }

    // Create a Bill document in the Bill collection so the UI can fetch bills from DB
    let billDoc = null;
    try {
      // Create Bill document. Ensure we populate required fields even if booking is from alternate model
      const appointmentDate = booking.date || booking.bookingDate || (booking.createdAt ? new Date(booking.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
      const appointmentTime = booking.time || booking.timeSlot || '00:00';
      const serviceType = booking.serviceType || booking.bookingType || 'consultation';
      const amountToSave = subtotal;
      billDoc = new Bill({
        billNumber,
        bookingId: booking._id,
        patientPhone: booking.patientPhone,
        patientPhoneNormalized: normalizePhoneDigits(booking.patientPhone),
        patientName: patient?.fullName || booking.patientName || '',
        physioPhone: booking.physioPhone,
        physioName: booking.physioName || physiotherapist?.fullName || '',
        physioId: booking.physioId || physiotherapist?._id || null,
        appointmentDate: appointmentDate,
        appointmentTime: appointmentTime,
        serviceType: serviceType,
        duration: booking.duration || 30,
        problemDescription: booking.problemDescription || '',
        amount: amountToSave,
        tax: taxAmount,
        taxRate: TAX_RATE * 100,
        totalAmount: totalAmount,
        currency: 'INR',
        packageType: booking.packageType || 'perConsultation',
        numberOfSessions: booking.numberOfSessions || 1,
        paymentMethod: booking.paymentMethod || 'online',
        paymentStatus: booking.paymentStatus === 'paid' ? 'done' : (booking.paymentStatus || 'pending'),
        paymentId: booking.paymentId || booking.razorpayPaymentId || null,
        razorpayPaymentId: booking.razorpayPaymentId || booking.paymentId || null,
        status: 'issued',
        invoiceDate: invoiceDate,
        invoiceNumber: invoice ? invoice.id : null,
        billId: invoice ? invoice.id : null,
        billUrl: invoice ? (invoice.short_url || `https://rzp.io/${invoice.id}`) : null,
        billData: booking.billData || {
          invoiceNumber: invoice ? invoice.id : billNumber,
          invoiceDate: invoiceDate,
          paymentMethod: booking.paymentMethod || 'online',
          description: `Physiotherapy Session - ${booking.serviceType}`,
          subtotal: amountToSave,
          taxAmount: taxAmount,
          totalAmount: totalAmount,
        }
      });
      try {
        await billDoc.save();
        console.log('Saved local Bill doc with invoiceNumber/billNumber:', { billId: billDoc._id, billNumber: billDoc.billNumber, invoiceNumber: billDoc.invoiceNumber, amount: billDoc.amount, totalAmount: billDoc.totalAmount });
      } catch (saveErr) {
        console.error('Error saving billDoc initially (may be duplicate invoiceNumber):', saveErr.message || saveErr);
        if (saveErr && saveErr.code === 11000 && saveErr.keyPattern && saveErr.keyPattern.invoiceNumber) {
          // Duplicate invoiceNumber; regenerate a unique invoiceNumber and retry
          billDoc.invoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
          billDoc.billNumber = billDoc.invoiceNumber; // keep consistent
          console.log('Retrying billDoc.save with new invoiceNumber:', billDoc.invoiceNumber);
          await billDoc.save();
        } else {
          throw saveErr;
        }
      }
      console.log('✅ Bill document saved in DB: ', billDoc._id);

      // If we earlier couldn't create an invoice, attach the local Bill id to booking.billId so UI can link
      if (!invoice) {
        booking.billId = billDoc._id.toString();
        booking.billNumber = billDoc.billNumber; // local bill number
        booking.billGeneratedAt = new Date();
        // Save booking again with local bill reference
        try {
          await booking.save();
          console.log('✅ Booking updated with local Bill reference:', booking._id);
        } catch (saveErr) {
          console.error('Error saving booking after local bill creation:', saveErr.message || saveErr);
        }
      }
      console.log('✅ Bill document saved in DB: ', billDoc._id);
    } catch (err) {
      console.error('Error saving Bill document to DB after invoice creation:', err.message || err);
    }

    res.json({
      success: true,
      message: 'Bill generated successfully',
      bill: {
        id: invoice ? invoice.id : (billDoc ? billDoc._id : null),
        billNumber: billNumber || (billDoc ? billDoc.billNumber : null),
        url: invoice ? (invoice.short_url || `https://rzp.io/${invoice.id}`) : (billDoc ? billDoc.billUrl : null),
        amount: totalAmount,
        generatedAt: booking.billGeneratedAt || (billDoc ? billDoc.generatedAt : null),
      },
    });
  } catch (error) {
    console.error('Error generating bill:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate bill',
    });
  }
};

/**
 * Create a bill for an existing booking. Useful to call from other controllers (e.g. after payment verification).
 * Returns the created Bill document or throws an error.
 */
exports.createBillForBooking = async (bookingId, paymentId, options = { skipRazorpay: false }) => {
  console.log('createBillForBooking called with bookingId:', bookingId, 'paymentId:', paymentId, 'options:', options);
  try {
    // Resolve the booking from all models
    const Booking = require('../models/Booking');
    const HomeVisitBooking = require('../models/HomeVisitBooking');
    const OnlineBooking = require('../models/OnlineBooking');
    const OfflineBooking = require('../models/OfflineBooking');
    const OfflineAppointment = require('../models/OfflineAppointment');

    let booking = await Booking.findById(bookingId) || await HomeVisitBooking.findById(bookingId) || await OnlineBooking.findById(bookingId) || await OfflineBooking.findById(bookingId) || await OfflineAppointment.findById(bookingId);
    if (!booking) throw new Error('Booking not found for createBillForBooking');

    // Get patient & physio info
    const Patient = require('../models/Patient');
    const Physiotherapist = require('../models/Physiotherapist');
    const patient = await Patient.findOne({ phoneNumber: booking.patientPhone });
    const physiotherapist = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });

    // Start with booking total, fall back to consultation fields
    console.log('[createBillForBooking] Booking fields snapshot:', { bookingTotal: booking.totalAmount, bookingCharges: booking.charges, bookingEstimated: booking.estimatedAmount, bookingConsultation: booking.consultationFee });
    let subtotal = Number(booking.totalAmount || booking.charges || booking.estimatedAmount || booking.consultationFee || 0);
    // If paymentId provided and subtotal is missing or we prefer payment amount as authoritative, attempt to fetch Razorpay payment
    try {
      if (paymentId) {
        const payment = await razorpay.payments.fetch(paymentId);
        if (payment && payment.amount) {
          const amtFromPayment = Number(payment.amount) / 100;
          // Use Razorpay payment amount if it differs from booking subtotal or subtotal is falsy
          if (!subtotal || subtotal === 0 || Math.abs(subtotal - amtFromPayment) > 0.01) {
            console.log('[createBillForBooking] Overriding subtotal using Razorpay payment amount (INR):', amtFromPayment, 'bookingSubtotal:', subtotal);
            subtotal = amtFromPayment;
          }
        }
      }
    } catch (err) {
      console.warn('[createBillForBooking] Could not fetch Razorpay payment for paymentId:', paymentId, err.message || err);
    }
    const TAX_RATE = 0; // No tax for medical services
    const taxAmount = 0;
    const totalAmount = subtotal;
    const invoiceDate = new Date().toISOString().split('T')[0];

    // If skipRazorpay true OR we are explicitly instructed, skip external invoice creation and just persist a local Bill.
    if (options.skipRazorpay) {
      // Create Bill doc locally
      const normalizedPhone = normalizePhoneDigits(booking.patientPhone);
      const Bill = require('../models/Bill');
      const localInvoiceNumber = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      const billDoc = new Bill({
        billNumber: localInvoiceNumber,
        bookingId: booking._id,
        patientPhone: booking.patientPhone,
        patientPhoneNormalized: normalizedPhone,
        patientName: patient?.fullName || booking.patientName || '',
        physioPhone: booking.physioPhone,
        physioName: booking.physioName || physiotherapist?.fullName || '',
        physioId: booking.physioId || physiotherapist?._id || null,
        appointmentDate: booking.date || booking.bookingDate || invoiceDate,
        appointmentTime: booking.time || booking.timeSlot || '00:00',
        serviceType: booking.serviceType || booking.bookingType || 'consultation',
        duration: booking.duration || 30,
        problemDescription: booking.problemDescription || '',
        amount: subtotal,
        tax: taxAmount,
        taxRate: TAX_RATE * 100,
        totalAmount: totalAmount,
        currency: 'INR',
        packageType: booking.packageType || 'perConsultation',
        numberOfSessions: booking.numberOfSessions || 1,
        paymentMethod: booking.paymentMethod || 'online',
        paymentStatus: booking.paymentStatus === 'paid' ? 'done' : (booking.paymentStatus || 'pending'),
        paymentId: paymentId || booking.paymentId || booking.razorpayPaymentId || null,
        razorpayPaymentId: booking.razorpayPaymentId || paymentId || null,
        status: 'issued',
        invoiceDate: invoiceDate,
        invoiceNumber: localInvoiceNumber,
        billId: null,
        billUrl: null,
        billData: {
          invoiceNumber: localInvoiceNumber,
          invoiceDate,
          paymentMethod: booking.paymentMethod || 'online',
          description: `Physiotherapy Session - ${booking.serviceType || booking.bookingType}`,
          subtotal,
          taxAmount,
          totalAmount,
        }
      });

      try {
        await billDoc.save();
      } catch (saveErr) {
        console.error('Error saving local billDoc (createBillForBooking skipRazorpay):', saveErr.message || saveErr);
        if (saveErr && saveErr.code === 11000 && saveErr.keyPattern && saveErr.keyPattern.invoiceNumber) {
          const retryInvoiceNum = `INV-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
          billDoc.invoiceNumber = retryInvoiceNum;
          billDoc.billNumber = retryInvoiceNum;
          billDoc.billData.invoiceNumber = retryInvoiceNum;
          console.log('Retrying billDoc.save with new invoiceNumber:', retryInvoiceNum);
          await billDoc.save();
        } else {
          throw saveErr;
        }
      }

      // Attach local bill reference to booking
      booking.billId = billDoc._id.toString();
      booking.billNumber = billDoc.billNumber;
      booking.billUrl = billDoc.billUrl || null;
      booking.billGeneratedAt = new Date();
      booking.billData = billDoc.billData;
      await booking.save();

      // Send payment confirmation WhatsApp message
      try {
        const NotificationService = require('../services/notificationService');
        console.log('[createBillForBooking] Sending payment confirmation WhatsApp for booking:', bookingId);
        await NotificationService.sendPaymentConfirmation(booking);
      } catch (whatsappErr) {
        console.error('[createBillForBooking] Error sending payment confirmation WhatsApp:', whatsappErr.message || whatsappErr);
        // Don't fail the bill creation if WhatsApp fails
      }

      return billDoc;
    }

    // Otherwise, if skipRazorpay is false, invoke existing generateBill controller to create Razorpay invoice and Bill doc as earlier implementation
    const fakeReq = { body: { bookingId, paymentId } };
    const fakeRes = { status: (c) => fakeRes, json: (o) => o };
    await exports.generateBill(fakeReq, fakeRes);
    const createdBill = await require('../models/Bill').findOne({ bookingId: booking._id });
    if (!createdBill) throw new Error('Bill generation finished but Bill not found in DB');

    // Send payment confirmation WhatsApp message
    try {
      const NotificationService = require('../services/notificationService');
      console.log('[createBillForBooking] Sending payment confirmation WhatsApp for booking (Razorpay):', bookingId);
      await NotificationService.sendPaymentConfirmation(booking);
    } catch (whatsappErr) {
      console.error('[createBillForBooking] Error sending payment confirmation WhatsApp (Razorpay):', whatsappErr.message || whatsappErr);
      // Don't fail the bill creation if WhatsApp fails
    }

    return createdBill;
  } catch (err) {
    console.error('createBillForBooking error:', err.message || err);
    throw err;
  }
};

/**
 * Fetch bill details for a specific booking
 */
exports.getBillDetails = async (req, res) => {
  try {
    const { bookingId } = req.params;

    console.log('📥 getBillDetails called with bookingId:', bookingId);
    console.log('   Type:', typeof bookingId);

    // First, try to find in Bill collection (if bills are stored separately)
    let billDoc = await Bill.findOne({ bookingId: bookingId });
    console.log('   Bill document found:', !!billDoc);

    // If not in Bill collection, try Booking collection
    let booking = null;
    if (!billDoc) {
      booking = await Booking.findById(bookingId);
      console.log('   Booking found:', !!booking);
      
      if (!booking) {
        console.error('   ❌ Neither Bill nor Booking found in database');
        // Try to find by alternative query if direct ID doesn't work
        const alternativeBooking = await Booking.findOne({ _id: bookingId });
        console.log('   Alternative search result:', !!alternativeBooking);
        
        if (!alternativeBooking) {
          return res.status(404).json({
            success: false,
            error: 'Booking not found',
          });
        }
        booking = alternativeBooking;
      }
    }

    // Use Bill document data if available, otherwise use Booking data
    const billData = billDoc || booking;
    console.log('   Using data from:', billDoc ? 'Bill collection' : 'Booking collection');
    console.log('   Bill/Booking billId:', billData.billId);
    console.log('   Bill/Booking billNumber:', billData.billNumber);
    console.log('   Has billData:', !!billData.billData);

    // Fetch physiotherapist details
    const physiotherapist = await Physiotherapist.findOne({
      phoneNumber: billData.physioPhone,
    });
    const patient = await Patient.findOne({
      phoneNumber: billData.patientPhone,
    });

    // If billId exists, fetch from Razorpay, otherwise use local bill data
    let invoiceData = null;
    if (billData.billId) {
      try {
        invoiceData = await razorpay.invoices.fetch(billData.billId);
      } catch (error) {
        console.warn('   ⚠️ Failed to fetch Razorpay invoice:', error.message);
      }
    }

    res.json({
      success: true,
      bill: {
        id: billData.billId,
        billNumber: billData.billNumber,
        url: billData.billUrl,
        invoiceData: invoiceData,
        bookingData: {
          date: billData.appointmentDate || billData.date,
          time: billData.appointmentTime || billData.time,
          duration: billData.duration,
          serviceType: billData.serviceType,
          charges: billData.amount || billData.charges,
        },
        patientDetails: {
          name: patient?.fullName || billData.patientName || 'Patient',
          phone: patient?.phoneNumber || billData.patientPhone,
          email: patient?.email || billData.patientEmail,
        },
        physiotherapistDetails: {
          name: physiotherapist?.fullName || billData.physioName || 'Physiotherapist',
          phone: physiotherapist?.phoneNumber || billData.physioPhone,
          email: physiotherapist?.email,
        },
        billData: billData.billData,
        generatedAt: billData.generatedAt || billData.billGeneratedAt || billData.issuedAt,
        paymentStatus: billData.paymentStatus,
        status: billData.status,
        totalAmount: billData.billData?.totalAmount || billData.totalAmount || billData.charges,
      },
    });
  } catch (error) {
    console.error('Error fetching bill details:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch bill details',
    });
  }
};

/**
 * Get all bills for a patient
 */
exports.getPatientBills = async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    const normalizedPhoneQuery = normalizePhoneDigits(phoneNumber);
    const { page = 1, limit = 10, status } = req.query;

    const skip = (page - 1) * limit;

    // Normalize phone number to search by a few candidate formats (e.g., +91 prefix or last 10 digits)
    const normalizePhoneCandidates = (phone) => {
      if (!phone) return [phone];
      const digits = ('' + phone).replace(/[^0-9]/g, '');
      const last10 = digits.slice(-10);
      const candidates = [phone, last10];
      if (!phone.startsWith('+91') && !phone.startsWith('91') && last10) candidates.push('+91' + last10);
      if (!phone.startsWith('0') && last10) candidates.push('0' + last10);
      return [...new Set(candidates.filter(Boolean))];
    };
    const phoneCandidates = normalizePhoneCandidates(phoneNumber);
    // add normalized last10 candidate if exists (avoid duplicates)
    if (normalizedPhoneQuery && !phoneCandidates.includes(normalizedPhoneQuery)) phoneCandidates.push(normalizedPhoneQuery);
    console.log('Searching bill collection for patientPhones:', phoneCandidates);

    // First, try to get bills from Bill collection
    let billsFromBillCollection = await Bill.find({
      $or: [
        { patientPhone: { $in: phoneCandidates } },
        { patientPhoneNormalized: { $in: phoneCandidates } }
      ]
    })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    console.log('📋 Bills from Bill collection:', billsFromBillCollection.length);

    // If bills exist in Bill collection, use them
    if (billsFromBillCollection.length > 0) {
      // Apply status filter if provided
      if (status && status !== 'list' && status !== 'all') {
        if (status === 'completed') {
          billsFromBillCollection = billsFromBillCollection.filter(
            bill => bill.status === 'completed' || bill.paymentStatus === 'done'
          );
        } else if (status === 'pending') {
          billsFromBillCollection = billsFromBillCollection.filter(
            bill => bill.status === 'pending' || bill.paymentStatus === 'pending'
          );
        } else {
          billsFromBillCollection = billsFromBillCollection.filter(
            bill => bill.status === status
          );
        }
      }

      const totalBills = await Bill.countDocuments({ patientPhone: phoneNumber });

      // Get physiotherapist details for each bill
      const billsWithDetails = await Promise.all(
        billsFromBillCollection.map(async (bill) => {
          console.log('Processing bill:', {
            billNumber: bill.billNumber,
            physioPhone: bill.physioPhone,
            physioName: bill.physioName,
            physioId: bill.physioId,
          });
          
          // Try lookup by phoneNumber first, then by ID
          let physio = await Physiotherapist.findOne({
            phoneNumber: bill.physioPhone,
          });
          
          // If not found by phone, try by ID
          if (!physio && bill.physioId) {
            physio = await Physiotherapist.findById(bill.physioId);
          }
          
          console.log('Found physio:', physio ? { id: physio._id, fullName: physio.fullName } : 'NOT FOUND');
          
          return {
            id: bill._id,
            billId: bill.billId,
            billNumber: bill.billNumber,
            billUrl: bill.billUrl,
            bookingId: bill.bookingId,
            date: bill.appointmentDate,
            time: bill.appointmentTime,
            serviceType: bill.serviceType,
            charges: bill.amount,  // Base amount without GST
            amount: bill.amount,   // Base amount without GST (display this)
            taxAmount: bill.tax || 0,
            totalAmount: bill.totalAmount,  // Total with GST (for reference only)
            status: bill.status,
            paymentStatus: bill.paymentStatus,
            physiotherapistName: physio?.fullName || bill.physioName || 'Physiotherapist',
            physioName: physio?.fullName || bill.physioName || 'Physiotherapist',
            generatedAt: bill.generatedAt || bill.issuedAt || bill.createdAt,
          };
        })
      );

      console.log('📊 Bills to send to frontend:', {
        timestamp: new Date().toISOString(),
        count: billsWithDetails.length,
        first_bill: billsWithDetails[0] ? {
          billNumber: billsWithDetails[0].billNumber,
          physiotherapistName: billsWithDetails[0].physiotherapistName,
          physioName: billsWithDetails[0].physioName,
          amount: billsWithDetails[0].amount,
        } : 'NO BILLS',
      });

      return res.json({
        success: true,
        bills: billsWithDetails,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalBills,
          pages: Math.ceil(totalBills / limit),
        },
      });
    }

    // Fallback to Booking collection if no bills in Bill collection
    let query = { patientPhone: { $in: phoneCandidates }, billId: { $ne: null } };

    // Filter by status if provided
    if (status && status !== 'list' && status !== 'all') {
      if (status === 'completed') {
        query.$or = [
          { status: 'completed' },
          { paymentStatus: 'done' }
        ];
      } else if (status === 'pending') {
        query.$or = [
          { status: 'pending' },
          { paymentStatus: 'pending' }
        ];
      } else {
        query.status = status;
      }
    }

    console.log('📋 Fallback to Booking collection');
    console.log('   Status filter:', status);
    console.log('   Query:', JSON.stringify(query, null, 2));

    let bills = await Booking.find(query)
      .sort({ billGeneratedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    console.log('   Found bills in Booking:', bills.length);

    // If no bills in Booking collection, try OnlineBooking collection
    if (bills.length === 0) {
      console.log('📋 Fallback to OnlineBooking collection');
      const OnlineBooking = require('../models/OnlineBooking');
      
      let onlineQuery = { patientPhone: { $in: phoneCandidates }, billNumber: { $ne: null } };
      
      if (status && status !== 'list' && status !== 'all') {
        if (status === 'completed') {
          onlineQuery.$or = [
            { status: 'completed' },
            { paymentStatus: 'done' }
          ];
        } else if (status === 'pending') {
          onlineQuery.$or = [
            { status: 'pending' },
            { paymentStatus: 'pending' }
          ];
        } else {
          onlineQuery.status = status;
        }
      }

      bills = await OnlineBooking.find(onlineQuery)
        .sort({ billGeneratedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit));

      console.log('   Found bills in OnlineBooking:', bills.length);
    }

    let total = await Booking.countDocuments(query);

    // Get physiotherapist details for each bill
    const billsWithDetails = await Promise.all(
      bills.map(async (bill) => {
        console.log('Processing booking bill:', {
          billNumber: bill.billNumber,
          physioPhone: bill.physioPhone,
          physioId: bill.physioId,
          isOnlineBooking: bill.bookingDate ? true : false,
        });
        
        // Try lookup by phoneNumber first, then by ID
        let physio = await Physiotherapist.findOne({
          phoneNumber: bill.physioPhone,
        });
        
        // If not found by phone, try by ID
        if (!physio && bill.physioId) {
          physio = await Physiotherapist.findById(bill.physioId);
        }
        
        console.log('Found physio from booking:', physio ? { id: physio._id, fullName: physio.fullName } : 'NOT FOUND');
        
        // Handle both Booking and OnlineBooking models
        const isOnlineBooking = bill.bookingDate ? true : false;
        
        return {
          id: bill._id,
          billId: bill.billId,
          billNumber: bill.billNumber,
          billUrl: bill.billUrl,
          bookingId: bill._id,
          date: isOnlineBooking ? bill.bookingDate?.toISOString().split('T')[0] : bill.date,
          time: isOnlineBooking ? bill.timeSlot : bill.time,
          serviceType: bill.serviceType || bill.bookingType || 'online_consultation',
          charges: bill.charges || bill.estimatedAmount || bill.consultationFee,
          amount: bill.charges || bill.estimatedAmount || bill.consultationFee,
          taxAmount: bill.billData?.taxAmount || 0,
          totalAmount: bill.billData?.totalAmount || bill.charges || bill.estimatedAmount || bill.consultationFee,
          status: bill.status,
          paymentStatus: bill.paymentStatus,
          physiotherapistName: physio?.fullName || bill.physioName || 'Physiotherapist',
          physioName: physio?.fullName || bill.physioName || 'Physiotherapist',
          generatedAt: bill.billGeneratedAt || bill.createdAt,
        };
      })
    );

    console.log('📊 Booking bills to send to frontend:', {
      timestamp: new Date().toISOString(),
      count: billsWithDetails.length,
      first_bill: billsWithDetails[0] ? {
        billNumber: billsWithDetails[0].billNumber,
        physiotherapistName: billsWithDetails[0].physiotherapistName,
        physioName: billsWithDetails[0].physioName,
        amount: billsWithDetails[0].amount,
      } : 'NO BILLS',
    });

    res.json({
      success: true,
      bills: billsWithDetails,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching patient bills:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch patient bills',
    });
  }
};

/**
 * Get bill PDF/Download URL
 */
exports.downloadBill = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        error: 'Booking not found',
      });
    }

    if (!booking.billId) {
      return res.status(404).json({
        success: false,
        error: 'No bill generated for this booking',
      });
    }

    // Fetch invoice from Razorpay
    const invoice = await razorpay.invoices.fetch(booking.billId);

    // Return bill download URL
    res.json({
      success: true,
      downloadUrl: invoice.short_url || `https://rzp.io/${booking.billId}`,
      billNumber: booking.billNumber,
      status: invoice.status,
    });
  } catch (error) {
    console.error('Error downloading bill:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to download bill',
    });
  }
};

/**
 * Resend bill to patient
 */
exports.resendBill = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        error: 'Booking not found',
      });
    }

    if (!booking.billId) {
      return res.status(404).json({
        success: false,
        error: 'No bill generated for this booking',
      });
    }

    // Send invoice via Razorpay
    const invoice = await razorpay.invoices.send(booking.billId, 'sms');

    res.json({
      success: true,
      message: 'Bill resent successfully to patient',
      invoice: invoice,
    });
  } catch (error) {
    console.error('Error resending bill:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to resend bill',
    });
  }
};

/**
 * Diagnostic endpoint to check patient's bookings and bill generation status
 * Helps debug bill-related issues
 */
exports.diagnosisPatientBookings = async (req, res) => {
  try {
    const { phoneNumber } = req.params;

    console.log(`🔍 Diagnostic check for patient: ${phoneNumber}`);

    // Get all bookings for this patient
    const allBookings = await Booking.find({ patientPhone: phoneNumber })
      .sort({ createdAt: -1 });

    console.log(`📊 Total bookings: ${allBookings.length}`);

    // Get bookings with payment
    const paidBookings = await Booking.find({ 
      patientPhone: phoneNumber,
      paymentStatus: 'done'
    }).sort({ createdAt: -1 });

    console.log(`💳 Paid bookings: ${paidBookings.length}`);

    // Get bookings with bills
    const billBookings = await Booking.find({ 
      patientPhone: phoneNumber,
      billId: { $ne: null }
    }).sort({ billGeneratedAt: -1 });

    console.log(`📄 Bookings with bills: ${billBookings.length}`);

    // Analyze each paid booking
    const analysis = paidBookings.map(booking => ({
      bookingId: booking._id,
      date: booking.date,
      time: booking.time,
      charges: booking.charges,
      paymentStatus: booking.paymentStatus,
      paymentId: booking.paymentId,
      bookingStatus: booking.status,
      billGenerated: !!booking.billId,
      billId: booking.billId || null,
      billNumber: booking.billNumber || null,
      billGeneratedAt: booking.billGeneratedAt || null,
      billData: {
        subtotal: booking.billData?.subtotal || null,
        taxAmount: booking.billData?.taxAmount || null,
        totalAmount: booking.billData?.totalAmount || null,
      },
      hasIssue: !booking.billId ? 'No bill generated' : 'OK'
    }));

    res.json({
      success: true,
      phoneNumber,
      summary: {
        totalBookings: allBookings.length,
        paidBookings: paidBookings.length,
        billsGenerated: billBookings.length,
        billGenerationRate: paidBookings.length > 0 ? `${Math.round((billBookings.length / paidBookings.length) * 100)}%` : 'N/A'
      },
      bookingAnalysis: analysis,
      recommendations: analysis.filter(b => b.hasIssue !== 'OK').length > 0 
        ? 'Some bookings are missing bills. Check server logs during payment verification.'
        : 'All paid bookings have bills generated correctly!'
    });

  } catch (error) {
    console.error('Error in diagnostic check:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to run diagnostic',
    });
  }
};
