/**
 * Script to fix Wind hashira's phoneNumber from "147" to a valid phone number
 * Run with: node scripts/fix-wind-hashira-phone.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Physiotherapist = require('../models/Physiotherapist');

const WIND_HASHIRA_ID = '6906172ed3b8de9def49a3c5';
// Using a realistic Indian phone number for the physiotherapist
const NEW_PHONE_NUMBER = '+919876543210';

async function fixWindHashiraPhone() {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    console.log(`\n📍 Finding physiotherapist with ID: ${WIND_HASHIRA_ID}`);
    const physio = await Physiotherapist.findById(WIND_HASHIRA_ID);

    if (!physio) {
      console.error('❌ Physiotherapist not found');
      process.exit(1);
    }

    console.log('\n📋 Current Data:');
    console.log(`   ID: ${physio._id}`);
    console.log(`   Name: ${physio.fullName}`);
    console.log(`   Current Phone: "${physio.phoneNumber}"`);
    console.log(`   Designation: ${physio.designation}`);
    console.log(`   Specialization: ${physio.specializations}`);

    // Check if phone number is already valid
    if (physio.phoneNumber && physio.phoneNumber.length >= 7 && physio.phoneNumber !== '147') {
      console.log('\n⚠️  Phone number already appears valid:', physio.phoneNumber);
      console.log('   No changes needed.');
      process.exit(0);
    }

    console.log(`\n🔄 Updating phoneNumber from "${physio.phoneNumber}" to "${NEW_PHONE_NUMBER}"...`);

    // Update the phone number
    physio.phoneNumber = NEW_PHONE_NUMBER;
    await physio.save();

    console.log('\n✅ Update successful!');
    console.log('\n📋 Updated Data:');
    const updated = await Physiotherapist.findById(WIND_HASHIRA_ID);
    console.log(`   ID: ${updated._id}`);
    console.log(`   Name: ${updated.fullName}`);
    console.log(`   New Phone: ${updated.phoneNumber}`);
    console.log(`   Designation: ${updated.designation}`);
    console.log(`   Specialization: ${updated.specializations}`);

    console.log('\n✨ Fix complete! Physiotherapist can now use pricing API.');
    console.log(`   Test with: GET /api/appointments/pricing/${NEW_PHONE_NUMBER}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error fixing physiotherapist:', error.message);
    console.error(error);
    process.exit(1);
  }
}

fixWindHashiraPhone();
