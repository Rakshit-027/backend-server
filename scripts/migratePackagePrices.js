/**
 * Migrate Package Prices from Code to Database
 * Copy all pricing data from PhysiotherapyPackages.js to packageprices collection
 * 
 * Usage: node backend/scripts/migratePackagePrices.js
 */

const mongoose = require('mongoose');
require('dotenv').config();

// Import the hardcoded packages
const { physiotherapyPackages, PackagePrice } = require('../models/PhysiotherapyPackages');

// Connect to MongoDB
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking');
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error('❌ Error connecting to MongoDB:', error.message);
    process.exit(1);
  }
};

// Migrate packages from code to database
const migratePackages = async () => {
  try {
    console.log('📦 Starting package migration...\n');
    
    let count = 0;
    const packages = [];

    // Extract all packages from hardcoded data
    for (const [designation, specializations] of Object.entries(physiotherapyPackages)) {
      for (const [specialization, pricing] of Object.entries(specializations)) {
        packages.push({
          designation,
          specialization,
          perConsultation: pricing.perConsultation,
          packages: {
            sevenDays: pricing.packages.sevenDays,
            fourteenDays: pricing.packages.fourteenDays,
            twentyFiveDays: pricing.packages.twentyFiveDays
          }
        });
      }
    }

    console.log(`📊 Found ${packages.length} packages to migrate\n`);

    // Clear existing packages
    await PackagePrice.deleteMany({});
    console.log('🗑️  Cleared existing packages\n');

    // Insert all packages
    const result = await PackagePrice.insertMany(packages);
    count = result.length;

    console.log('✅ Migration completed!\n');
    console.log('📋 Migrated Packages:\n');

    // Display all migrated packages
    result.forEach((pkg) => {
      console.log(`  ${pkg.designation} - ${pkg.specialization}:`);
      console.log(`    Per Consultation: ₹${pkg.perConsultation}`);
      console.log(`    7-Day: ₹${pkg.packages.sevenDays}`);
      console.log(`    14-Day: ₹${pkg.packages.fourteenDays}`);
      console.log(`    25-Day: ₹${pkg.packages.twentyFiveDays}\n`);
    });

    console.log(`\n📊 Summary: ${count} packages successfully migrated to database`);

    // Verify the count
    const totalPackages = await PackagePrice.countDocuments({});
    console.log(`✨ Total packages in database: ${totalPackages}`);

  } catch (error) {
    console.error('❌ Error during migration:', error.message);
    process.exit(1);
  }
};

// Main execution
const main = async () => {
  await connectDB();
  await migratePackages();
  
  // Close connection
  await mongoose.connection.close();
  console.log('\n✅ Database connection closed');
  process.exit(0);
};

main();
