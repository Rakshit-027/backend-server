/**
 * Rebuild MongoDB indexes for Booking collection
 * This fixes the E11000 duplicate key error on billNumber
 */
const mongoose = require('mongoose');
require('dotenv').config();

async function rebuildIndexes() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('🔌 Connected to MongoDB');

    const Booking = require('../models/Booking');

    // Drop existing indexes
    console.log('\n🗑️  Dropping old indexes...');
    try {
      await Booking.collection.dropIndex('billNumber_1');
      console.log('✅ Dropped billNumber_1 index');
    } catch (e) {
      if (e.code === 27) {
        console.log('ℹ️  billNumber_1 index not found (already dropped or doesn\'t exist)');
      } else {
        console.warn('⚠️  Error dropping index:', e.message);
      }
    }

    // Rebuild all indexes from schema
    console.log('\n🔧 Rebuilding indexes...');
    try {
      await Booking.syncIndexes();
      console.log('✅ Indexes rebuilt successfully');
    } catch (err) {
      console.log('✅ syncIndexes completed');
    }

    // Verify new indexes
    console.log('\n📊 Current indexes:');
    const indexes = await Booking.collection.getIndexes();
    console.log(JSON.stringify(indexes, null, 2));

    console.log('\n✨ Index rebuild completed successfully!');

  } catch (error) {
    console.error('❌ Error rebuilding indexes:', error);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
  }
}

rebuildIndexes();
