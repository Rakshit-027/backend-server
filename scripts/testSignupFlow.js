#!/usr/bin/env node
/**
 * Direct Test Script for Physiotherapist Signup Flow
 * Tests: Create → Find by ID → Query by Phone
 */

const mongoose = require('mongoose');
require('dotenv').config();

const Physiotherapist = require('./models/Physiotherapist');

const testPhoneNumber = '9876543210';

const testSignupFlow = async () => {
  try {
    console.log('='.repeat(60));
    console.log('PHYSIOTHERAPIST SIGNUP FLOW TEST');
    console.log('='.repeat(60));

    // Connect to DB
    console.log('\n[1] Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ Connected to:', mongoose.connection.db.getName());

    // Check existing records
    console.log('\n[2] Checking for existing records with phone:', testPhoneNumber);
    const existing = await Physiotherapist.findOne({ phoneNumber: testPhoneNumber });
    if (existing) {
      console.log('⚠️  Existing record found:', existing._id.toString());
      console.log('Deleting for fresh test...');
      await Physiotherapist.deleteOne({ _id: existing._id });
      console.log('✅ Deleted');
    } else {
      console.log('✅ No existing records');
    }

    // Simulate initiatePhoneVerification
    console.log('\n[3] Simulating initiatePhoneVerification...');
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

    const newPhysio = new Physiotherapist({
      phoneNumber: testPhoneNumber,
      otp,
      otpExpiry,
      signupStep: 1,
      applicationStatus: 'in_progress',
    });

    console.log('Creating new physiotherapist document...');
    await newPhysio.save();
    console.log('✅ Saved with ID:', newPhysio._id.toString());
    console.log('   OTP:', otp);

    // Simulate verifyOTP
    console.log('\n[4] Simulating verifyOTP...');
    let foundPhysio = await Physiotherapist.findById(newPhysio._id);
    if (!foundPhysio) {
      console.log('❌ CRITICAL: Document not found by ID immediately after save!');
      process.exit(1);
    }
    console.log('✅ Found by ID:', foundPhysio._id.toString());

    // Mark phone as verified
    foundPhysio.phoneVerified = true;
    foundPhysio.signupStep = 2;
    foundPhysio.otp = undefined;
    foundPhysio.otpExpiry = undefined;
    await foundPhysio.save();
    console.log('✅ Updated to Step 2');

    // Simulate updateBasicDetails
    console.log('\n[5] Simulating updateBasicDetails...');
    const physioIdToFind = foundPhysio._id.toString();
    console.log('Searching for ID:', physioIdToFind);

    const basicDetailsPhysio = await Physiotherapist.findById(physioIdToFind);
    if (!basicDetailsPhysio) {
      console.log('❌ CRITICAL: Document not found when updating basic details!');
      console.log('This is the exact error you\'re seeing');
      process.exit(1);
    }
    console.log('✅ Found for basic details update');

    basicDetailsPhysio.fullName = 'Test Physiotherapist';
    basicDetailsPhysio.email = 'test@physio.com';
    basicDetailsPhysio.signupStep = 3;
    await basicDetailsPhysio.save();
    console.log('✅ Basic details updated');

    // Verify final state
    console.log('\n[6] Final Verification...');
    const finalPhysio = await Physiotherapist.findById(physioIdToFind);
    console.log('✅ Final record:');
    console.log('   ID:', finalPhysio._id.toString());
    console.log('   Phone:', finalPhysio.phoneNumber);
    console.log('   Name:', finalPhysio.fullName);
    console.log('   Step:', finalPhysio.signupStep);
    console.log('   Phone Verified:', finalPhysio.phoneVerified);

    console.log('\n' + '='.repeat(60));
    console.log('✅ ALL TESTS PASSED - Signup flow works correctly');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    if (error.stack) {
      console.error(error.stack);
    }
    process.exit(1);
  } finally {
    await mongoose.connection.close();
  }
};

testSignupFlow();
