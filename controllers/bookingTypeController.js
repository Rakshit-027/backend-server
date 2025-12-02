const HomeVisitBooking = require('../models/HomeVisitBooking');
const OfflineBooking = require('../models/OfflineBooking');
const OnlineBooking = require('../models/OnlineBooking');
const Physiotherapist = require('../models/Physiotherapist');

// Helper function to parse date string (yyyy-MM-dd) to local midnight
const parseBookingDate = (dateString) => {
  // Parse "yyyy-MM-dd" format
  const [year, month, day] = dateString.split('-');
  const date = new Date(year, parseInt(month) - 1, parseInt(day), 0, 0, 0, 0);
  console.log(`📅 Parsing booking date: "${dateString}" -> ${date.toISOString()} (local: ${date.toDateString()})`);
  return date;
};

// GET /api/active-package/:phoneNumber
exports.getActivePackage = async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    if (!phoneNumber) return res.status(400).json({ success: false, message: 'phoneNumber is required' });

    const TherapyPackage = require('../models/TherapyPackage');
    // Ensure expired packages are deactivated first
    await TherapyPackage.deactivateExpiredPackages();
    const activePackage = await TherapyPackage.hasActivePackage(phoneNumber);
    if (activePackage) {
      return res.json({ success: true, hasActivePackage: true, package: {
        id: activePackage._id,
        packageType: activePackage.packageType,
        startDate: activePackage.startDate,
        endDate: activePackage.endDate,
      }});
    }
    return res.json({ success: true, hasActivePackage: false });
  } catch (error) {
    console.error('Error in getActivePackage:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// POST /api/active-package
exports.createActivePackage = async (req, res) => {
  try {
    const { phoneNumber, packageType, numberOfSessions, physioPhone, startDate } = req.body;
    if (!phoneNumber || !packageType) return res.status(400).json({ success: false, message: 'phoneNumber and packageType are required' });

    // Map incoming packageType to stored enum values
    const map = {
      sevenDays: '7-day',
      '7-day': '7-day',
      fourteenDays: '14-day',
      '14-day': '14-day',
      twentyFiveDays: '25-day',
      '25-day': '25-day'
    };
    const mapped = map[packageType] || null;
    if (!mapped) return res.status(400).json({ success: false, message: 'Invalid packageType' });

    const TherapyPackage = require('../models/TherapyPackage');

    const sDate = startDate ? new Date(startDate) : new Date();
    const eDate = new Date(sDate);
    if (mapped === '7-day') eDate.setDate(sDate.getDate() + 7);
    else if (mapped === '14-day') eDate.setDate(sDate.getDate() + 14);
    else if (mapped === '25-day') eDate.setDate(sDate.getDate() + 25);

    const totalSessions = numberOfSessions || parseInt(mapped.split('-')[0]) || 0;

    const therapyPackage = new TherapyPackage({
      patientId: phoneNumber,
      packageType: mapped,
      startDate: sDate,
      endDate: eDate,
      isActive: true,
      physioPhone: physioPhone || null,
      totalSessions
    });

    await therapyPackage.save();

    return res.status(201).json({ success: true, package: {
      id: therapyPackage._id,
      patientId: therapyPackage.patientId,
      packageType: therapyPackage.packageType,
      startDate: therapyPackage.startDate,
      endDate: therapyPackage.endDate,
      totalSessions: therapyPackage.totalSessions
    }});
  } catch (error) {
    console.error('Error creating therapy package:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// DELETE /api/active-package/:phoneNumber
exports.deactivateActivePackage = async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    if (!phoneNumber) return res.status(400).json({ success: false, message: 'phoneNumber is required' });

    const TherapyPackage = require('../models/TherapyPackage');
    const result = await TherapyPackage.updateMany({ patientId: phoneNumber, isActive: true }, { $set: { isActive: false } });
    return res.json({ success: true, modifiedCount: result.modifiedCount || result.nModified || 0 });
  } catch (error) {
    console.error('Error deactivating therapy package:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Create Home Visit Booking
exports.createHomeVisitBooking = async (req, res) => {
  try {
    const {
      phoneNumber,
      physioId,
      physioName,
      bookingDate,
      timeSlot,
      patientAddress,
      patientPincode,
      location,
      problemDescription,
      estimatedAmount,
      patientName,
      paymentMethod,
      // Package fields
      packageType,
      numberOfSessions,
      packagePrice,
      sessionFee,
      totalAmount,
      // Razorpay payment fields
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
    } = req.body;

    // Validate required fields
    if (!phoneNumber || !physioId || !bookingDate || !timeSlot || !patientAddress) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
      });
    }

    // Verify physiotherapist exists
    const physio = await Physiotherapist.findById(physioId);
    if (!physio) {
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found',
      });
    }

    // Fetch patient to get referring doctor information
    const Patient = require('../models/Patient');
    const Doctor = require('../models/Doctor');
    
    let referredDoctorId = null;
    let referredDoctorPhone = null;
    let referredDoctorName = null;
    
    const patient = await Patient.findOne({ phoneNumber });
    if (patient && patient.referredBy) {
      referredDoctorId = patient.referredBy;
      referredDoctorPhone = patient.referredDoctorPhone;
      referredDoctorName = patient.referredDoctorName;
      
      // If we have doctor ID but missing name/phone, fetch doctor details
      if (!referredDoctorPhone || !referredDoctorName) {
        const doctor = await Doctor.findById(patient.referredBy);
        if (doctor) {
          referredDoctorPhone = doctor.phoneNumber;
          referredDoctorName = doctor.fullName;
        }
      }
    }

    // Determine if this is a package booking or single session
    const isPackageBooking = packageType && packageType !== 'perConsultation';
    const isIndividualBooking = !packageType || packageType === 'perConsultation';
    
    // Import TherapyPackage model for package validation and creation
    const TherapyPackage = require('../models/TherapyPackage');
    
    // Deactivate any expired packages before validation
    await TherapyPackage.deactivateExpiredPackages();
    
    // Check for active therapy package if booking individual appointment
    if (isIndividualBooking) {
      console.log('🔍 Checking for active therapy packages for patient:', phoneNumber);
      const activePackage = await TherapyPackage.hasActivePackage(phoneNumber);

      if (activePackage) {
        const endDateFormatted = activePackage.endDate.toISOString().split('T')[0];
        console.error(`❌ Booking rejected: Patient ${phoneNumber} has active ${activePackage.packageType} package until ${endDateFormatted}`);
        return res.status(400).json({
          success: false,
          message: `You already have an active ${activePackage.packageType} therapy package until ${endDateFormatted}. You cannot book individual appointments during this period.`
        });
      }
      console.log('✅ No active therapy package found - proceeding with individual booking');
    }
    
    // IMPORTANT: For package bookings, check if a pending/confirmed parent booking already exists
    if (isPackageBooking) {
      const existingPackageBooking = await HomeVisitBooking.findOne({
        patientPhone: phoneNumber,
        physioId: physioId,
        packageType: packageType,
        parentPackageBookingId: null, // Only look for parent bookings
        status: { $in: ['pending', 'confirmed'] }
      });
      
      if (existingPackageBooking) {
        console.log('⚠️ Package booking already exists for this patient/physio/package combination');
        return res.status(400).json({
          success: false,
          message: 'A booking for this package already exists. Please wait for physio to accept or contact support.',
          existingBooking: existingPackageBooking
        });
      }
    }
    
    // Calculate final amount based on booking type
    let finalSessionFee = sessionFee || physio.homeVisitFee || 500;
    let finalTotalAmount;
    
    if (isPackageBooking && totalAmount) {
      // Use package pricing if provided
      finalTotalAmount = totalAmount;
      console.log(`📦 Package booking: ${packageType} for ${numberOfSessions} sessions = ₹${finalTotalAmount}`);
    } else {
      // Use per-consultation pricing
      finalTotalAmount = totalAmount || estimatedAmount || finalSessionFee;
      console.log(`💰 Single session: ₹${finalSessionFee} = ₹${finalTotalAmount}`);
    }

    const homeVisitBooking = new HomeVisitBooking({
      patientPhone: phoneNumber,
      patientName,
      physioId,
      physioPhone: physio.phoneNumber, // Add physiotherapist's phone number
      physioName: physio.fullName || physioName,
      referredDoctorId,
      referredDoctorPhone,
      referredDoctorName,
      bookingDate: parseBookingDate(bookingDate), // Use helper to parse date correctly
      timeSlot,
      patientAddress,
      patientPincode,
      location,
      problemDescription,
      packageType: packageType || 'perConsultation',
      numberOfSessions: numberOfSessions || 1,
      estimatedAmount: finalTotalAmount,
      charges: finalTotalAmount,
      sessionFee: finalSessionFee,
      paymentMethod: paymentMethod || 'cash',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      paymentStatus: razorpay_payment_id ? 'paid' : 'unpaid',
    });

    homeVisitBooking.totalAmount = finalTotalAmount;

    const savedBooking = await homeVisitBooking.save();

    console.log('✅ Home visit booking saved:', {
      id: savedBooking._id,
      physioPhone: savedBooking.physioPhone,
      bookingDate: savedBooking.bookingDate,
      timeSlot: savedBooking.timeSlot,
    });

    // Create therapy package record if booking a package
    let therapyPackage = null;
    if (isPackageBooking) {
      console.log('📦 Creating therapy package record for home visit booking:', { patientPhone: phoneNumber, packageType });

      // Map packageType to our schema format
      const packageTypeMap = {
        'sevenDays': '7-day',
        'fourteenDays': '14-day',
        'twentyFiveDays': '25-day'
      };

      const mappedPackageType = packageTypeMap[packageType];
      const startDate = new Date();
      const endDate = new Date();

      // Calculate end date based on package type
      if (mappedPackageType === '7-day') {
        endDate.setDate(startDate.getDate() + 7);
      } else if (mappedPackageType === '14-day') {
        endDate.setDate(startDate.getDate() + 14);
      } else if (mappedPackageType === '25-day') {
        endDate.setDate(startDate.getDate() + 25);
      }

      // Calculate total sessions
      const totalSessions = numberOfSessions || parseInt(mappedPackageType.split('-')[0]);

      const TherapyPackage = require('../models/TherapyPackage');
      therapyPackage = new TherapyPackage({
        patientId: phoneNumber,
        packageType: mappedPackageType,
        startDate,
        endDate,
        isActive: true,
        physioPhone: physio.phoneNumber,
        totalSessions
      });

      console.log('📦 Therapy package object created:', {
        patientId: therapyPackage.patientId,
        packageType: therapyPackage.packageType,
        startDate: therapyPackage.startDate.toISOString(),
        endDate: therapyPackage.endDate.toISOString(),
        isActive: therapyPackage.isActive
      });

      await therapyPackage.save();
      console.log(`✅ Therapy package SAVED to database: ${mappedPackageType} for patient ${phoneNumber} until ${endDate.toISOString().split('T')[0]}`);
      console.log(`✅ Therapy package ID: ${therapyPackage._id}`);
    } else {
      console.log('ℹ️ Not a package booking, skipping therapy package creation. packageType:', packageType);
    }

    res.status(201).json({
      success: true,
      message: 'Home visit booking created successfully',
      data: savedBooking,
      therapyPackage: therapyPackage ? {
        id: therapyPackage._id,
        packageType: therapyPackage.packageType,
        endDate: therapyPackage.endDate.toISOString().split('T')[0]
      } : null
    });
  } catch (error) {
    console.error('Error creating home visit booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating home visit booking',
      error: error.message,
    });
  }
};

// Create Offline Appointment Booking
exports.createOfflineBooking = async (req, res) => {
  try {
    const {
      phoneNumber,
      physioId,
      physioName,
      bookingDate,
      timeSlot,
      clinicAddress,
      clinicLocation,
      problemDescription,
      estimatedAmount,
      patientName,
    } = req.body;

    // Validate required fields
    if (!phoneNumber || !physioId || !bookingDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
      });
    }

    // Verify physiotherapist exists
    const physio = await Physiotherapist.findById(physioId);
    if (!physio) {
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found',
      });
    }

    // Fetch patient to get referring doctor information
    const Patient = require('../models/Patient');
    const Doctor = require('../models/Doctor');
    
    let referredDoctorId = null;
    let referredDoctorPhone = null;
    let referredDoctorName = null;
    
    const patient = await Patient.findOne({ phoneNumber });
    if (patient && patient.referredBy) {
      referredDoctorId = patient.referredBy;
      referredDoctorPhone = patient.referredDoctorPhone;
      referredDoctorName = patient.referredDoctorName;
      
      // If we have doctor ID but missing name/phone, fetch doctor details
      if (!referredDoctorPhone || !referredDoctorName) {
        const doctor = await Doctor.findById(patient.referredBy);
        if (doctor) {
          referredDoctorPhone = doctor.phoneNumber;
          referredDoctorName = doctor.fullName;
        }
      }
    }

    // Check for active therapy package - patients cannot book if they have an active package
    const TherapyPackage = require('../models/TherapyPackage');
    
    // Deactivate any expired packages before validation
    await TherapyPackage.deactivateExpiredPackages();
    
    console.log('🔍 Checking for active therapy packages for patient:', phoneNumber);
    const activePackage = await TherapyPackage.hasActivePackage(phoneNumber);

    if (activePackage) {
      const endDateFormatted = activePackage.endDate.toISOString().split('T')[0];
      console.error(`❌ Offline booking rejected: Patient ${phoneNumber} has active ${activePackage.packageType} package until ${endDateFormatted}`);
      return res.status(400).json({
        success: false,
        message: `You already have an active ${activePackage.packageType} therapy package until ${endDateFormatted}. You cannot book individual appointments during this period.`
      });
    }
    console.log('✅ No active therapy package found - proceeding with offline booking');

    const offlineBooking = new OfflineBooking({
      patientPhone: phoneNumber,
      patientName,
      physioId,
      physioPhone: physio.phoneNumber, // Add physiotherapist's phone number
      physioName: physio.fullName || physioName,
      referredDoctorId,
      referredDoctorPhone,
      referredDoctorName,
      bookingDate: parseBookingDate(bookingDate), // Use helper to parse date correctly
      timeSlot,
      clinicAddress: clinicAddress || physio.clinicAddress || 'Clinic',
      clinicLocation: clinicLocation || physio.location,
      problemDescription,
      estimatedAmount: estimatedAmount || physio.offlineConsultationFee || 400,
      charges: estimatedAmount || physio.offlineConsultationFee || 400,
      consultationFee: physio.offlineConsultationFee || 400,
    });

    const savedBooking = await offlineBooking.save();

    res.status(201).json({
      success: true,
      message: 'Offline appointment booking created successfully',
      data: savedBooking,
    });
  } catch (error) {
    console.error('Error creating offline booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating offline booking',
      error: error.message,
    });
  }
};

// Create Online Consultation Booking
exports.createOnlineBooking = async (req, res) => {
  try {
    const {
      phoneNumber,
      physioId,
      physioName,
      bookingDate,
      timeSlot,
      consultationType,
      problemDescription,
      estimatedAmount,
      patientName,
      paymentMethod,
      // Package fields
      packageType,
      numberOfSessions,
      packagePrice,
      sessionFee,
      totalAmount,
      // Razorpay payment fields
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
    } = req.body;

    // Validate required fields
    if (!phoneNumber || !physioId || !bookingDate || !timeSlot) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
      });
    }

    // Verify physiotherapist exists
    const physio = await Physiotherapist.findById(physioId);
    if (!physio) {
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found',
      });
    }

    // Fetch patient to get referring doctor information
    const Patient = require('../models/Patient');
    const Doctor = require('../models/Doctor');
    
    let referredDoctorId = null;
    let referredDoctorPhone = null;
    let referredDoctorName = null;
    
    const patient = await Patient.findOne({ phoneNumber });
    if (patient && patient.referredBy) {
      referredDoctorId = patient.referredBy;
      referredDoctorPhone = patient.referredDoctorPhone;
      referredDoctorName = patient.referredDoctorName;
      
      // If we have doctor ID but missing name/phone, fetch doctor details
      if (!referredDoctorPhone || !referredDoctorName) {
        const doctor = await Doctor.findById(patient.referredBy);
        if (doctor) {
          referredDoctorPhone = doctor.phoneNumber;
          referredDoctorName = doctor.fullName;
        }
      }
    }

    // Determine if this is a package booking or single session
    const isPackageBooking = packageType && packageType !== 'perConsultation';
    const isIndividualBooking = !packageType || packageType === 'perConsultation';
    
    // Import TherapyPackage model for package validation and creation
    const TherapyPackage = require('../models/TherapyPackage');
    
    // Deactivate any expired packages before validation
    await TherapyPackage.deactivateExpiredPackages();
    
    // Check for active therapy package if booking individual appointment
    if (isIndividualBooking) {
      console.log('🔍 Checking for active therapy packages for patient:', phoneNumber);
      const activePackage = await TherapyPackage.hasActivePackage(phoneNumber);

      if (activePackage) {
        const endDateFormatted = activePackage.endDate.toISOString().split('T')[0];
        console.error(`❌ Booking rejected: Patient ${phoneNumber} has active ${activePackage.packageType} package until ${endDateFormatted}`);
        return res.status(400).json({
          success: false,
          message: `You already have an active ${activePackage.packageType} therapy package until ${endDateFormatted}. You cannot book individual appointments during this period.`
        });
      }
      console.log('✅ No active therapy package found - proceeding with individual booking');
    }
    
    // IMPORTANT: For package bookings, check if a pending/confirmed parent booking already exists
    if (isPackageBooking) {
      const existingPackageBooking = await OnlineBooking.findOne({
        patientPhone: phoneNumber,
        physioId: physioId,
        packageType: packageType,
        parentPackageBookingId: null, // Only look for parent bookings
        status: { $in: ['pending', 'confirmed'] }
      });
      
      if (existingPackageBooking) {
        console.log('⚠️ Package booking already exists for this patient/physio/package combination');
        return res.status(400).json({
          success: false,
          message: 'A booking for this package already exists. Please wait for physio to accept or contact support.',
          existingBooking: existingPackageBooking
        });
      }
    }
    
    // IMPORTANT: For individual bookings, check if a pending/confirmed booking already exists on the same date/time
    if (isIndividualBooking) {
      const duplicateBooking = await OnlineBooking.findOne({
        patientPhone: phoneNumber,
        physioId: physioId,
        bookingDate: parseBookingDate(bookingDate),
        timeSlot: timeSlot,
        status: { $in: ['pending', 'confirmed'] }
      });
      
      if (duplicateBooking) {
        console.log('⚠️ Booking already exists for this date/time/physio combination');
        return res.status(400).json({
          success: false,
          message: `You already have a booking with ${physio.fullName || 'this physiotherapist'} on this date and time. Please choose a different time slot.`
        });
      }
    }
    
    // Calculate final amount based on booking type
    let finalSessionFee = sessionFee || physio.onlineConsultationFee || 300;
    let finalTotalAmount;
    
    if (isPackageBooking && totalAmount) {
      // Use package pricing if provided
      finalTotalAmount = totalAmount;
      console.log(`📦 Package booking: ${packageType} for ${numberOfSessions} sessions = ₹${finalTotalAmount}`);
    } else {
      // Use per-consultation pricing
      finalTotalAmount = totalAmount || estimatedAmount || finalSessionFee;
      console.log(`💰 Single session: ₹${finalSessionFee} = ₹${finalTotalAmount}`);
    }

    const onlineBooking = new OnlineBooking({
      patientPhone: phoneNumber,
      patientName,
      physioId,
      physioPhone: physio.phoneNumber,
      physioName: physio.fullName || physioName,
      referredDoctorId,
      referredDoctorPhone,
      referredDoctorName,
      bookingDate: parseBookingDate(bookingDate),
      timeSlot,
      consultationType: consultationType || 'general',
      problemDescription,
      packageType: packageType || 'perConsultation',
      numberOfSessions: numberOfSessions || 1,
      estimatedAmount: finalTotalAmount,
      charges: finalTotalAmount,
      consultationFee: finalSessionFee,
      sessionFee: finalSessionFee,
      packagePrice: packagePrice,
      totalAmount: finalTotalAmount,
      paymentMethod: paymentMethod || 'online',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      paymentStatus: razorpay_payment_id ? 'paid' : 'pending',
    });

    const savedBooking = await onlineBooking.save();

    console.log('✅ Online booking saved:', {
      id: savedBooking._id,
      physioPhone: savedBooking.physioPhone,
      bookingDate: savedBooking.bookingDate,
      timeSlot: savedBooking.timeSlot,
    });

    // Generate bill for the online consultation booking
    try {
      const billController = require('./billController');
      if (razorpay_payment_id) {
        console.log('📄 Generating bill for online consultation booking with payment:', razorpay_payment_id);
        const bill = await billController.createBillForBooking(savedBooking._id, razorpay_payment_id, { skipRazorpay: false });
        console.log('✅ Bill generated for online consultation:', { billId: bill._id, billNumber: bill.billNumber });
      } else {
        console.log('ℹ️ No payment ID provided, skipping bill generation for now');
      }
    } catch (billErr) {
      console.error('⚠️ Warning: Failed to generate bill for online consultation:', billErr.message || billErr);
      // Don't fail the booking if bill generation fails - it can be generated later
    }

    // Create therapy package record if booking a package
    let therapyPackage = null;
    if (isPackageBooking) {
      console.log('📦 Creating therapy package record for online booking:', { patientPhone: phoneNumber, packageType });

      // Map packageType to our schema format
      const packageTypeMap = {
        'sevenDays': '7-day',
        'fourteenDays': '14-day',
        'twentyFiveDays': '25-day'
      };

      const mappedPackageType = packageTypeMap[packageType];
      const startDate = new Date();
      const endDate = new Date();

      // Calculate end date based on package type
      if (mappedPackageType === '7-day') {
        endDate.setDate(startDate.getDate() + 7);
      } else if (mappedPackageType === '14-day') {
        endDate.setDate(startDate.getDate() + 14);
      } else if (mappedPackageType === '25-day') {
        endDate.setDate(startDate.getDate() + 25);
      }

      // Calculate total sessions
      const totalSessions = numberOfSessions || parseInt(mappedPackageType.split('-')[0]);

      therapyPackage = new TherapyPackage({
        patientId: phoneNumber,
        packageType: mappedPackageType,
        startDate,
        endDate,
        isActive: true,
        physioPhone: physio.phoneNumber,
        totalSessions
      });

      console.log('📦 Therapy package object created:', {
        patientId: therapyPackage.patientId,
        packageType: therapyPackage.packageType,
        startDate: therapyPackage.startDate.toISOString(),
        endDate: therapyPackage.endDate.toISOString(),
        isActive: therapyPackage.isActive
      });

      await therapyPackage.save();
      console.log(`✅ Therapy package SAVED to database: ${mappedPackageType} for patient ${phoneNumber} until ${endDate.toISOString().split('T')[0]}`);
      console.log(`✅ Therapy package ID: ${therapyPackage._id}`);
    } else {
      console.log('ℹ️ Not a package booking, skipping therapy package creation. packageType:', packageType);
    }

    res.status(201).json({
      success: true,
      message: 'Online consultation booking created successfully',
      data: savedBooking,
      therapyPackage: therapyPackage ? {
        id: therapyPackage._id,
        packageType: therapyPackage.packageType,
        endDate: therapyPackage.endDate.toISOString().split('T')[0]
      } : null
    });
  } catch (error) {
    console.error('Error creating online booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating online booking',
      error: error.message,
    });
  }
};

// Get all home visit bookings for a patient
exports.getPatientHomeVisitBookings = async (req, res) => {
  try {
    const { phoneNumber } = req.query;

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number is required',
      });
    }

    const bookings = await HomeVisitBooking.find({ patientPhone: phoneNumber })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    console.error('Error fetching home visit bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bookings',
      error: error.message,
    });
  }
};

// Get all offline bookings for a patient
exports.getPatientOfflineBookings = async (req, res) => {
  try {
    const { phoneNumber } = req.query;

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number is required',
      });
    }

    const bookings = await OfflineBooking.find({ patientPhone: phoneNumber })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    console.error('Error fetching offline bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bookings',
      error: error.message,
    });
  }
};

// Get all online bookings for a patient
exports.getPatientOnlineBookings = async (req, res) => {
  try {
    const { phoneNumber } = req.query;

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        message: 'Phone number is required',
      });
    }

    const bookings = await OnlineBooking.find({ patientPhone: phoneNumber })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    console.error('Error fetching online bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bookings',
      error: error.message,
    });
  }
};

// Get physio bookings by type
exports.getPhysioHomeVisitBookings = async (req, res) => {
  try {
    const { physioId } = req.query;

    if (!physioId) {
      return res.status(400).json({
        success: false,
        message: 'Physio ID is required',
      });
    }

    const bookings = await HomeVisitBooking.find({ physioId })
      .sort({ bookingDate: 1 });

    res.status(200).json({
      success: true,
      data: bookings,
    });
  } catch (error) {
    console.error('Error fetching physio home visit bookings:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching bookings',
      error: error.message,
    });
  }
};

// Update booking status
exports.updateBookingStatus = async (req, res) => {
  try {
    const { bookingId, bookingType, status } = req.body;

    if (!bookingId || !bookingType || !status) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
      });
    }

    let booking;
    const updateData = { status };

    if (bookingType === 'home_visit') {
      booking = await HomeVisitBooking.findById(bookingId);
    } else if (bookingType === 'offline_appointment') {
      booking = await OfflineBooking.findById(bookingId);
    } else if (bookingType === 'online_consultation') {
      booking = await OnlineBooking.findById(bookingId);
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking type',
      });
    }

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    // BAN CHECK: If confirming appointment, check if physio is banned
    if (status === 'confirmed') {
      const Physiotherapist = require('../models/Physiotherapist');
      const physio = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
      
      if (physio && physio.isBanned) {
        // Check if ban expired
        if (physio.banExpiry && new Date() >= physio.banExpiry) {
          physio.isBanned = false;
          physio.banExpiry = null;
          physio.banReason = null;
          await physio.save();
          console.log(`✅ [Ban Lifted] Automatic ban lift for ${physio.fullName}`);
        } else {
          const banMessage = physio.banExpiry
            ? `Cannot accept appointment. You are banned until ${physio.banExpiry.toISOString().split('T')[0]}.`
            : `Cannot accept appointment. Your account is permanently banned.`;
          
          return res.status(403).json({
            success: false,
            message: banMessage,
            isBanned: true,
            banExpiry: physio.banExpiry,
            banReason: physio.banReason,
          });
        }
      }
    }

    // Update booking status
    if (bookingType === 'home_visit') {
      booking = await HomeVisitBooking.findByIdAndUpdate(bookingId, updateData, { new: true });
    } else if (bookingType === 'offline_appointment') {
      booking = await OfflineBooking.findByIdAndUpdate(bookingId, updateData, { new: true });
    } else if (bookingType === 'online_consultation') {
      booking = await OnlineBooking.findByIdAndUpdate(bookingId, updateData, { new: true });
    }

    // REJECTION HANDLING: Demerit Points, Refunds, and Bans
    if (status === 'rejected') {
      try {
        const Physiotherapist = require('../models/Physiotherapist');
        const Refund = require('../models/Refund');
        
        console.log('🚫 [Rejection] Processing rejection for booking:', bookingId);
        
        // 1. Deduct demerit points from physiotherapist
        const physio = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
        let demeritInfo = null;
        
        if (physio) {
          const previousPoints = physio.demeritPoints || 110;
          physio.demeritPoints = Math.max(0, previousPoints - 6);
          
          console.log(`⚠️ [Demerit] Physio ${physio.fullName} points: ${previousPoints} → ${physio.demeritPoints}`);
          
          // Store demerit info for response
          demeritInfo = {
            previousPoints,
            currentPoints: physio.demeritPoints,
            pointsDeducted: -6,
            warningIssued: false,
            banned: false,
            banDuration: null,
            banExpiry: null,
          };
          
          // 2. Check for warnings and bans
          if (physio.demeritPoints === 100 && !physio.warningIssued) {
            physio.warningIssued = true;
            physio.warningDate = new Date();
            demeritInfo.warningIssued = true;
            console.log(`⚠️ [Warning] Issued warning to ${physio.fullName} at 100 points`);
          } else if (physio.demeritPoints < 95 && physio.demeritPoints >= 85) {
            // 2-day ban
            physio.isBanned = true;
            const banExpiry = new Date();
            banExpiry.setDate(banExpiry.getDate() + 2);
            physio.banExpiry = banExpiry;
            physio.banReason = 'Demerit points below 95 - 2 day ban';
            demeritInfo.banned = true;
            demeritInfo.banDuration = '2 days';
            demeritInfo.banExpiry = banExpiry;
            console.log(`🚫 [Ban] Banned ${physio.fullName} for 2 days until ${banExpiry.toISOString()}`);
          } else if (physio.demeritPoints < 85) {
            // Permanent ban
            physio.isBanned = true;
            physio.banExpiry = null; // No expiry = permanent
            physio.banReason = 'Demerit points below 85 - Permanent ban';
            demeritInfo.banned = true;
            demeritInfo.banDuration = 'permanent';
            demeritInfo.banExpiry = null;
            console.log(`🚫 [Ban] PERMANENT BAN for ${physio.fullName}`);
          }
          
          await physio.save();
        }
        
        // 3. Create refund request if payment was made online
        const hasOnlinePayment = booking.razorpayPaymentId || booking.paymentMethod === 'online';
        if (hasOnlinePayment) {
          const refundData = {
            bookingId: booking._id,
            bookingType: bookingType === 'home_visit' ? 'HomeVisitBooking' : 
                        bookingType === 'offline_appointment' ? 'OfflineBooking' : 'OnlineBooking',
            patientPhone: booking.patientPhone || booking.phoneNumber,
            patientName: booking.patientName,
            physioPhone: booking.physioPhone,
            physioName: booking.physioName,
            razorpayPaymentId: booking.razorpayPaymentId,
            razorpayOrderId: booking.razorpayOrderId,
            amount: booking.totalAmount || booking.estimatedAmount || booking.charges || 0,
            rejectionReason: `Appointment rejected by physiotherapist`,
            status: 'pending',
          };
          
          const refund = new Refund(refundData);
          await refund.save();
          
          console.log(`💰 [Refund] Created refund request:`, {
            refundId: refund._id,
            amount: refund.amount,
            patientName: refund.patientName,
            razorpayPaymentId: refund.razorpayPaymentId
          });
        } else {
          console.log('ℹ️ [Refund] No online payment found, skipping refund creation');
        }
        
        // 4. Send notification to patient about rejection and refund
        try {
          const Notification = require('../models/Notification');
          
          const patientPhone = booking.patientPhone || booking.phoneNumber;
          const physioName = booking.physioName || 'Physiotherapist';
          const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : '';
          const timeStr = booking.timeSlot || booking.time || '';
          
          let notificationMessage = `Your appointment with ${physioName} scheduled for ${dateStr} at ${timeStr} has been rejected.`;
          
          if (hasOnlinePayment) {
            const amount = booking.totalAmount || booking.estimatedAmount || booking.charges || 0;
            notificationMessage += ` Your payment of ₹${amount} will be refunded within 30-40 minutes.`;
          }
          
          const notification = new Notification({
            userId: patientPhone,
            recipientPhone: patientPhone,
            recipientType: 'patient',
            type: 'appointment_rejected',
            title: 'Appointment Rejected',
            message: notificationMessage,
            relatedId: booking._id,
            relatedType: 'booking',
            priority: 'high',
            isRead: false,
            createdAt: new Date(),
          });
          
          await notification.save();
          console.log(`📱 [Notification] Sent rejection notification to patient ${patientPhone}`);
        } catch (notificationError) {
          console.error('❌ [Notification] Error sending patient notification:', notificationError.message);
          // Don't fail the rejection if notification fails
        }
        
        // Attach demerit info to booking for response
        booking._demeritInfo = demeritInfo;
        
      } catch (rejectionError) {
        console.error('❌ [Rejection] Error processing rejection logic:', rejectionError.message || rejectionError);
        // Don't fail the rejection if demerit/refund logic fails
      }
    }

    // COMPLETION HANDLING: Add demerit points back
    if (status === 'completed') {
      try {
        const Physiotherapist = require('../models/Physiotherapist');
        
        const physio = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
        if (physio) {
          const previousPoints = physio.demeritPoints || 110;
          physio.demeritPoints = Math.min(110, previousPoints + 1); // Max cap at 110
          
          console.log(`✅ [Completion] Physio ${physio.fullName} points: ${previousPoints} → ${physio.demeritPoints}`);
          
          // Check if ban should be lifted
          if (physio.isBanned && physio.banExpiry) {
            const now = new Date();
            if (now >= physio.banExpiry) {
              physio.isBanned = false;
              physio.banExpiry = null;
              physio.banReason = null;
              console.log(`🎉 [Unban] Lifted ban for ${physio.fullName}`);
            }
          }
          
          await physio.save();
        }
      } catch (completionError) {
        console.error('❌ [Completion] Error adding demerit points:', completionError.message || completionError);
      }
    }

    // Send WhatsApp notification for home visit confirmation
    if (bookingType === 'home_visit' && status === 'confirmed') {
      try {
        const NotificationService = require('../services/notificationService');
        const fast2smsService = require('../services/fast2smsService');
        const fast2smsTemplates = require('../config/fast2smsTemplates');
        
        console.log('[updateBookingStatus] Sending home visit confirmation WhatsApp for booking:', bookingId);
        
        // Format date and time for display
        const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : '';
        const timeStr = booking.timeSlot || '';
        const patientName = booking.patientName || '';
        const physioName = booking.physioName || '';
        const physioContact = booking.physioPhone || '';
        const address = booking.patientAddress || '';
        
        // Get template and prepare variables
        const template = fast2smsTemplates.home_visit_confirmed;
        if (template) {
          const varValues = [patientName, physioName, physioContact, dateStr, timeStr, address];
          
          // Format phone number to country code (assuming India, 91) if needed
          let phone = String(booking.patientPhone || '').trim().replace(/[^0-9]/g, '');
          if (phone.length === 10) phone = '91' + phone;
          if (phone.startsWith('0')) phone = phone.replace(/^0+/, '');
          
          if (phone) {
            const response = await fast2smsService.sendWhatsAppTemplate(phone, template.id, varValues);
            console.log('[updateBookingStatus] Home visit confirmation WhatsApp sent:', response);
            
            // Update booking with WhatsApp send details
            booking.lastWhatsAppSend = {
              success: (response && (response.success === true || response.status === 'OK' || response.status === 'ok')) || false,
              providerResponse: response,
              attemptedAt: new Date(),
              type: 'home_visit_confirmed'
            };
            await booking.save();
          }
        }
      } catch (whatsappError) {
        console.error('[updateBookingStatus] Error sending WhatsApp notification:', whatsappError.message || whatsappError);
        // Don't fail the status update if WhatsApp fails
      }
    }

    // Send WhatsApp notification for online consultation confirmation
    if (bookingType === 'online_consultation' && status === 'confirmed') {
      try {
        const fast2smsService = require('../services/fast2smsService');
        const fast2smsTemplates = require('../config/fast2smsTemplates');
        
        console.log('[updateBookingStatus] Sending online consultation confirmation WhatsApp for booking:', bookingId);
        
        // Format date and time for display
        const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : '';
        const timeStr = booking.timeSlot || '';
        const patientName = booking.patientName || '';
        const practitioner = booking.physioName || '';
        const meetingLink = booking.meetingLink || '';
        
        // Get template and prepare variables
        const template = fast2smsTemplates.online_consultation_confirmed;
        if (template) {
          const varValues = [patientName, practitioner, dateStr, timeStr, meetingLink];
          
          // Format phone number to country code (assuming India, 91) if needed
          let phone = String(booking.patientPhone || '').trim().replace(/[^0-9]/g, '');
          if (phone.length === 10) phone = '91' + phone;
          if (phone.startsWith('0')) phone = phone.replace(/^0+/, '');
          
          if (phone) {
            const response = await fast2smsService.sendWhatsAppTemplate(phone, template.id, varValues);
            console.log('[updateBookingStatus] Online consultation confirmation WhatsApp sent:', response);
            
            // Update booking with WhatsApp send details
            booking.lastWhatsAppSend = {
              success: (response && (response.success === true || response.status === 'OK' || response.status === 'ok')) || false,
              providerResponse: response,
              attemptedAt: new Date(),
              type: 'online_consultation_confirmed'
            };
            await booking.save();
          }
        }
      } catch (whatsappError) {
        console.error('[updateBookingStatus] Error sending WhatsApp notification:', whatsappError.message || whatsappError);
        // Don't fail the status update if WhatsApp fails
      }
    }

    // Send WhatsApp notification for clinic appointment confirmation
    if (bookingType === 'offline_appointment' && status === 'confirmed') {
      try {
        const fast2smsService = require('../services/fast2smsService');
        const fast2smsTemplates = require('../config/fast2smsTemplates');
        
        console.log('[updateBookingStatus] Sending clinic appointment confirmation WhatsApp for booking:', bookingId);
        
        // Format date and time for display
        const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : '';
        const timeStr = booking.timeSlot || '';
        const patientName = booking.patientName || '';
        const physioName = booking.physioName || '';
        const clinicLocation = booking.clinicAddress || booking.clinicLocation || '';
        
        // Get template and prepare variables
        const template = fast2smsTemplates.clinic_appointment_confirmed;
        if (template) {
          const varValues = [patientName, physioName, dateStr, timeStr, clinicLocation];
          
          // Format phone number to country code (assuming India, 91) if needed
          let phone = String(booking.patientPhone || '').trim().replace(/[^0-9]/g, '');
          if (phone.length === 10) phone = '91' + phone;
          if (phone.startsWith('0')) phone = phone.replace(/^0+/, '');
          
          if (phone) {
            const response = await fast2smsService.sendWhatsAppTemplate(phone, template.id, varValues);
            console.log('[updateBookingStatus] Clinic appointment confirmation WhatsApp sent:', response);
            
            // Update booking with WhatsApp send details
            booking.lastWhatsAppSend = {
              success: (response && (response.success === true || response.status === 'OK' || response.status === 'ok')) || false,
              providerResponse: response,
              attemptedAt: new Date(),
              type: 'clinic_appointment_confirmed'
            };
            await booking.save();
          }
        }
      } catch (whatsappError) {
        console.error('[updateBookingStatus] Error sending WhatsApp notification:', whatsappError.message || whatsappError);
        // Don't fail the status update if WhatsApp fails
      }
    }

    res.status(200).json({
      success: true,
      message: 'Booking status updated successfully',
      data: booking,
      demeritInfo: booking._demeritInfo || null,
    });
  } catch (error) {
    console.error('Error updating booking status:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating booking status',
      error: error.message,
    });
  }
};

// Cancel booking
exports.cancelBooking = async (req, res) => {
  try {
    const { bookingId, bookingType } = req.body;

    if (!bookingId || !bookingType) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields',
      });
    }

    let booking;

    if (bookingType === 'home_visit') {
      booking = await HomeVisitBooking.findByIdAndUpdate(bookingId, { status: 'cancelled' }, { new: true });
    } else if (bookingType === 'offline_appointment') {
      booking = await OfflineBooking.findByIdAndUpdate(bookingId, { status: 'cancelled' }, { new: true });
    } else if (bookingType === 'online_consultation') {
      booking = await OnlineBooking.findByIdAndUpdate(bookingId, { status: 'cancelled' }, { new: true });
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking type',
      });
    }

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Booking cancelled successfully',
      data: booking,
    });
  } catch (error) {
    console.error('Error cancelling booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error cancelling booking',
      error: error.message,
    });
  }
};

// Submit Progress Form and Complete Appointment
exports.submitProgressForm = async (req, res) => {
  try {
    const {
      bookingId,
      bookingType,
      physioPhone,
      progressForm
    } = req.body;

    // Validate required fields
    if (!bookingId || !bookingType || !physioPhone || !progressForm) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: bookingId, bookingType, physioPhone, and progressForm are required',
      });
    }

    // Validate progress form fields
    const {
      treatmentSummary,
      progressNotes,
      exercisesRecommended,
      nextSteps,
      outcomeAssessment,
      physiotherapistRemarks
    } = progressForm;

    if (!treatmentSummary || !progressNotes) {
      return res.status(400).json({
        success: false,
        message: 'Treatment summary and progress notes are required',
      });
    }

    let booking;
    const progressFormData = {
      progressForm: {
        treatmentSummary,
        progressNotes,
        exercisesRecommended: exercisesRecommended || '',
        nextSteps: nextSteps || '',
        outcomeAssessment: outcomeAssessment || '',
        physiotherapistRemarks: physiotherapistRemarks || '',
        completedAt: new Date(),
        completedBy: physioPhone
      },
      status: 'completed'
    };

    // Update the appropriate booking model
    if (bookingType === 'home_visit') {
      booking = await HomeVisitBooking.findById(bookingId);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Home visit booking not found',
        });
      }
      
      // Verify physiotherapist is authorized
      if (booking.physioPhone !== physioPhone) {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized: You are not the assigned physiotherapist for this booking',
        });
      }

      Object.assign(booking, progressFormData);
      await booking.save();
      
    } else if (bookingType === 'offline_appointment') {
      booking = await OfflineBooking.findById(bookingId);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Offline appointment booking not found',
        });
      }
      
      // Verify physiotherapist is authorized
      if (booking.physioPhone !== physioPhone) {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized: You are not the assigned physiotherapist for this booking',
        });
      }

      Object.assign(booking, progressFormData);
      await booking.save();
      
    } else if (bookingType === 'online_consultation') {
      booking = await OnlineBooking.findById(bookingId);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Online consultation booking not found',
        });
      }
      
      // Verify physiotherapist is authorized
      if (booking.physioPhone !== physioPhone) {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized: You are not the assigned physiotherapist for this booking',
        });
      }

      Object.assign(booking, progressFormData);
      await booking.save();
      
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking type. Must be: home_visit, offline_appointment, or online_consultation',
      });
    }

    console.log(`✅ Progress form submitted for ${bookingType} booking ${bookingId} by physio ${physioPhone}`);

    res.status(200).json({
      success: true,
      message: 'Progress form submitted and appointment marked as completed',
      data: booking,
    });
  } catch (error) {
    console.error('Error submitting progress form:', error);
    res.status(500).json({
      success: false,
      message: 'Error submitting progress form',
      error: error.message,
    });
  }
};

// Get Home Visit Booking by ID
exports.getHomeVisitBookingById = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const booking = await HomeVisitBooking.findById(bookingId);
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Home visit booking not found',
      });
    }
    
    res.status(200).json(booking);
  } catch (error) {
    console.error('Error fetching home visit booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching booking',
      error: error.message,
    });
  }
};

// Get Offline Booking by ID
exports.getOfflineBookingById = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const booking = await OfflineBooking.findById(bookingId);
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Offline booking not found',
      });
    }
    
    res.status(200).json(booking);
  } catch (error) {
    console.error('Error fetching offline booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching booking',
      error: error.message,
    });
  }
};

// Get Online Booking by ID
exports.getOnlineBookingById = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const booking = await OnlineBooking.findById(bookingId);
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Online consultation booking not found',
      });
    }
    
    res.status(200).json(booking);
  } catch (error) {
    console.error('Error fetching online booking:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching booking',
      error: error.message,
    });
  }
};
