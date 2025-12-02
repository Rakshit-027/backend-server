/**
 * Script to find and fix ALL physiotherapists with invalid phone numbers
 * Run with: node scripts/audit-and-fix-all-physio-phones.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Physiotherapist = require('../models/Physiotherapist');

async function auditAndFixAllPhysios() {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    console.log('📍 Scanning all physiotherapists...\n');
    const allPhysios = await Physiotherapist.find({});

    console.log(`Total physiotherapists found: ${allPhysios.length}\n`);

    const issues = [];
    const valid = [];

    for (const physio of allPhysios) {
      const phone = physio.phoneNumber || '';
      const isValid = phone && phone.length >= 7 && !['147', '123', '456', '789', '000'].includes(phone);

      if (isValid) {
        valid.push({
          id: physio._id,
          name: physio.fullName,
          phone: physio.phoneNumber,
          designation: physio.designation,
          specialization: physio.specializations,
        });
      } else {
        issues.push({
          id: physio._id,
          name: physio.fullName,
          currentPhone: phone || '(empty)',
          designation: physio.designation,
          specialization: physio.specializations,
        });
      }
    }

    console.log('✅ VALID Phone Numbers:');
    if (valid.length > 0) {
      console.log(`   ${valid.length} physiotherapist(s) with valid phone numbers`);
      valid.forEach((p) => {
        console.log(`   ✓ ${p.name} (${p.phone}) - ${p.designation} ${p.specialization}`);
      });
    } else {
      console.log('   None found');
    }

    console.log('\n❌ INVALID/MISSING Phone Numbers:');
    if (issues.length > 0) {
      console.log(`   ${issues.length} physiotherapist(s) need fixing:`);
      issues.forEach((p, idx) => {
        console.log(`   ${idx + 1}. ${p.name} (${p.currentPhone}) - ${p.designation} ${p.specialization}`);
      });

      console.log('\n🔄 Auto-fixing invalid phone numbers...\n');

      // Generate unique phone numbers for each physiotherapist needing fix
      let counter = 1000;
      const fixResults = [];

      for (const issue of issues) {
        const newPhone = `+91${9000000000 + counter}`;
        counter++;

        const updated = await Physiotherapist.findByIdAndUpdate(
          issue.id,
          { phoneNumber: newPhone },
          { new: true }
        );

        fixResults.push({
          name: issue.name,
          oldPhone: issue.currentPhone,
          newPhone: newPhone,
          status: 'fixed',
        });

        console.log(`   ✓ ${issue.name}: "${issue.currentPhone}" → "${newPhone}"`);
      }

      console.log('\n📊 Fix Summary:');
      console.log(`   Fixed: ${fixResults.length} physiotherapist(s)`);
      console.log(`   Valid: ${valid.length} physiotherapist(s)`);
      console.log(`   Total: ${allPhysios.length} physiotherapist(s)`);
    } else {
      console.log('   None found - all physiotherapists have valid phone numbers!');
      console.log('\n📊 Summary:');
      console.log(`   Valid: ${valid.length} physiotherapist(s)`);
      console.log(`   Total: ${allPhysios.length} physiotherapist(s)`);
    }

    console.log('\n✨ Audit complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during audit:', error.message);
    console.error(error);
    process.exit(1);
  }
}

auditAndFixAllPhysios();
