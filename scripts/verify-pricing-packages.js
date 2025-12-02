/**
 * Script to verify pricing packages in MongoDB
 * Run with: node scripts/verify-pricing-packages.js
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function verifyPricingPackages() {
  try {
    console.log('🔧 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const db = mongoose.connection.db;
    const packagesCollection = db.collection('physiotherapypackages');

    // Count total documents
    const totalCount = await packagesCollection.countDocuments();
    console.log(`📊 Total documents in physiotherapypackages: ${totalCount}`);
    console.log(`Expected: 26 (13 specializations × 2 designations)\n`);

    // Find all Senior packages
    const seniorCount = await packagesCollection.countDocuments({ designation: 'Senior' });
    console.log(`👨‍⚕️ Senior physiotherapists: ${seniorCount} specializations`);

    // Find all Junior packages
    const juniorCount = await packagesCollection.countDocuments({ designation: 'Junior' });
    console.log(`👤 Junior physiotherapists: ${juniorCount} specializations\n`);

    // Display sample data
    console.log('📋 Sample Records:');
    console.log('─'.repeat(100));

    const samples = await packagesCollection
      .find({})
      .limit(5)
      .toArray();

    samples.forEach((record) => {
      console.log(`\nDesignation: ${record.designation} | Specialization: ${record.specialization}`);
      console.log(`  Per Consultation: ₹${record.perConsultation}`);
      console.log(`  7-Day: ₹${record.sevenDaysPackage} | 14-Day: ₹${record.fourteenDaysPackage} | 25-Day: ₹${record.twentyFiveDaysPackage}`);
    });

    console.log('\n' + '─'.repeat(100));

    // List all specializations
    const specializations = await packagesCollection.distinct('specialization');
    console.log(`\n🔬 Available Specializations (${specializations.length}):`);
    specializations.forEach((spec, idx) => {
      console.log(`  ${idx + 1}. ${spec}`);
    });

    // Verify specific record for Wind hashira (Senior Orthopedic)
    console.log('\n✅ Verification for Wind hashira (Senior Orthopedic):');
    const windHashiraPrice = await packagesCollection.findOne({
      designation: 'Senior',
      specialization: 'Orthopedic'
    });

    if (windHashiraPrice) {
      console.log('  ✓ Record found!');
      console.log(`    Per Consultation: ₹${windHashiraPrice.perConsultation} (will be ₹945 with 5% tax)`);
      console.log(`    7-Day Package: ₹${windHashiraPrice.sevenDaysPackage}`);
    } else {
      console.log('  ✗ Record NOT found!');
    }

    console.log('\n✨ Verification complete!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error verifying packages:', error.message);
    console.error(error);
    process.exit(1);
  }
}

verifyPricingPackages();
