const express = require('express');
const router = express.Router();
const twilio = require('twilio');
const jwt = require('jsonwebtoken');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');
const Doctor = require('../models/Doctor');
const fast2smsService = require('../services/fast2smsService');

// In-memory OTP store for Fast2SMS flow: { normalizedNumber -> { code, expiresAt } }
const otpStore = new Map();

const normalizePhone = (phone) => String(phone).replace(/[^0-9]/g, '').replace(/^\+/, '');

// Twilio setup
if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_VERIFY_SERVICE_SID) {
  console.error('Missing Twilio environment variables');
  process.exit(1);
}
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

// Generate JWT
const generateToken = (id, role, phoneNumber) => {
  return jwt.sign({ id, role, phoneNumber }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// Send OTP
router.post('/send-otp', async (req, res) => {
  const { phoneNumber, role } = req.body;
  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: 'Phone number is required' });
  }

  if (!role) {
    return res.status(400).json({ success: false, error: 'Role is required' });
  }

  try {
    // Extract just the 10 digits
    const digits = normalizePhone(phoneNumber).slice(-10);
    
    console.log('[authRoutes.send-otp] Checking phone existence for role:', role, 'digits:', digits);

    // Check if phone number exists in OTHER roles
    let existingRole = null;
    let existingUser = null;

    // Check all roles EXCEPT the requested one - try all possible formats
    if (role !== 'patient') {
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
    }

    if (!existingUser && role !== 'physiotherapist') {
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

    if (!existingUser && role !== 'doctor') {
      existingUser = await Doctor.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      });
      if (existingUser) {
        existingRole = 'doctor';
      }
    }

    // If phone exists with a different role, reject
    if (existingRole) {
      console.log('[authRoutes.send-otp] Phone number already exists as:', existingRole, 'requested:', role);
      return res.status(409).json({
        success: false,
        code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
        error: `This phone number is already registered as a ${existingRole}. You cannot use it to login as a ${role}.`,
        existingRole: existingRole,
        message: `This phone number is already registered as a ${existingRole}.`
      });
    }

    console.log('[authRoutes.send-otp] Phone number not found in other roles, proceeding with OTP send');

    // Check for OTP bypass in development
    if (process.env.BYPASS_OTP === 'true') {
      console.log('[authRoutes] OTP bypass enabled - skipping send, BYPASS_OTP:', process.env.BYPASS_OTP);
      return res.json({ success: true, method: 'bypass', message: 'OTP bypassed for development' });
    }

    // If Fast2SMS is configured, prefer sending via WhatsApp template
    if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_PHONE_NUMBER_ID) {
      try {
        const normalized = normalizePhone(phoneNumber);
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const messageId = process.env.FAST2SMS_OTP_MESSAGE_ID;

        // Send via Fast2SMS WhatsApp template. Template should accept one variable for OTP.
        await fast2smsService.sendWhatsAppTemplate(normalized, messageId, [code], process.env.FAST2SMS_PHONE_NUMBER_ID);

        // Store code with 10-minute expiry
        otpStore.set(normalized, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
        console.log(`[authRoutes] Stored OTP for ${String(normalized).slice(-6)}`);
        return res.json({ success: true, method: 'whatsapp', message: 'OTP sent via WhatsApp' });
      } catch (err) {
        console.error('[authRoutes] Fast2SMS send failed:', err.message || err);
        // fall through to Twilio fallback below
      }
    }

    // Fallback to Twilio Verify SMS
    try {
      const verification = await twilioClient.verify.v2
        .services(process.env.TWILIO_VERIFY_SERVICE_SID)
        .verifications.create({ to: phoneNumber, channel: 'sms' });
      res.json({ success: true, status: verification.status, method: 'sms' });
    } catch (error) {
      res.status(500).json({ success: false, error: `Failed to send OTP: ${error.message}` });
    }
  } catch (error) {
    console.error('[authRoutes.send-otp] Error:', error.message || error);
    res.status(500).json({ success: false, error: `Failed to send OTP: ${error.message}` });
  }
});

// Verify OTP and Login/Signup
// DEV MODE: Bypass OTP for patient and physiotherapist
router.post('/verify-otp', async (req, res) => {
  const { phoneNumber, code, role } = req.body;
  if (!phoneNumber || !role) {
    return res.status(400).json({ success: false, error: 'Phone number and role are required' });
  }

  try {
    // Check for OTP bypass in development
    if (process.env.BYPASS_OTP === 'true') {
      console.log('[authRoutes] OTP bypass enabled - skipping verification, BYPASS_OTP:', process.env.BYPASS_OTP);
    } else {
      // If Fast2SMS flow is active, verify against in-memory store
      if (process.env.FAST2SMS_API_KEY && process.env.FAST2SMS_PHONE_NUMBER_ID) {
        try {
          const normalized = normalizePhone(phoneNumber);
          const entry = otpStore.get(normalized);
          if (!entry || Date.now() > entry.expiresAt) {
            return res.status(400).json({ success: false, error: 'OTP expired or not found' });
          }
          if (entry.code !== String(code)) {
            return res.status(400).json({ success: false, error: 'Invalid OTP' });
          }
          // OTP is valid — remove it
          otpStore.delete(normalized);
        } catch (err) {
          return res.status(500).json({ success: false, error: `Failed to verify OTP: ${err.message || err}` });
        }
        // Continue to login/signup flow below
      } else {
        // No Fast2SMS configured — fallback to Twilio Verify check
        try {
          const verificationCheck = await twilioClient.verify.v2
            .services(process.env.TWILIO_VERIFY_SERVICE_SID)
            .verificationChecks.create({ to: phoneNumber, code });
          if (verificationCheck.status !== 'approved') {
            return res.status(400).json({ success: false, error: 'Invalid OTP' });
          }
        } catch (err) {
          return res.status(500).json({ success: false, error: `Failed to verify OTP: ${err.message}` });
        }
      }
    }

    // At this point OTP was verified (either Fast2SMS store or Twilio). Proceed with existing login/signup logic
    try {
      // Extract just the 10 digits
      const digits = normalizePhone(phoneNumber).slice(-10);

      console.log('[authRoutes.verify-otp] Checking phone for role:', role, 'digits:', digits);

      // Check if phone number exists in OTHER roles
      let existingRole = null;
      let existingUser = null;

      // Check all roles EXCEPT the requested one - try all possible formats
      if (role !== 'patient') {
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
      }

      if (!existingUser && role !== 'physiotherapist') {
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

      if (!existingUser && role !== 'doctor') {
        existingUser = await Doctor.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
        if (existingUser) {
          existingRole = 'doctor';
        }
      }

      // If phone exists with a different role, reject
      if (existingRole) {
        console.log('[authRoutes.verify-otp] Phone number already exists as:', existingRole, 'requested:', role);
        return res.status(409).json({
          success: false,
          code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
          error: `This phone number is already registered as a ${existingRole}. You cannot use it to login as a ${role}.`,
          existingRole: existingRole,
          message: `This phone number is already registered as a ${existingRole}.`
        });
      }

      // Now check for the requested role - also try all possible formats
      let user;
      if (role === 'patient') {
        user = await Patient.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
      } else if (role === 'physiotherapist') {
        user = await Physiotherapist.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
      } else if (role === 'doctor') {
        user = await Doctor.findOne({
          $or: [
            { phoneNumber: digits },
            { phoneNumber: '+91' + digits },
            { phoneNumber: '91' + digits }
          ]
        });
      }

      if (user) {
        const token = generateToken(user._id, user.role, user.phoneNumber);
        res.json({ success: true, token, user: { id: user._id, fullName: user.fullName, role: user.role } });
      } else {
        // If user does not exist, signal frontend to start signup
        res.json({ success: true, action: 'signup' });
      }
    } catch (error) {
      res.status(500).json({ success: false, error: `Failed to verify OTP: ${error.message}` });
    }
  } catch (error) {
    console.error('[authRoutes.verify-otp] Error:', error.message || error);
    res.status(500).json({ success: false, error: `Failed to verify OTP: ${error.message}` });
  }
});

// Register User (improved: normalize phone and handle duplicate -> login, check other roles)
router.post('/register', async (req, res) => {
  const { phoneNumber, role, fullName, qualifications, specialization, hourlyRate, availableHours, location, clinicName, registrationNumber, email, profilePicture } = req.body;
  console.log('[authRoutes.register] Incoming payload:', { phoneNumber, role, fullName, specialization, clinicName, registrationNumber, email });
  
  if (!phoneNumber || !role || !fullName) {
    return res.status(400).json({ success: false, error: 'Phone number, role, and full name are required' });
  }

  try {
    // Extract just the 10 digits
    const digits = normalizePhone(phoneNumber).slice(-10);
    
    console.log('[authRoutes.register] Checking phone for role:', role, 'digits:', digits);

    // Check if phone number exists in OTHER roles
    let existingRole = null;
    let existingUser = null;

    // Check all roles EXCEPT the requested one - try all possible formats
    if (role !== 'patient') {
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
    }

    if (!existingUser && role !== 'physiotherapist') {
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

    if (!existingUser && role !== 'doctor') {
      existingUser = await Doctor.findOne({
        $or: [
          { phoneNumber: digits },
          { phoneNumber: '+91' + digits },
          { phoneNumber: '91' + digits }
        ]
      });
      if (existingUser) {
        existingRole = 'doctor';
      }
    }

    // If phone exists with a different role, reject
    if (existingRole) {
      console.log('[authRoutes.register] Phone number already exists as:', existingRole, 'requested:', role);
      return res.status(409).json({
        success: false,
        code: 'PHONE_NUMBER_EXISTS_AS_OTHER_ROLE',
        error: `This phone number is already registered as a ${existingRole}. You cannot create a ${role} account with this number.`,
        existingRole: existingRole,
        message: `This phone number is already registered as a ${existingRole}.`
      });
    }

    // Normalize phone number for consistent storage (use +91 format for physiotherapist)
    let normalizedPhone;
    if (role === 'physiotherapist') {
      normalizedPhone = '+91' + digits;
    } else {
      normalizedPhone = digits;
    }

    let newUser;
    if (role === 'patient') {
      newUser = new Patient({ phoneNumber: normalizedPhone, fullName, role });
    } else if (role === 'physiotherapist') {
      newUser = new Physiotherapist({ phoneNumber: normalizedPhone, fullName, qualifications, specializations, hourlyRate, availableHours, location, role });
    } else if (role === 'doctor') {
      newUser = new Doctor({ phoneNumber: normalizedPhone, fullName, specialization, clinicName, registrationNumber, email, profilePicture, role, status: 'pending' });
    }
    if (!newUser) {
      return res.status(400).json({ success: false, error: 'Invalid role' });
    }

    await newUser.save();
    console.log('[authRoutes.register] New user saved:', { id: newUser._id.toString(), phoneNumber: newUser.phoneNumber, role: newUser.role });
    try {
      const token = generateToken(newUser._id, newUser.role, newUser.phoneNumber);
      console.log('[authRoutes.register] Generated token for new user:', String(token).slice(0, 40) + '...');
      return res.json({ success: true, token, user: { id: newUser._id, fullName: newUser.fullName, role: newUser.role } });
    } catch (jwtErr) {
      console.error('[authRoutes.register] JWT generation failed:', jwtErr.message || jwtErr);
      return res.status(500).json({ success: false, error: 'Failed to generate auth token', details: jwtErr.message });
    }

  } catch (error) {
    // Handle duplicate key error: user already exists — treat as login
    const isDup = (error && (error.code === 11000 || (error.message && error.message.includes('E11000'))));
    if (isDup) {
      try {
        // Try to find existing user with multiple format attempts
        const digits = normalizePhone(phoneNumber).slice(-10);
        let existingUser = null;
        if (role === 'patient') {
          existingUser = await Patient.findOne({
            $or: [
              { phoneNumber: digits },
              { phoneNumber: '+91' + digits },
              { phoneNumber: '91' + digits }
            ]
          });
        } else if (role === 'physiotherapist') {
          existingUser = await Physiotherapist.findOne({
            $or: [
              { phoneNumber: digits },
              { phoneNumber: '+91' + digits },
              { phoneNumber: '91' + digits }
            ]
          });
        } else if (role === 'doctor') {
          existingUser = await Doctor.findOne({
            $or: [
              { phoneNumber: digits },
              { phoneNumber: '+91' + digits },
              { phoneNumber: '91' + digits }
            ]
          });
        }

        if (existingUser) {
          const token = generateToken(existingUser._id, existingUser.role, existingUser.phoneNumber);
          return res.json({ success: true, token, user: { id: existingUser._id, fullName: existingUser.fullName, role: existingUser.role }, message: 'User already existed - logged in' });
        }
      } catch (findErr) {
        console.error('Error finding existing user after duplicate key:', findErr.message || findErr);
      }
    }

    console.error('Registration error:', error.message || error);
    res.status(500).json({ success: false, error: `Failed to register user: ${error.message}` });
  }
});

module.exports = router;
