const Physiotherapist = require('../models/Physiotherapist');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const mongoose = require('mongoose');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const jwt = require('jsonwebtoken');

// Generate a random OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Helper function to validate and convert physioId to ObjectId
const validatePhysioId = (physioId) => {
  console.log('[validatePhysioId] Called with:', physioId, 'type:', typeof physioId);

  if (!physioId) {
    console.error('[validatePhysioId] PhysioId is null or undefined');
    throw new Error('Physiotherapist ID is required.');
  }

  // Handle case where physioId might be an object
  const idString = typeof physioId === 'object' ? physioId.toString() : physioId;
  
  if (!mongoose.Types.ObjectId.isValid(idString)) {
    console.error('[validatePhysioId] Invalid ObjectId format:', idString);
    throw new Error('Invalid Physiotherapist ID format.');
  }

  const objectId = new mongoose.Types.ObjectId(idString);
  console.log('[validatePhysioId] Converted to ObjectId:', objectId.toString());
  return objectId;
};

// Step 1: Initiate Phone Verification
exports.initiatePhoneVerification = async (req, res) => {
  try {
    let { phoneNumber } = req.body;

    console.log('[initiatePhoneVerification] Starting for phone:', phoneNumber);

    if (!phoneNumber) {
      return res.status(400).json({ success: false, message: 'Phone number is required.' });
    }

    // Normalize phone number: extract last 10 digits and validate them
    const numericOnly = String(phoneNumber).replace(/[^0-9]/g, '');
    const digits = numericOnly.slice(-10);
    console.log('[initiatePhoneVerification] Raw input:', phoneNumber, 'numericOnly:', numericOnly, 'digits:', digits);

    if (digits.length !== 10) {
      console.log('[initiatePhoneVerification] Invalid phone length:', digits.length);
      return res.status(400).json({ success: false, message: 'Phone number must be 10 digits.' });
    }

    console.log('[initiatePhoneVerification] Normalized digits:', digits);

    // CHECK 1: Verify phone number is not already registered as a Patient (try all formats)
    console.log('[initiatePhoneVerification] Checking if phone exists in Patient collection with digits:', digits);
    const existingPatient = await Patient.findOne({
      $or: [
        { phoneNumber: digits },
        { phoneNumber: '+91' + digits },
        { phoneNumber: '91' + digits }
      ]
    });
    if (existingPatient) {
      console.log('[initiatePhoneVerification] Phone number already registered as Patient');
      return res.status(409).json({
        success: false,
        code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
        message: 'This phone number is already registered as a Patient. You cannot create a Physiotherapist account with this number.',
        existingRole: 'patient',
        existingPhoneNumber: digits
      });
    }

    // CHECK 2: Verify phone number is not already registered as a Doctor (try all formats)
    console.log('[initiatePhoneVerification] Checking if phone exists in Doctor collection with digits:', digits);
    const existingDoctor = await Doctor.findOne({
      $or: [
        { phoneNumber: digits },
        { phoneNumber: '+91' + digits },
        { phoneNumber: '91' + digits }
      ]
    });
    if (existingDoctor) {
      console.log('[initiatePhoneVerification] Phone number already registered as Doctor');
      return res.status(409).json({
        success: false,
        code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
        message: 'This phone number is already registered as a Doctor. You cannot create a Physiotherapist account with this number.',
        existingRole: 'doctor',
        existingPhoneNumber: digits
      });
    }

    // Store in +91 format consistently for physiotherapist
    phoneNumber = '+91' + digits;
    console.log('[initiatePhoneVerification] Normalized phone number for physio:', phoneNumber);

    // Log the current state of any existing records
    const existingRecords = await Physiotherapist.find({ phoneNumber });
    console.log('[initiatePhoneVerification] Existing records:', 
      existingRecords.map(record => ({
        id: record._id.toString(),
        step: record.signupStep,
        verified: record.phoneVerified
      })));

    // Check if physiotherapist already exists
    console.log('[initiatePhoneVerification] Checking if physio exists with phone:', phoneNumber);
    let physio = await Physiotherapist.findOne({ phoneNumber });
    console.log('[initiatePhoneVerification] Existing physio found:', physio ? 'Yes (ID: ' + physio._id.toString() + ')' : 'No');

    if (!physio) {
      // Create new physiotherapist with OTP
      console.log('[initiatePhoneVerification] Creating new physiotherapist');
      const otp = generateOTP();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      physio = new Physiotherapist({
        phoneNumber,
        otp,
        otpExpiry,
        signupStep: 1,
        phoneVerified: false,
        applicationStatus: 'in_progress',
        applicationStatus: 'in_progress',
      });
      
      try {
        console.log('[initiatePhoneVerification] Saving new physio to database');
        await physio.save();
        console.log('[initiatePhoneVerification] New physio saved with ID:', physio._id.toString());
      } catch (saveError) {
        console.error('[initiatePhoneVerification] Save error:', saveError.message);
        
        // Handle duplicate key error
        if (saveError.code === 11000) {
          console.log('[initiatePhoneVerification] Duplicate phone number detected, finding existing record');
          physio = await Physiotherapist.findOne({ phoneNumber });
          if (physio) {
            console.log('[initiatePhoneVerification] Found existing physio after duplicate error:', physio._id.toString());
          }
        } else {
          throw saveError;
        }
      }
    } else {
      // Update existing physiotherapist with new OTP
      console.log('[initiatePhoneVerification] Updating existing physio with ID:', physio._id.toString());
      const otp = generateOTP();
      const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);
      physio.otp = otp;
      physio.otpExpiry = otpExpiry;
      await physio.save();
      console.log('[initiatePhoneVerification] Existing physio updated with new OTP');
    }

    // Final verification: Ensure the record exists before returning
    if (!physio._id) {
      throw new Error('PhysioId is undefined after save/update');
    }

    console.log('[initiatePhoneVerification] Final verification - querying by ID:', physio._id.toString());
    const verifyPhysio = await Physiotherapist.findById(physio._id);
    if (!verifyPhysio) {
      console.error('[initiatePhoneVerification] CRITICAL: Record not found after save!');
      throw new Error('Failed to create/retrieve physiotherapist record');
    }
    console.log('[initiatePhoneVerification] Verification successful - record exists in DB');

    // Send OTP via centralized fast2smsService (better encoding, logging, retries can be added here)
    try {
      let formattedNumber = String(phoneNumber).trim().replace(/[^0-9]/g, '');
      if (formattedNumber.length === 10) formattedNumber = '91' + formattedNumber;
      if (formattedNumber.startsWith('0')) {
        formattedNumber = formattedNumber.replace(/^0+/, '');
        if (formattedNumber.length === 10) formattedNumber = '91' + formattedNumber;
      }

      console.log(`[initiatePhoneVerification] Sending OTP ${physio.otp} to ${phoneNumber} (normalized: ${formattedNumber})`);
      
      // Check for OTP bypass in development
      if (process.env.BYPASS_OTP === 'true') {
        console.log('[initiatePhoneVerification] OTP bypass enabled - skipping send');
      } else {
        const fast2smsService = require('../services/fast2smsService');
        const sendRes = await fast2smsService.sendWhatsAppTemplate(formattedNumber, process.env.FAST2SMS_OTP_MESSAGE_ID, [physio.otp]);
        console.log('[initiatePhoneVerification] Fast2SMS Response:', JSON.stringify(sendRes, null, 2));
        if (sendRes && (sendRes.return === true || sendRes.success === true)) {
          console.log(`✅ OTP sent successfully to ${phoneNumber} via Fast2SMS`);
        } else {
          console.warn('⚠️ Fast2SMS returned non-success response:', sendRes);
        }
      }
    } catch (smsError) {
      console.error('❌ Error sending OTP via Fast2SMS:');
      console.error('   Message:', smsError.message || smsError);
      if (smsError.response) {
        console.error('   Status:', smsError.response.status);
        console.error('   Data:', smsError.response.data);
      }
      // Don't throw - allow signup to proceed even if SMS fails for testing
      console.log('Proceeding with signup despite SMS error for testing purposes');
    }

    res.json({
      success: true,
      message: 'OTP sent to phone number.',
      physioId: physio._id.toString(),
    });
  } catch (error) {
    console.error('[initiatePhoneVerification] Error:', error.message, error.stack);
    res.status(500).json({ success: false, message: 'Error initiating phone verification.', error: error.message });
  }
};

// Step 1: Verify OTP and Mark Phone as Verified
exports.verifyOTP = async (req, res) => {
  try {
    const { physioId, otp } = req.body;

    if (!physioId || !otp) {
      return res.status(400).json({ success: false, message: 'Physiotherapist ID and OTP are required.' });
    }

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);

    if (!physio) {
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    // Check if OTP is correct and not expired
    // Check for OTP bypass in development
    if (process.env.BYPASS_OTP === 'true') {
      console.log('[verifyOTP] OTP bypass enabled - skipping verification');
    } else {
      if (physio.otp !== otp) {
        return res.status(400).json({ success: false, message: 'Invalid OTP.' });
      }

      if (new Date() > physio.otpExpiry) {
        return res.status(400).json({ success: false, message: 'OTP has expired.' });
      }
    }

    // Mark phone as verified and move to Step 2
    physio.phoneVerified = true;
    physio.signupStep = 2;
    physio.otp = undefined;
    physio.otpExpiry = undefined;
    await physio.save();

    res.json({
      success: true,
      message: 'Phone verified successfully. Proceed to Step 2.',
      physioId: physio._id.toString(),
    });
  } catch (error) {
    console.error('Error verifying OTP:', error);
    res.status(500).json({ success: false, message: 'Error verifying OTP.', error: error.message });
  }
};

// Get Current Step for Resumable Signup Flow
exports.getCurrentStep = async (req, res) => {
  try {
    const { physioId } = req.params;

    console.log('[getCurrentStep] Checking current step for physioId:', physioId);

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
      console.log('[getCurrentStep] Converted to ObjectId:', objectId.toString());
    } catch (err) {
      console.error('[getCurrentStep] ID validation failed:', err.message);
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);

    if (!physio) {
      console.error('[getCurrentStep] Physiotherapist not found for ID:', objectId.toString());
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found',
      });
    }

    console.log('[getCurrentStep] Found physio at step:', physio.signupStep);

    // Determine the current step based on what data has been filled
    let currentStep = physio.signupStep || 1;

    // If phone is verified, they're at least at step 2
    if (physio.phoneVerified) {
      currentStep = Math.max(currentStep, 2);
    }

    // If basic details are filled, they're at least at step 2
    if (physio.fullName && physio.email) {
      currentStep = Math.max(currentStep, 2);
    }

    // If bank details are filled, they're at least at step 3
    if (physio.upiId || physio.accountHolderName) {
      currentStep = Math.max(currentStep, 3);
    }

    // If documents are uploaded, they're at least at step 4
    if (physio.governmentId || physio.educationCertificate) {
      currentStep = Math.max(currentStep, 4);
    }

    // If consent is submitted, they're at least at step 5
    if (physio.consentFormSignedUrl) {
      currentStep = Math.max(currentStep, 5);
    }

    // If specializations are filled, they're at step 6
    if (physio.specializations && physio.specializations.length > 0) {
      currentStep = Math.max(currentStep, 6);
    }

    res.json({
      success: true,
      currentStep: currentStep,
      phoneVerified: physio.phoneVerified || false,
      applicationStatus: physio.applicationStatus || 'in_progress',
      physioId: physio._id.toString(),
    });
  } catch (error) {
    console.error('[getCurrentStep] Error:', error.message);
    res.status(500).json({
      success: false,
      message: 'Error fetching current step',
      error: error.message,
    });
  }
};

// Step 2: Update Basic Details
exports.updateBasicDetails = async (req, res) => {
  try {
    const { physioId } = req.params;
    const {
      fullName, gender, dateOfBirth, email, qualification,
      yearsOfExperience, specializations, address, city, state,
      pinCode, councilName, registrationNumber, registrationYear,
      acceptsOnlineConsultation, location
    } = req.body;

    console.log('[updateBasicDetails] Received physioId:', physioId);
    console.log('[updateBasicDetails] Is valid ObjectId:', mongoose.Types.ObjectId.isValid(physioId));

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
      console.log('[updateBasicDetails] Converted to ObjectId:', objectId.toString());
    } catch (err) {
      console.error('[updateBasicDetails] ID validation failed:', err.message);
      return res.status(400).json({ success: false, message: err.message });
    }

    console.log('[updateBasicDetails] Querying database for physioId:', objectId.toString());
    const physio = await Physiotherapist.findById(objectId);
    console.log('[updateBasicDetails] Query result:', physio ? 'Found' : 'Not found');

    if (!physio) {
      console.error('[updateBasicDetails] Physiotherapist not found for ID:', objectId.toString());
      
      // Check if a temporary record exists
      const tempPhysio = await Physiotherapist.findOne({ 
        phoneNumber: req.body.phoneNumber,
        signupStep: 1
      });

      if (tempPhysio) {
        console.log('[updateBasicDetails] Found record with matching phone number:', tempPhysio._id.toString());
        return res.status(404).json({
          success: false,
          message: 'Session expired. Please restart signup process.',
          debug: {
            providedId: physioId,
            foundId: tempPhysio._id.toString(),
            signupStep: tempPhysio.signupStep
          }
        });
      }

      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found.',
        debug: {
          providedId: physioId,
          convertedId: objectId.toString()
        }
      });
    }

    // Handle profile picture upload from S3
    // When using multer-s3, req.file.location contains the full S3 URL
    let profilePictureUrl = physio.profilePicture;
    if (req.file) {
      profilePictureUrl = req.file.location; // S3 URL is already complete
      console.log('[updateBasicDetails] Profile picture uploaded to S3:', profilePictureUrl);
    }

    // Update basic details
    physio.fullName = fullName;
    physio.gender = gender;
    physio.dateOfBirth = dateOfBirth;
    physio.email = email;
    physio.qualification = qualification;
    physio.yearsOfExperience = yearsOfExperience;
    // Update designation based on years of experience
    try {
      const expNum = parseInt(yearsOfExperience || 0, 10) || 0;
      physio.designation = expNum >= 3 ? 'Senior' : 'Junior';
      console.log('[updateBasicDetails] Computed designation:', physio.designation, 'from yearsOfExperience:', expNum);
    } catch (e) {
      console.warn('[updateBasicDetails] Could not compute designation:', e.message || e);
    }
    physio.specializations = specializations;
    physio.address = address;
    physio.city = city;
    physio.state = state;
    physio.pinCode = pinCode;
    physio.councilName = councilName;
    physio.registrationNumber = registrationNumber;
    physio.registrationYear = registrationYear;
    physio.profilePicture = profilePictureUrl;
    // Handle acceptsOnlineConsultation - convert string to boolean if needed
    console.log('[updateBasicDetails] acceptsOnlineConsultation raw value:', acceptsOnlineConsultation, 'type:', typeof acceptsOnlineConsultation);
    physio.acceptsOnlineConsultation = acceptsOnlineConsultation === true || acceptsOnlineConsultation === 'true';
    console.log('[updateBasicDetails] acceptsOnlineConsultation converted to:', physio.acceptsOnlineConsultation);
    
    // Save location if provided
    if (location) {
      // Handle location if it comes as JSON string from FormData
      const locationData = typeof location === 'string' ? JSON.parse(location) : location;
      if (locationData && locationData.lat && locationData.lng) {
        physio.location = {
          lat: locationData.lat,
          lng: locationData.lng
        };
        console.log('[updateBasicDetails] Location saved:', physio.location);
      }
    } else if (location && location.lat && location.lng) {
      physio.location = {
        lat: location.lat,
        lng: location.lng
      };
      console.log('[updateBasicDetails] Location saved:', physio.location);
    }

    // Move to Step 3
    physio.signupStep = 3;
    await physio.save();

    res.json({
      success: true,
      message: 'Basic details saved. Proceed to Step 3.',
      physioId: physio._id.toString(),
    });
  } catch (error) {
    console.error('Error updating basic details:', error);
    res.status(500).json({ success: false, message: 'Error updating basic details.', error: error.message });
  }
};

// Step 3: Update Bank Details
exports.updateBankDetails = async (req, res) => {
  try {
    const { physioId } = req.params;
    const { accountHolder, bankName, accountNumber, ifscCode, pan, upiId } = req.body;

    console.log('[updateBankDetails] Starting update for physioId:', physioId);
    console.log('[updateBankDetails] Bank data:', { accountHolder, bankName, accountNumber, ifscCode, pan, upiId });

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
    } catch (err) {
      console.error('[updateBankDetails] ID validation failed:', err.message);
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);
    console.log('[updateBankDetails] Physiotherapist found:', physio ? 'Yes' : 'No');

    if (!physio) {
      console.error('[updateBankDetails] Physiotherapist not found for ID:', objectId.toString());
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    // Validate required fields
    if (!accountHolder || !bankName || !accountNumber || !ifscCode || !pan || !upiId) {
      console.error('[updateBankDetails] Missing required fields');
      return res.status(400).json({
        success: false,
        message: 'All bank details fields are required.'
      });
    }

    // Update bank details with UPI ID
    physio.bankDetails = {
      accountHolder,
      bankName,
      accountNumber,
      ifscCode,
      pan,
      upiId: upiId.toLowerCase(),
      cancelledChequeUrl: physio.bankDetails?.cancelledChequeUrl || null,
    };

    // Move to Step 4
    physio.signupStep = 4;
    await physio.save();

    console.log('[updateBankDetails] Bank details saved successfully with UPI ID, moving to Step 4');

    res.json({
      success: true,
      message: 'Bank details saved. Proceed to Step 4.',
      physioId: physio._id.toString(),
    });
  } catch (error) {
    console.error('[updateBankDetails] Error:', error.message);
    console.error('[updateBankDetails] Error stack:', error.stack);
    res.status(500).json({ success: false, message: 'Error updating bank details.', error: error.message });
  }
};

// Step 4: Upload Documents and Accept Terms
exports.uploadDocuments = async (req, res) => {
  try {
    const { physioId } = req.params;
    
    // Extract form fields - multer puts them in req.body as strings
    let termsAccepted = req.body.termsAccepted;
    let governmentIdType = req.body.governmentIdType;
    
    console.log('[uploadDocuments] ========== UPLOAD START ==========');
    console.log('[uploadDocuments] PhysioId:', physioId);
    console.log('[uploadDocuments] Request body:', req.body);
    console.log('[uploadDocuments] Request body keys:', Object.keys(req.body));
    console.log('[uploadDocuments] Files object:', req.files);
    console.log('[uploadDocuments] Files keys:', req.files ? Object.keys(req.files) : 'No files');
    console.log('[uploadDocuments] Terms accepted (raw):', termsAccepted);
    console.log('[uploadDocuments] Government ID Type (raw):', governmentIdType);

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
      console.log('[uploadDocuments] ObjectId validated:', objectId.toString());
    } catch (err) {
      console.error('[uploadDocuments] ID validation failed:', err.message);
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);
    console.log('[uploadDocuments] Physiotherapist found:', physio ? 'Yes' : 'No');

    if (!physio) {
      console.error('[uploadDocuments] Physiotherapist not found for ID:', objectId.toString());
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    // Convert string 'true'/'false' to boolean if needed
    const termsAcceptedBool = termsAccepted === true || termsAccepted === 'true';
    
    if (!termsAcceptedBool) {
      console.error('[uploadDocuments] Terms not accepted');
      return res.status(400).json({ success: false, message: 'Terms and Conditions must be accepted.' });
    }

    // Handle file uploads - allow re-uploading (overwrite existing)
    const files = req.files;

    console.log('[uploadDocuments] ─'.repeat(40));
    console.log('[uploadDocuments] FILE RECEIVED CHECK:');
    console.log('[uploadDocuments] req.files exists:', !!req.files);
    console.log('[uploadDocuments] req.files value:', JSON.stringify(req.files, null, 2));
    if (files) {
      console.log('[uploadDocuments] Files object keys:', Object.keys(files));
      console.log('[uploadDocuments] Number of file fields:', Object.keys(files).length);
      Object.entries(files).forEach(([key, fileArray]) => {
        console.log(`[uploadDocuments] ${key}:`);
        console.log(`  - Count: ${fileArray.length}`);
        fileArray.forEach((file, idx) => {
          console.log(`  - File ${idx}:`);
          console.log(`    - Filename: ${file.filename}`);
          console.log(`    - Original: ${file.originalname}`);
          console.log(`    - Size: ${file.size} bytes`);
          console.log(`    - Path: ${file.path}`);
        });
      });
    }
    console.log('[uploadDocuments] Current documents in DB:', {
      governmentId: physio.governmentId ? 'EXISTS' : 'MISSING',
      educationCertificate: physio.educationCertificate ? 'EXISTS' : 'MISSING',
      registrationCertificate: physio.registrationCertificate ? 'EXISTS' : 'MISSING',
      experienceCertificate: physio.experienceCertificate ? 'EXISTS' : 'MISSING',
      addressProof: physio.addressProof ? 'EXISTS' : 'MISSING'
    });

    if (!files || Object.keys(files).length === 0) {
      // If no new files uploaded, check if documents already exist
      const hasAllDocuments = 
        physio.governmentId &&
        physio.educationCertificate &&
        physio.registrationCertificate &&
        physio.experienceCertificate &&
        physio.addressProof;

      console.log('[uploadDocuments] No new files uploaded');
      console.log('[uploadDocuments] Checking existing documents:');
      console.log('  - Government ID:', physio.governmentId ? 'EXISTS' : 'MISSING');
      console.log('  - Education Cert:', physio.educationCertificate ? 'EXISTS' : 'MISSING');
      console.log('  - Registration Cert:', physio.registrationCertificate ? 'EXISTS' : 'MISSING');
      console.log('  - Experience Cert:', physio.experienceCertificate ? 'EXISTS' : 'MISSING');
      console.log('  - Address Proof:', physio.addressProof ? 'EXISTS' : 'MISSING');
      console.log('[uploadDocuments] Has all documents:', hasAllDocuments);

      if (!hasAllDocuments) {
        console.error('[uploadDocuments] No files uploaded and not all documents exist');
        return res.status(400).json({ success: false, message: 'No files uploaded. Please select all required documents.' });
      }
      
      console.log('[uploadDocuments] No new files, but all documents already exist - allowing to proceed');
    } else {
      // Log each file's details
      Object.keys(files).forEach(key => {
        console.log(`[uploadDocuments] File ${key}:`, {
          filename: files[key][0].filename,
          originalname: files[key][0].originalname,
          size: files[key][0].size,
          path: files[key][0].path
        });
      });

      // Construct base URL from request headers for full URL generation
      // Save document URLs from S3 (req.files now contains S3 location)
      // When using multer-s3, each file has a .location property with the full S3 URL
      
      if (files.governmentId) {
        console.log('[uploadDocuments] Saving/Updating governmentId URL');
        physio.governmentId = files.governmentId[0].location; // S3 URL
        console.log('[uploadDocuments] Government ID saved to S3:', physio.governmentId);
      }
      if (files.educationCertificate) {
        console.log('[uploadDocuments] Saving/Updating educationCertificate URL');
        physio.educationCertificate = files.educationCertificate[0].location; // S3 URL
        console.log('[uploadDocuments] Education cert saved to S3:', physio.educationCertificate);
      }
      if (files.registrationCertificate) {
        console.log('[uploadDocuments] Saving/Updating registrationCertificate URL');
        physio.registrationCertificate = files.registrationCertificate[0].location; // S3 URL
        console.log('[uploadDocuments] Registration cert saved to S3:', physio.registrationCertificate);
      }
      if (files.experienceCertificate) {
        console.log('[uploadDocuments] Saving/Updating experienceCertificate URL');
        physio.experienceCertificate = files.experienceCertificate[0].location; // S3 URL
        console.log('[uploadDocuments] Experience cert saved to S3:', physio.experienceCertificate);
      }
      if (files.addressProof) {
        console.log('[uploadDocuments] Saving/Updating addressProof URL');
        physio.addressProof = files.addressProof[0].location; // S3 URL
        console.log('[uploadDocuments] Address proof saved to S3:', physio.addressProof);
      }
    }

    physio.termsAccepted = true;

    // Only move to Step 5 if ALL required documents are uploaded
    const hasAllDocuments = 
      physio.governmentId &&
      physio.educationCertificate &&
      physio.registrationCertificate &&
      physio.experienceCertificate &&
      physio.addressProof;

    if (hasAllDocuments && termsAcceptedBool) {
      physio.signupStep = 5;
      console.log('[uploadDocuments] All documents uploaded and terms accepted - moving to Step 5');
    } else {
      console.log('[uploadDocuments] Documents incomplete - staying at Step 4');
    }
    
    console.log('[uploadDocuments] About to save to database...');
    console.log('[uploadDocuments] Documents before save:', {
      governmentId: physio.governmentId ? 'EXISTS' : 'MISSING',
      educationCertificate: physio.educationCertificate ? 'EXISTS' : 'MISSING',
      registrationCertificate: physio.registrationCertificate ? 'EXISTS' : 'MISSING',
      experienceCertificate: physio.experienceCertificate ? 'EXISTS' : 'MISSING',
      addressProof: physio.addressProof ? 'EXISTS' : 'MISSING'
    });
    
    await physio.save();

    console.log('[uploadDocuments] Documents saved successfully, moving to Step 5');
    
    // Verify the save by fetching the record again
    const verifyPhysio = await Physiotherapist.findById(objectId);
    console.log('[uploadDocuments] Verification - Documents in DB:', {
      governmentId: verifyPhysio.governmentId ? 'EXISTS' : 'MISSING',
      educationCertificate: verifyPhysio.educationCertificate ? 'EXISTS' : 'MISSING',
      registrationCertificate: verifyPhysio.registrationCertificate ? 'EXISTS' : 'MISSING',
      experienceCertificate: verifyPhysio.experienceCertificate ? 'EXISTS' : 'MISSING',
      addressProof: verifyPhysio.addressProof ? 'EXISTS' : 'MISSING'
    });

    res.json({
      success: true,
      message: 'Documents uploaded and terms accepted. Proceed to Step 5.',
      physioId: physio._id.toString(),
      documentsUploaded: Object.keys(files || {}),
    });
  } catch (error) {
    console.error('[uploadDocuments] Error:', error.message);
    console.error('[uploadDocuments] Error stack:', error.stack);
    res.status(500).json({ success: false, message: 'Error uploading documents.', error: error.message });
  }
};

// Step 5: Generate Consent Form (PDF)
exports.generateConsentForm = async (req, res) => {
  let responseSent = false;
  const startTime = Date.now();

  try {
    const { physioId } = req.params;

    console.log('[generateConsentForm] Starting consent form generation for physioId:', physioId);

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
      console.log('[generateConsentForm] ObjectId validated:', objectId.toString());
    } catch (err) {
      console.error('[generateConsentForm] ID validation failed:', err.message);
      responseSent = true;
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);
    console.log('[generateConsentForm] Physiotherapist found:', physio ? 'Yes' : 'No');

    if (!physio) {
      console.error('[generateConsentForm] Physiotherapist not found');
      responseSent = true;
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    console.log('[generateConsentForm] Physio details:', {
      fullName: physio.fullName,
      phoneNumber: physio.phoneNumber,
      email: physio.email,
      registrationNumber: physio.registrationNumber
    });

    // Create a simple consent form PDF
    const doc = new PDFDocument();
    const fileName = `consent-form-${physioId}-${Date.now()}.pdf`;
    const filePath = path.join(__dirname, '../uploads/consent-forms', fileName);

    console.log('[generateConsentForm] Generating PDF at:', filePath);

    // Ensure directory exists
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      console.log('[generateConsentForm] Creating directory:', dir);
      fs.mkdirSync(dir, { recursive: true });
    }

    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    // Add content with proper formatting
    doc.fontSize(20).text('Physiotherapist Registration Consent Form', { align: 'center' });
    doc.moveDown(2);
    
    doc.fontSize(14).text('Personal Information:', { underline: true });
    doc.moveDown();
    doc.fontSize(12).text(`Full Name: ${physio.fullName || 'N/A'}`, { align: 'left' });
    doc.text(`Phone Number: ${physio.phoneNumber || 'N/A'}`);
    doc.text(`Email Address: ${physio.email || 'N/A'}`);
    doc.text(`Registration Number: ${physio.registrationNumber || 'N/A'}`);
    doc.text(`Qualification: ${physio.qualification || 'N/A'}`);
    doc.text(`Years of Experience: ${physio.yearsOfExperience || 'N/A'}`);
    doc.moveDown(2);
    
    doc.fontSize(14).text('Terms & Conditions:', { underline: true });
    doc.moveDown();
    doc.fontSize(11).text(
      'I hereby declare that all information provided above is true and accurate to the best of my knowledge. I agree to comply with the platform\'s terms and conditions, professional standards, and code of ethics. I understand that any false information may result in termination of my registration.',
      { align: 'justify' }
    );
    doc.moveDown(3);

    doc.fontSize(12).text('Signature: _________________________', { continued: false });
    doc.moveDown();
    doc.text('Date: _________________________');
    doc.moveDown(2);
    doc.fontSize(10).text('Please sign this form and upload the signed copy to complete your registration.', { align: 'center', italics: true });

    doc.end();
    console.log('[generateConsentForm] PDF document ended at', Date.now() - startTime, 'ms');

    // Wait for the file to be written
    writeStream.on('finish', async () => {
      try {
        console.log('[generateConsentForm] Write stream finished at', Date.now() - startTime, 'ms');
        
        if (responseSent) {
          console.log('[generateConsentForm] Response already sent, skipping');
          return;
        }
        
        const consentFormUrl = `/uploads/consent-forms/${fileName}`;
        console.log('[generateConsentForm] PDF generated successfully, saving URL:', consentFormUrl);
        
        physio.consentForm.generatedUrl = consentFormUrl;
        await physio.save();
        
        console.log('[generateConsentForm] Consent form URL saved to database at', Date.now() - startTime, 'ms');
        responseSent = true;
        console.log('[generateConsentForm] Sending response:', {
          success: true,
          consentFormUrl,
          physioId: physio._id.toString()
        });
        
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.status(200).json({
          success: true,
          message: 'Consent form generated successfully.',
          consentFormUrl,
          physioId: physio._id.toString(),
        });
        
        console.log('[generateConsentForm] Response sent successfully at', Date.now() - startTime, 'ms');
      } catch (err) {
        console.error('[generateConsentForm] Error in finish handler:', err.message);
        console.error('[generateConsentForm] Error stack:', err.stack);
        if (!responseSent) {
          responseSent = true;
          res.status(500).json({ success: false, message: 'Error saving consent form URL.', error: err.message });
        }
      }
    });

    writeStream.on('error', (err) => {
      console.error('[generateConsentForm] Write stream error:', err);
      console.error('[generateConsentForm] Write stream error at', Date.now() - startTime, 'ms');
      if (!responseSent) {
        responseSent = true;
        res.status(500).json({ success: false, message: 'Error generating consent form (write error).', error: err.message });
      }
    });

    doc.on('error', (err) => {
      console.error('[generateConsentForm] PDF document error:', err);
      console.error('[generateConsentForm] PDF document error at', Date.now() - startTime, 'ms');
      if (!responseSent) {
        responseSent = true;
        res.status(500).json({ success: false, message: 'Error generating consent form (PDF error).', error: err.message });
      }
    });

    // Safety timeout - if no response after 30 seconds, send error
    setTimeout(() => {
      if (!responseSent) {
        console.error('[generateConsentForm] TIMEOUT: Response not sent within 30 seconds');
        responseSent = true;
        res.status(500).json({ success: false, message: 'Consent form generation timeout.' });
      }
    }, 30000);

  } catch (error) {
    console.error('[generateConsentForm] Error:', error.message);
    console.error('[generateConsentForm] Error stack:', error.stack);
    if (!responseSent) {
      responseSent = true;
      res.status(500).json({ success: false, message: 'Error generating consent form.', error: error.message });
    }
  }
};

// Step 5: Submit Signed Consent Form and Complete Signup
exports.submitConsentForm = async (req, res) => {
  try {
    const { physioId } = req.params;

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);

    if (!physio) {
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    // Handle signed consent form upload from S3
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Signed consent form is required.' });
    }

    // S3 URL is already complete in req.file.location
    physio.consentForm.signedFormUrl = req.file.location;
    physio.consentForm.submittedAt = new Date();
    console.log('[submitConsentForm] Consent form uploaded to S3:', req.file.location);

    // Mark as pending verification - signup is now complete, awaiting admin approval
    // All 6 steps are done, physiotherapist application submitted for review
    physio.applicationStatus = 'pending_verification';
    physio.signupStep = 6;
    
    console.log('[submitConsentForm] Consent form submitted successfully');
    console.log('[submitConsentForm] Application status changed to pending_verification - awaiting admin approval');
    console.log('[submitConsentForm] signupStep set to 6 - all steps complete');
    console.log('[submitConsentForm] Physiotherapist application submitted for review');
    
    await physio.save();

    // Optionally issue a token so the physiotherapist can stay logged in after submission
    try {
      const jwt = require('jsonwebtoken');
      const token = jwt.sign({ id: physio._id, role: 'physiotherapist', phoneNumber: physio.phoneNumber }, process.env.JWT_SECRET, { expiresIn: '30d' });
      res.json({
        success: true,
        message: 'Application submitted successfully. Your application is now pending verification by our admin team.',
        physioId: physio._id.toString(),
        applicationStatus: 'pending_verification',
        phoneNumber: physio.phoneNumber,
        token
      });
      return;
    } catch (tokenErr) {
      console.warn('[submitConsentForm] Could not generate token:', tokenErr.message);
      res.json({
        success: true,
        message: 'Application submitted successfully. Your application is now pending verification by our admin team.',
        physioId: physio._id.toString(),
        applicationStatus: 'pending_verification',
        phoneNumber: physio.phoneNumber,
      });
      return;
    }
  } catch (error) {
    console.error('Error submitting consent form:', error);
    res.status(500).json({ success: false, message: 'Error submitting consent form.', error: error.message });
  }
};

// Get Current Step (for resumable flow)
exports.getCurrentStep = async (req, res) => {
  try {
    const { physioId } = req.params;

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);

    if (!physio) {
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    res.json({
      success: true,
      currentStep: physio.signupStep,
      applicationStatus: physio.applicationStatus,
      phoneVerified: physio.phoneVerified,
      physioId: physio._id.toString(),
    });
  } catch (error) {
    console.error('Error getting current step:', error);
    res.status(500).json({ success: false, message: 'Error getting current step.', error: error.message });
  }
};

// Check if phone number has existing signup
exports.checkExistingSignup = async (req, res) => {
  try {
    const { phoneNumber } = req.params;

    console.log('[checkExistingSignup] Checking phone:', phoneNumber);

    const physio = await Physiotherapist.findOne({ phoneNumber });

    if (!physio) {
      return res.json({
        success: true,
        exists: false,
        message: 'No existing signup found.'
      });
    }

    console.log('[checkExistingSignup] Found physio:', {
      id: physio._id.toString(),
      step: physio.signupStep,
      verified: physio.phoneVerified,
      status: physio.applicationStatus
    });

    res.json({
      success: true,
      exists: true,
      physioId: physio._id.toString(),
      signupStep: physio.signupStep,
      phoneVerified: physio.phoneVerified,
      applicationStatus: physio.applicationStatus,
      canResume: physio.phoneVerified && physio.signupStep > 1
    });
  } catch (error) {
    console.error('[checkExistingSignup] Error:', error);
    res.status(500).json({ success: false, message: 'Error checking existing signup.', error: error.message });
  }
};

// Get signup progress with details
exports.getSignupProgress = async (req, res) => {
  try {
    const { phoneNumber } = req.params;

    console.log('[getSignupProgress] Getting progress for phone:', phoneNumber);

    const physio = await Physiotherapist.findOne({ phoneNumber });

    if (!physio) {
      return res.status(404).json({
        success: false,
        message: 'No signup found for this phone number.'
      });
    }

    // Build response with completed steps info
    const progress = {
      physioId: physio._id.toString(),
      currentStep: physio.signupStep,
      phoneVerified: physio.phoneVerified,
      applicationStatus: physio.applicationStatus,
      completedSteps: {
        step1: physio.phoneVerified,
        step2: !!physio.fullName && !!physio.email,
        step3: !!physio.upiId || !!physio.bankAccountNumber,
        step4: !!physio.governmentId,
        step5: !!physio.consentFormSignedUrl && physio.applicationStatus === 'pending_verification'
      },
      profileComplete: {
        basicDetails: !!physio.fullName && !!physio.email,
        bankDetails: !!physio.upiId || !!physio.bankAccountNumber,
        documents: !!physio.governmentId,
        consentForm: !!physio.consentFormSignedUrl
      }
    };

    console.log('[getSignupProgress] Progress:', progress);

    res.json({
      success: true,
      progress
    });
  } catch (error) {
    console.error('[getSignupProgress] Error:', error);
    res.status(500).json({ success: false, message: 'Error getting signup progress.', error: error.message });
  }
};

// Fetch complete physiotherapist details
exports.getPhysioDetails = async (req, res) => {
  try {
    const { physioId } = req.params;

    console.log('[getPhysioDetails] Getting details for physioId:', physioId);

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    // Find physiotherapist by ID
    const physio = await Physiotherapist.findById(objectId);

    if (!physio) {
      console.log('[getPhysioDetails] Physio not found for ID:', physioId);
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found.'
      });
    }

    // Build detailed response object
    const details = {
      physioId: physio._id.toString(),
      phoneNumber: physio.phoneNumber,
      signupStep: physio.signupStep,
      applicationStatus: physio.applicationStatus,
      
      // Step 2: Basic Details
      basicDetails: {
        fullName: physio.fullName || '',
        gender: physio.gender || '',
        dateOfBirth: physio.dateOfBirth || null,
        email: physio.email || '',
        qualification: physio.qualification || '',
        yearsOfExperience: physio.yearsOfExperience || 0,
        specializations: physio.specializations || '',
        address: physio.address || '',
        city: physio.city || '',
        state: physio.state || '',
        pinCode: physio.pinCode || '',
        councilName: physio.councilName || '',
        registrationNumber: physio.registrationNumber || '',
        registrationYear: physio.registrationYear || null,
        profilePicture: physio.profilePicture || null,
      },
      
      // Step 3: Bank Details
      bankDetails: physio.bankDetails || {
        accountHolder: '',
        bankName: '',
        accountNumber: '',
        ifscCode: '',
        pan: '',
        cancelledChequeUrl: '',
      },
      
      // Step 4: Documents
      documents: {
        governmentId: physio.governmentId || '',
        educationCertificate: physio.educationCertificate || '',
        registrationCertificate: physio.registrationCertificate || '',
        experienceCertificate: physio.experienceCertificate || '',
        addressProof: physio.addressProof || '',
      },
      
      // Step 5: Consent Form
      consentForm: physio.consentForm || {
        generatedUrl: '',
        signedFormUrl: '',
        submittedAt: null,
      },

      // Step 6: Specialization & Experience
      specialization: physio.specialization || '',
      experience: physio.experience || null,
      designation: physio.designation || '',
    };

    console.log('[getPhysioDetails] Details fetched successfully');

    res.json({
      success: true,
      details
    });
  } catch (error) {
    console.error('[getPhysioDetails] Error:', error);
    res.status(500).json({ success: false, message: 'Error fetching physio details.', error: error.message });
  }
};

// Step 6: Update Specialization & Experience
exports.updateSpecializationDetails = async (req, res) => {
  try {
    const { physioId } = req.params;
    const { specialization, experience, designation } = req.body;

    console.log('[updateSpecializationDetails] Starting update for physioId:', physioId);
    console.log('[updateSpecializationDetails] Data:', { specialization, experience, designation });

    // Validate and convert physioId to ObjectId
    let objectId;
    try {
      objectId = validatePhysioId(physioId);
    } catch (err) {
      console.error('[updateSpecializationDetails] ID validation failed:', err.message);
      return res.status(400).json({ success: false, message: err.message });
    }

    const physio = await Physiotherapist.findById(objectId);
    console.log('[updateSpecializationDetails] Physiotherapist found:', physio ? 'Yes' : 'No');

    if (!physio) {
      console.error('[updateSpecializationDetails] Physiotherapist not found for ID:', objectId.toString());
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    // Validate required fields
    if (!specialization || experience === null || experience === undefined || !designation) {
      console.error('[updateSpecializationDetails] Missing required fields');
      return res.status(400).json({
        success: false,
        message: 'Specialization, experience, and designation are required.'
      });
    }

    // Validate experience is a positive number
    const expNum = parseInt(experience, 10);
    if (isNaN(expNum) || expNum < 0) {
      console.error('[updateSpecializationDetails] Invalid experience value:', experience);
      return res.status(400).json({
        success: false,
        message: 'Experience must be a valid positive number.'
      });
    }

    // Validate designation based on experience
    let calculatedDesignation = expNum >= 3 ? 'Senior' : 'Junior';
    if (designation !== calculatedDesignation) {
      console.warn('[updateSpecializationDetails] Designation mismatch. Provided:', designation, 'Calculated:', calculatedDesignation);
      // Override with calculated value
      designation = calculatedDesignation;
    }

    // Validate specialization
    const validSpecializations = [
      'Orthopedic',
      'Sports',
      'Neurological',
      'CardiovascularPulmonary',
      'Pediatric',
      'Geriatric',
      'WomensHealth',
      'Oncology',
      'WoundManagement',
      'ClinicalElectrophysiology',
      'Aquatic',
      'Vestibular',
      'Obstetrics'
    ];

    if (!validSpecializations.includes(specialization)) {
      console.error('[updateSpecializationDetails] Invalid specialization:', specialization);
      return res.status(400).json({
        success: false,
        message: 'Invalid specialization selected.'
      });
    }

    // Update specialization details
    physio.specialization = specialization;
    physio.experience = expNum;
    physio.designation = calculatedDesignation;

    // Mark signup as complete - move to Step 6 and mark application as pending verification
    physio.signupStep = 6;
    physio.applicationStatus = 'pending_verification';

    await physio.save();

    console.log('[updateSpecializationDetails] Specialization details saved successfully');
    console.log('[updateSpecializationDetails] Updated physio:', {
      specialization: physio.specialization,
      experience: physio.experience,
      designation: physio.designation,
      signupStep: physio.signupStep,
      applicationStatus: physio.applicationStatus
    });

    res.json({
      success: true,
      message: 'Specialization details saved. Signup completed!',
      physioId: physio._id.toString(),
      designation: physio.designation,
      applicationStatus: 'pending_verification',
    });
  } catch (error) {
    console.error('[updateSpecializationDetails] Error:', error.message);
    console.error('[updateSpecializationDetails] Error stack:', error.stack);
    res.status(500).json({ success: false, message: 'Error updating specialization details.', error: error.message });
  }
};

// Generate Service Agreement PDF
exports.generateServiceAgreementPDF = async (req, res) => {
  try {
    const { physioId } = req.params;
    console.log('[generateServiceAgreementPDF] Called for physioId:', physioId);

    // Validate and convert physioId
    const objectId = validatePhysioId(physioId);

    // Fetch physiotherapist details
    const physio = await Physiotherapist.findById(objectId);
    if (!physio) {
      console.error('[generateServiceAgreementPDF] Physiotherapist not found:', physioId);
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    console.log('[generateServiceAgreementPDF] Found physio:', {
      id: physio._id,
      name: physio.fullName,
      address: physio.address
    });

    // Get current date
    const today = new Date();
    const day = today.getDate();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const year = today.getFullYear();

    const physioName = physio.fullName || 'Physiotherapist';
    const physioAddress = physio.address || 'Address';

    // Create uploads directory if it doesn't exist
    const uploadDir = path.join(__dirname, '../uploads/service-agreements');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Generate PDF filename
    const pdfFilename = `service-agreement-${physio._id}-${Date.now()}.pdf`;
    const pdfPath = path.join(uploadDir, pdfFilename);

    // Create PDF document with smaller margins for more content per page
    const doc = new PDFDocument({ margin: 20, bufferPages: true });
    const stream = fs.createWriteStream(pdfPath);
    doc.pipe(stream);

    // Set default font
    doc.font('Helvetica');

    // Title
    doc.fontSize(14).font('Helvetica-Bold').text('PHYSIOPHY SERVICE PROVIDER AGREEMENT', { align: 'center' });
    doc.moveDown(0.25);

    // Date
    doc.fontSize(9).font('Helvetica').text(`Date: ${day}/${month}/${year}`, { align: 'center' });
    doc.moveDown(0.3);

    // Introduction
    doc.fontSize(9).text(
      `This Agreement is entered into on this ${day} day of ${month}/${year}, by and between:`,
      { align: 'left' }
    );
    doc.moveDown(0.15);

    doc.fontSize(9).font('Helvetica-Bold').text('PHYSIOPHY', { align: 'left' });
    doc.font('Helvetica').text(
      'having its registered office at Ground Floor, Hyatt Medicare, Besides Get Wel Hospital, Dhantoli, Nagpur - 440012',
      { align: 'left' }
    );
    doc.text('(hereinafter referred to as the "Company")', { align: 'left' });
    doc.moveDown(0.15);

    doc.text('AND', { align: 'left' });
    doc.moveDown(0.15);

    doc.font('Helvetica-Bold').text(physioName, { align: 'left' });
    doc.font('Helvetica').text(`residing at ${physioAddress}`, { align: 'left' });
    doc.text('(hereinafter referred to as the "Service Provider" or "Physiotherapist").', { align: 'left' });
    doc.moveDown(0.25);

    // Add Physiotherapist Details
    doc.fontSize(8).font('Helvetica-Bold').text('Service Provider Details:', { align: 'left' });
    const details = [];
    if (physio.email) details.push(`Email: ${physio.email}`);
    if (physio.phoneNumber) details.push(`Phone: ${physio.phoneNumber}`);
    if (physio.qualification) details.push(`Qualification: ${physio.qualification}`);
    if (physio.registrationNumber) details.push(`Registration Number: ${physio.registrationNumber}`);
    if (physio.councilName) details.push(`Council: ${physio.councilName}`);
    if (physio.yearsOfExperience) details.push(`Experience: ${physio.yearsOfExperience} years`);
    
    details.forEach(detail => {
      doc.fontSize(7).font('Helvetica').text(detail, { align: 'left' });
    });
    doc.moveDown(0.25);

    // Sections
    const sections = [
      {
        num: '1',
        title: 'PURPOSE',
        content: 'The purpose of this Agreement is to establish terms and conditions under which the Physiotherapist provides physiotherapy services to patients booked through the Company\'s platform ("Physiophy App").'
      },
      {
        num: '2',
        title: 'INDEPENDENT CONTRACTOR STATUS',
        content: 'The Physiotherapist operates as an independent contractor, not as an employee or agent of the Company. The Company acts only as a facilitator connecting patients with Physiotherapists. The Physiotherapist shall be solely responsible for their conduct, service quality, and compliance with professional and legal standards.'
      },
      {
        num: '3',
        title: 'DOCUMENT VERIFICATION & AUTHENTICITY',
        content: 'During registration, the Physiotherapist must upload valid and authentic professional documents, including but not limited to degree certificates, identity proof, and registration/licensing documents. The Company reserves the right to verify all documents submitted. If any document or information is found to be false, misleading, forged, or tampered with, the Company may immediately suspend or terminate the Physiotherapist\'s account, report the matter to relevant legal or professional authorities, and initiate legal action for fraud, misrepresentation, and damages under applicable law.'
      },
      {
        num: '4',
        title: 'NON-CIRCUMVENTION & NON-SOLICITATION CLAUSE',
        content: 'The Physiotherapist agrees not to directly or indirectly solicit, contact, or accept services from any patient introduced through the Physiophy App outside the platform for a period of 12 months from the date of the last appointment booked via the App. Any attempt to bypass, undercut, or directly engage with a patient without using the App\'s booking and payment system shall be considered a material breach of this Agreement. In such a case, the Company reserves the right to impose a penalty and/or pursue legal action for recovery of damages and lost revenue.'
      },
      {
        num: '5',
        title: 'CONFIDENTIALITY',
        content: 'The Physiotherapist agrees not to share any confidential information (including patient contact details, pricing, or Company business operations) with any third party or to use such information for personal gain.'
      },
      {
        num: '6',
        title: 'PROFESSIONAL CONDUCT',
        content: 'The Physiotherapist must hold valid qualifications and licenses required to practice physiotherapy. Maintain professional ethics and hygiene standards during home visits. Refrain from any behavior that may harm the patient or the Company\'s reputation.'
      },
      {
        num: '7',
        title: 'PAYMENT TERMS',
        content: 'All service fees shall be processed exclusively through the Physiophy App. The Company will deduct its commission as per the agreed terms before releasing payments to the Physiotherapist.'
      },
      {
        num: '8',
        title: 'TERMINATION',
        content: 'The Company reserves the right to suspend or terminate the Physiotherapist\'s account for breach of this Agreement, misconduct, or negative patient feedback affecting service quality.'
      },
      {
        num: '9',
        title: 'LEGAL JURISDICTION',
        content: 'This Agreement shall be governed by and construed in accordance with the laws of India. All disputes shall be subject to the exclusive jurisdiction of the courts at Nagpur, Maharashtra.'
      },
      {
        num: '10',
        title: 'ACKNOWLEDGMENT & CONSENT',
        content: 'By signing below (physically or digitally), the Physiotherapist acknowledges that they have read, understood, and agree to abide by all terms and conditions of this Agreement.'
      }
    ];

    // Add sections to PDF with smaller fonts
    sections.forEach((section, index) => {
      doc.fontSize(9).font('Helvetica-Bold').text(`${section.num}. ${section.title}`, { align: 'left' });
      doc.fontSize(8).font('Helvetica').text(section.content, {
        align: 'left',
        indent: 15,
        lineGap: 1
      });
      if (index < sections.length - 1) {
        doc.moveDown(0.15);
      }
    });

    doc.moveDown(0.5);

    // Signature section - smaller font
    doc.fontSize(9).font('Helvetica-Bold').text('SIGNATURES:', { align: 'left' });
    doc.moveDown(0.3);

    doc.fontSize(8).font('Helvetica').text('Service Provider Signature: _________________________', { align: 'left' });
    doc.moveDown(0.2);
    doc.text(`Name: ${physioName}`, { align: 'left' });
    doc.text(`Date: ${day}/${month}/${year}`, { align: 'left' });

    // End document
    doc.end();

    // Wait for stream to finish
    stream.on('finish', () => {
      console.log('[generateServiceAgreementPDF] PDF created successfully:', pdfPath);

      // Return the relative URL path for download
      const pdfUrl = `/uploads/service-agreements/${pdfFilename}`;
      res.json({
        success: true,
        message: 'Service Agreement PDF generated successfully',
        pdfUrl: pdfUrl,
        pdfFilename: pdfFilename
      });
    });

    stream.on('error', (error) => {
      console.error('[generateServiceAgreementPDF] Stream error:', error);
      res.status(500).json({
        success: false,
        message: 'Error generating PDF',
        error: error.message
      });
    });

  } catch (error) {
    console.error('[generateServiceAgreementPDF] Error:', error.message);
    console.error('[generateServiceAgreementPDF] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Error generating service agreement PDF',
      error: error.message
    });
  }
};

// Download Service Agreement PDF (with auto-download headers)
exports.downloadServiceAgreementPDF = async (req, res) => {
  try {
    const { physioId } = req.params;
    console.log('[downloadServiceAgreementPDF] Called for physioId:', physioId);

    // Validate and convert physioId
    const objectId = validatePhysioId(physioId);

    // Fetch physiotherapist details
    const physio = await Physiotherapist.findById(objectId);
    if (!physio) {
      console.error('[downloadServiceAgreementPDF] Physiotherapist not found:', physioId);
      return res.status(404).json({ success: false, message: 'Physiotherapist not found.' });
    }

    // Get current date
    const today = new Date();
    const day = today.getDate();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const year = today.getFullYear();

    const physioName = physio.fullName || 'Physiotherapist';
    const physioAddress = physio.address || 'Address';

    // Create uploads directory if it doesn't exist
    const uploadDir = path.join(__dirname, '../uploads/service-agreements');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Generate PDF filename
    const pdfFilename = `service-agreement-${physio._id}-${Date.now()}.pdf`;
    const pdfPath = path.join(uploadDir, pdfFilename);

    // Create PDF document with smaller margins
    const doc = new PDFDocument({ margin: 20, bufferPages: true });
    const stream = fs.createWriteStream(pdfPath);

    // Set response headers for download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Service-Agreement-${physio._id}.pdf"`);

    doc.pipe(stream);
    doc.pipe(res);

    // Set default font
    doc.font('Helvetica');

    // Title
    doc.fontSize(14).font('Helvetica-Bold').text('PHYSIOPHY SERVICE PROVIDER AGREEMENT', { align: 'center' });
    doc.moveDown(0.25);

    // Date
    doc.fontSize(9).font('Helvetica').text(`Date: ${day}/${month}/${year}`, { align: 'center' });
    doc.moveDown(0.3);

    // Introduction
    doc.fontSize(9).text(
      `This Agreement is entered into on this ${day} day of ${month}/${year}, by and between:`,
      { align: 'left' }
    );
    doc.moveDown(0.15);

    doc.fontSize(9).font('Helvetica-Bold').text('PHYSIOPHY', { align: 'left' });
    doc.font('Helvetica').text(
      'having its registered office at Ground Floor, Hyatt Medicare, Besides Get Wel Hospital, Dhantoli, Nagpur - 440012',
      { align: 'left' }
    );
    doc.text('(hereinafter referred to as the "Company")', { align: 'left' });
    doc.moveDown(0.15);

    doc.text('AND', { align: 'left' });
    doc.moveDown(0.15);

    doc.font('Helvetica-Bold').text(physioName, { align: 'left' });
    doc.font('Helvetica').text(`residing at ${physioAddress}`, { align: 'left' });
    doc.text('(hereinafter referred to as the "Service Provider" or "Physiotherapist").', { align: 'left' });
    doc.moveDown(0.25);

    // Add Physiotherapist Details
    doc.fontSize(8).font('Helvetica-Bold').text('Service Provider Details:', { align: 'left' });
    const details = [];
    if (physio.email) details.push(`Email: ${physio.email}`);
    if (physio.phoneNumber) details.push(`Phone: ${physio.phoneNumber}`);
    if (physio.qualification) details.push(`Qualification: ${physio.qualification}`);
    if (physio.registrationNumber) details.push(`Registration Number: ${physio.registrationNumber}`);
    if (physio.councilName) details.push(`Council: ${physio.councilName}`);
    if (physio.yearsOfExperience) details.push(`Experience: ${physio.yearsOfExperience} years`);
    
    details.forEach(detail => {
      doc.fontSize(7).font('Helvetica').text(detail, { align: 'left' });
    });
    doc.moveDown(0.25);

    // Sections
    const sections = [
      {
        num: '1',
        title: 'PURPOSE',
        content: 'The purpose of this Agreement is to establish terms and conditions under which the Physiotherapist provides physiotherapy services to patients booked through the Company\'s platform ("Physiophy App").'
      },
      {
        num: '2',
        title: 'INDEPENDENT CONTRACTOR STATUS',
        content: 'The Physiotherapist operates as an independent contractor, not as an employee or agent of the Company. The Company acts only as a facilitator connecting patients with Physiotherapists. The Physiotherapist shall be solely responsible for their conduct, service quality, and compliance with professional and legal standards.'
      },
      {
        num: '3',
        title: 'DOCUMENT VERIFICATION & AUTHENTICITY',
        content: 'During registration, the Physiotherapist must upload valid and authentic professional documents, including but not limited to degree certificates, identity proof, and registration/licensing documents. The Company reserves the right to verify all documents submitted. If any document or information is found to be false, misleading, forged, or tampered with, the Company may immediately suspend or terminate the Physiotherapist\'s account, report the matter to relevant legal or professional authorities, and initiate legal action for fraud, misrepresentation, and damages under applicable law.'
      },
      {
        num: '4',
        title: 'NON-CIRCUMVENTION & NON-SOLICITATION CLAUSE',
        content: 'The Physiotherapist agrees not to directly or indirectly solicit, contact, or accept services from any patient introduced through the Physiophy App outside the platform for a period of 12 months from the date of the last appointment booked via the App. Any attempt to bypass, undercut, or directly engage with a patient without using the App\'s booking and payment system shall be considered a material breach of this Agreement. In such a case, the Company reserves the right to impose a penalty and/or pursue legal action for recovery of damages and lost revenue.'
      },
      {
        num: '5',
        title: 'CONFIDENTIALITY',
        content: 'The Physiotherapist agrees not to share any confidential information (including patient contact details, pricing, or Company business operations) with any third party or to use such information for personal gain.'
      },
      {
        num: '6',
        title: 'PROFESSIONAL CONDUCT',
        content: 'The Physiotherapist must hold valid qualifications and licenses required to practice physiotherapy. Maintain professional ethics and hygiene standards during home visits. Refrain from any behavior that may harm the patient or the Company\'s reputation.'
      },
      {
        num: '7',
        title: 'PAYMENT TERMS',
        content: 'All service fees shall be processed exclusively through the Physiophy App. The Company will deduct its commission as per the agreed terms before releasing payments to the Physiotherapist.'
      },
      {
        num: '8',
        title: 'TERMINATION',
        content: 'The Company reserves the right to suspend or terminate the Physiotherapist\'s account for breach of this Agreement, misconduct, or negative patient feedback affecting service quality.'
      },
      {
        num: '9',
        title: 'LEGAL JURISDICTION',
        content: 'This Agreement shall be governed by and construed in accordance with the laws of India. All disputes shall be subject to the exclusive jurisdiction of the courts at Nagpur, Maharashtra.'
      },
      {
        num: '10',
        title: 'ACKNOWLEDGMENT & CONSENT',
        content: 'By signing below (physically or digitally), the Physiotherapist acknowledges that they have read, understood, and agree to abide by all terms and conditions of this Agreement.'
      }
    ];

    // Add sections to PDF with smaller fonts
    sections.forEach((section, index) => {
      doc.fontSize(9).font('Helvetica-Bold').text(`${section.num}. ${section.title}`, { align: 'left' });
      doc.fontSize(8).font('Helvetica').text(section.content, {
        align: 'left',
        indent: 15,
        lineGap: 1
      });
      if (index < sections.length - 1) {
        doc.moveDown(0.15);
      }
    });

    doc.moveDown(0.5);

    // Signature section
    doc.fontSize(9).font('Helvetica-Bold').text('SIGNATURES:', { align: 'left' });
    doc.moveDown(0.3);

    doc.fontSize(8).font('Helvetica').text('Service Provider Signature: _________________________', { align: 'left' });
    doc.moveDown(0.2);
    doc.text(`Name: ${physioName}`, { align: 'left' });
    doc.text(`Date: ${day}/${month}/${year}`, { align: 'left' });

    // End document
    doc.end();

    console.log('[downloadServiceAgreementPDF] PDF sent for download:', pdfFilename);

  } catch (error) {
    console.error('[downloadServiceAgreementPDF] Error:', error.message);
    console.error('[downloadServiceAgreementPDF] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Error downloading service agreement PDF',
      error: error.message
    });
  }
};

// Validate UPI ID using Razorpay API
exports.validateUPI = async (req, res) => {
  try {
    const { upiId } = req.body;

    if (!upiId || !upiId.trim()) {
      return res.status(400).json({
        success: false,
        verified: false,
        error: 'UPI ID is required',
      });
    }

    console.log('[validateUPI] Validating UPI ID:', upiId);

    // Import razorpay service
    const { validateUPI: razorpayValidateUPI } = require('../services/razorpayService');

    // Call Razorpay validation service
    const result = await razorpayValidateUPI(upiId);

    if (result.success && result.verified) {
      console.log('[validateUPI] UPI validation successful:', {
        vpa: result.vpa,
        customer_name: result.customer_name,
      });

      return res.json({
        success: true,
        verified: true,
        vpa: result.vpa,
        customer_name: result.customer_name,
        message: `UPI verified for ${result.customer_name}`,
      });
    } else {
      console.log('[validateUPI] UPI validation failed:', result.error);

      return res.status(400).json({
        success: false,
        verified: false,
        error: result.error || 'Failed to verify UPI ID',
      });
    }
  } catch (error) {
    console.error('[validateUPI] Error validating UPI:', error);

    res.status(500).json({
      success: false,
      verified: false,
      error: error.message || 'Server error while validating UPI',
    });
  }
};
