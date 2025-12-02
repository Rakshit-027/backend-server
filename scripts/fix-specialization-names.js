/**
 * Script to fix specialization names to match pricing matrix
 * Run with: node scripts/fix-specialization-names.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Physiotherapist = require('../models/Physiotherapist');

// Mapping of short names to full names
const specializationMapping = {
  'Ortho': 'Orthopedic',
  'Sports': 'Sports',
  'Neuro': 'Neurological',
  'CV': 'CardiovascularPulmonary',
  'Peds': 'Pediatric',
  'Geriatric': 'Geriatric',
  'Womens': 'WomensHealth',
  'Onco': 'Oncology',
  'Wound': 'WoundManagement',
  'EP': 'ClinicalElectrophysiology',
  'Aquatic': 'Aquatic',
  'Vestibular': 'Vestibular',
  'Obstetrics': 'Obstetrics'
};

async function fixSpecializations() {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    console.log('📍 Scanning physiotherapists with mismatched specializations...\n');
    
    const allPhysios = await Physiotherapist.find({});
    const updates = [];

    for (const physio of allPhysios) {
      const currentSpec = physio.specializations;
      const fullSpec = specializationMapping[currentSpec];

      if (fullSpec && fullSpec !== currentSpec) {
        updates.push({
          id: physio._id,
          name: physio.fullName,
          from: currentSpec,
          to: fullSpec
        });

        console.log(`🔄 ${physio.fullName}`);
        console.log(`   ${currentSpec} → ${fullSpec}`);

        // Update the specialization
        await Physiotherapist.findByIdAndUpdate(
          physio._id,
          { specializations: fullSpec },
          { new: true }
        );
      }
    }

    if (updates.length > 0) {
      console.log(`\n✅ Fixed ${updates.length} physiotherapist(s)`);
      console.log('\n📊 Summary of changes:');
      updates.forEach((u, idx) => {
        console.log(`   ${idx + 1}. ${u.name}: ${u.from} → ${u.to}`);
      });
    } else {
      console.log('✅ All specializations already match pricing matrix');
    }

    console.log('\n✨ Fix complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during fix:', error.message);
    console.error(error);
    process.exit(1);
  }
}

fixSpecializations();
