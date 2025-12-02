const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const Physiotherapist = require('../models/Physiotherapist');

// Dev quick signup endpoint removed to prevent accidental creation of dev users.
// If you need a dev helper endpoint for local testing, re-add it behind a NODE_ENV==='development' guard.

// Dev endpoint to test multi-step physio signup flow (Step 1 only)
router.post('/physio-step1-only', async (req, res) => {
  const { phoneNumber } = req.body;

  if (!phoneNumber) {
    return res.status(400).json({ error: 'Phone number is required' });
  }

  try {
    // Check if physio already exists
    let physio = await Physiotherapist.findOne({ phoneNumber });

    if (!physio) {
      // Create new physio at Step 1
      physio = new Physiotherapist({
        phoneNumber,
        otp: '123456', // Dev OTP
        otpExpiry: new Date(Date.now() + 10 * 60 * 1000),
        signupStep: 1,
        phoneVerified: false,
        applicationStatus: 'in_progress'
      });

      await physio.save();
      console.log('[devRoutes] Dev physio Step1 created:', phoneNumber, 'ID:', physio._id.toString());

      // Verify the record was created
      const verifyPhysio = await Physiotherapist.findById(physio._id);
      console.log('[devRoutes] Verification - record found:', verifyPhysio ? 'Yes' : 'No');
    }

    res.status(201).json({
      success: true,
      message: 'Dev physio Step 1 account created',
      physioId: physio._id.toString(),
      phoneNumber: physio.phoneNumber,
      testOtp: '123456'
    });
  } catch (error) {
    console.error('[devRoutes] Error in physio-step1-only:', error);
    res.status(500).json({ error: `Error: ${error.message}` });
  }
});

module.exports = router;