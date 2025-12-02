/**
 * Fix script for E11000 duplicate key error on billNumber
 * Removes duplicate bookings with null billNumber
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Booking = require('../models/Booking');

async function fixDuplicateBookings() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('🔌 Connected to MongoDB');

    // Find all bookings with null billNumber
    const bookingsWithNullBill = await Booking.find({ billNumber: null })
      .sort({ createdAt: -1 })
      .lean();

    console.log(`\n📊 Found ${bookingsWithNullBill.length} bookings with null billNumber`);

    // Group by unique combination of patientPhone, physioPhone, date, time
    const groupedBookings = {};
    bookingsWithNullBill.forEach(booking => {
      const key = `${booking.patientPhone}|${booking.physioPhone}|${booking.date}|${booking.time}`;
      if (!groupedBookings[key]) {
        groupedBookings[key] = [];
      }
      groupedBookings[key].push(booking);
    });

    console.log(`\n🔍 Grouped bookings: ${Object.keys(groupedBookings).length} unique combinations`);

    let duplicatesRemoved = 0;

    // For each group with more than one booking, keep the first and remove the rest
    for (const [key, bookings] of Object.entries(groupedBookings)) {
      if (bookings.length > 1) {
        console.log(`\n⚠️  Found ${bookings.length} duplicate bookings for key: ${key}`);
        console.log('   Keeping booking:', bookings[0]._id.toString());
        
        // Remove all except the first one
        for (let i = 1; i < bookings.length; i++) {
          console.log(`   Removing duplicate: ${bookings[i]._id.toString()}`);
          await Booking.findByIdAndDelete(bookings[i]._id);
          duplicatesRemoved++;
        }
      }
    }

    console.log(`\n✅ Removed ${duplicatesRemoved} duplicate bookings`);

    // Check for any remaining issues
    const remainingDuplicates = await Booking.aggregate([
      {
        $group: {
          _id: { patientPhone: '$patientPhone', physioPhone: '$physioPhone', date: '$date', time: '$time' },
          count: { $sum: 1 },
        },
      },
      {
        $match: { count: { $gt: 1 } },
      },
    ]);

    if (remainingDuplicates.length > 0) {
      console.log(`\n⚠️  WARNING: Still found ${remainingDuplicates.length} duplicate combinations after cleanup:`);
      remainingDuplicates.forEach(dup => {
        console.log(`   - ${dup._id.patientPhone} with ${dup._id.physioPhone} on ${dup._id.date} at ${dup._id.time}: ${dup.count} bookings`);
      });
    } else {
      console.log('\n✅ No duplicate combinations found!');
    }

    console.log('\n✨ Database cleanup completed successfully!');

  } catch (error) {
    console.error('❌ Error during cleanup:', error);
  } finally {
    await mongoose.connection.close();
  }
}

fixDuplicateBookings();
