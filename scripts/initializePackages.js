/**
 * Initialize Package Prices in Database
 * Run this script to populate the packageprices collection with default pricing
 * 
 * Usage: node backend/scripts/initializePackages.js
 */

const mongoose = require('mongoose');
require('dotenv').config();

// Import the models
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

// Initialize packages
const initializePackages = async () => {
  try {
    console.log('📦 Starting package initialization...');
    
    let createdCount = 0;
    let updatedCount = 0;

    // Iterate through all designations and specializations
    for (const [designation, specializations] of Object.entries(physiotherapyPackages)) {
      for (const [specialization, pricing] of Object.entries(specializations)) {
        try {
          const result = await PackagePrice.findOneAndUpdate(
            { designation, specialization },
            {
              designation,
              specialization,
              perConsultation: pricing.perConsultation,
              packages: {
                sevenDays: pricing.packages.sevenDays,
                fourteenDays: pricing.packages.fourteenDays,
                twentyFiveDays: pricing.packages.twentyFiveDays
              },
              updatedAt: new Date()
            },
            { upsert: true, new: true }
          );

          if (result.isNew || !result._id) {
            createdCount++;
            console.log(`✅ Created: ${designation} - ${specialization}`);
          } else {
            updatedCount++;
            console.log(`🔄 Updated: ${designation} - ${specialization}`);
          }
        } catch (err) {
          console.error(`❌ Error processing ${designation} - ${specialization}:`, err.message);
        }
      }
    }

    console.log('\n📊 Initialization Summary:');
    console.log(`✅ Created: ${createdCount} packages`);
    console.log(`🔄 Updated: ${updatedCount} packages`);
    console.log(`📦 Total: ${createdCount + updatedCount} packages`);

    // Verify the count
    const totalPackages = await PackagePrice.countDocuments({});
    console.log(`\n✨ Total packages in database: ${totalPackages}`);

  } catch (error) {
    console.error('❌ Error during initialization:', error.message);
    process.exit(1);
  }
};

// Main execution
const main = async () => {
  await connectDB();
  await initializePackages();
  
  // Close connection
  await mongoose.connection.close();
  console.log('\n✅ Database connection closed');
  process.exit(0);
};

main();
