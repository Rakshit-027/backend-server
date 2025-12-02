/**
 * Script to verify physiotherapist data was updated correctly
 * Run with: node scripts/verify-physio-update.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Physiotherapist = require('../models/Physiotherapist');

async function verifyPhysioUpdate() {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const WIND_HASHIRA_ID = '6906172ed3b8de9def49a3c5';
    
    console.log(`📍 Fetching physiotherapist with ID: ${WIND_HASHIRA_ID}`);
    const physio = await Physiotherapist.findById(WIND_HASHIRA_ID);

    if (!physio) {
      console.error('❌ Physiotherapist not found');
      process.exit(1);
    }

    console.log('\n📋 Current Database Data:');
    console.log(`   ID: ${physio._id}`);
    console.log(`   Name: ${physio.fullName}`);
    console.log(`   Phone: ${physio.phoneNumber}`);
    console.log(`   Designation: ${physio.designation}`);
    console.log(`   Specialization: ${physio.specializations}`);

    // Try to find by phone
    console.log(`\n🔍 Looking up by phoneNumber: ${physio.phoneNumber}`);
    const byPhone = await Physiotherapist.findOne({ phoneNumber: physio.phoneNumber });
    
    if (byPhone) {
      console.log('✅ Found by phone number:');
      console.log(`   Name: ${byPhone.fullName}`);
      console.log(`   ID: ${byPhone._id}`);
    } else {
      console.log('❌ NOT found by phone number!');
    }

    // Check all physiotherapists with their phone numbers
    console.log('\n📊 All Physiotherapists in Database:');
    const allPhysios = await Physiotherapist.find({}).select('_id fullName phoneNumber designation specializations');
    console.log(`Total: ${allPhysios.length}\n`);
    
    allPhysios.forEach((p, idx) => {
      const status = p.phoneNumber && p.phoneNumber.length >= 7 ? '✅' : '❌';
      console.log(`${idx + 1}. ${status} ${p.fullName}`);
      console.log(`   Phone: ${p.phoneNumber || '(empty)'}`);
      console.log(`   Designation: ${p.designation || '(not set)'}`);
      console.log(`   Specialization: ${p.specializations || '(not set)'}`);
    });

    console.log('\n✨ Verification complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during verification:', error.message);
    console.error(error);
    process.exit(1);
  }
}

verifyPhysioUpdate();
