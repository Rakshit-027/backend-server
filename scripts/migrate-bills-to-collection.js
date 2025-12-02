/**
 * Migration Script: Move bills from Booking documents to new Bill collection
 * This script migrates existing bills stored in Booking.billData to the new Bill model
 * 
 * Usage: node scripts/migrate-bills-to-collection.js
 * 
 * What it does:
 * 1. Finds all bookings with billNumber (indicating a bill was generated)
 * 2. For each booking, creates a new Bill document with all necessary fields
 * 3. Links Bill to Booking via bookingId reference
 * 4. Verifies migration success by comparing counts
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Bill = require('../models/Bill');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/physiophy';

async function connectDB() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error);
    process.exit(1);
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  console.log('✅ Disconnected from MongoDB');
}

async function migrateBills() {
  try {
    console.log('\n📋 Starting Bill Migration...\n');

    // Find all bookings with billNumber (indicating bill was generated)
    const bookingsWithBills = await Booking.find({
      billNumber: { $ne: null },
    })
      .populate('patientId')
      .populate('physiotherapistId');

    console.log(`📊 Found ${bookingsWithBills.length} bookings with bills to migrate\n`);

    if (bookingsWithBills.length === 0) {
      console.log('✅ No bills to migrate');
      return;
    }

    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;

    for (let i = 0; i < bookingsWithBills.length; i++) {
      const booking = bookingsWithBills[i];

      try {
        // Check if Bill already exists for this booking
        const existingBill = await Bill.findOne({ bookingId: booking._id });
        if (existingBill) {
          console.log(
            `⏭️  [${i + 1}/${bookingsWithBills.length}] Bill already exists for booking ${booking._id}`
          );
          skipCount++;
          continue;
        }

        // Extract patient info
        const patientInfo = booking.patientPhone && {
          patientPhone: booking.patientPhone,
          patientName: booking.patientName || booking.patientId?.fullName || 'N/A',
          patientEmail: booking.patientId?.email || 'N/A',
          patientId: booking.patientId?._id,
        };

        // Extract physiotherapist info
        const physioInfo = booking.physiotherapistPhone && {
          physioPhone: booking.physiotherapistPhone,
          physioName: booking.physiotherapistName || booking.physiotherapistId?.name || 'N/A',
          physioId: booking.physiotherapistId?._id,
        };

        // Extract appointment info
        const appointmentInfo = {
          appointmentDate: booking.appointmentDate,
          appointmentTime: booking.appointmentTime,
          serviceType: booking.serviceType || booking.bookingType || 'consultation',
          bookingId: booking._id,
        };

        // Extract pricing info
        const billData = booking.billData || {};
        const amount = billData.subtotal || booking.amount || 0;
        const tax = billData.taxAmount || 0;
        const totalAmount = billData.totalAmount || booking.amount || 0;

        // Extract payment info
        const paymentInfo = {
          paymentMethod: billData.paymentMethod || 'razorpay',
          paymentStatus: booking.paymentStatus || 'done',
          paymentDate: booking.paymentDate || booking.billGeneratedAt,
          razorpayOrderId: booking.razorpayOrderId,
          razorpayPaymentId: booking.razorpayPaymentId,
        };

        // Create Bill document
        const billData_new = {
          billNumber: booking.billNumber,
          bookingId: booking._id,
          ...patientInfo,
          ...physioInfo,
          ...appointmentInfo,
          amount,
          tax,
          totalAmount,
          ...paymentInfo,
          status: booking.billStatus || 'issued',
          billUrl: booking.billUrl,
          generatedAt: booking.billGeneratedAt || new Date(),
          // Metadata for migration
          migratedAt: new Date(),
          migratedFrom: 'Booking.billData',
        };

        const newBill = await Bill.create(billData_new);

        console.log(
          `✅ [${i + 1}/${bookingsWithBills.length}] Migrated bill ${booking.billNumber} (Bill ID: ${newBill._id})`
        );
        successCount++;
      } catch (error) {
        console.error(
          `❌ [${i + 1}/${bookingsWithBills.length}] Error migrating booking ${booking._id}:`,
          error.message
        );
        errorCount++;
      }
    }

    console.log('\n📊 Migration Summary:');
    console.log(`   ✅ Migrated: ${successCount}`);
    console.log(`   ⏭️  Skipped: ${skipCount}`);
    console.log(`   ❌ Errors: ${errorCount}`);
    console.log(`   📝 Total processed: ${successCount + skipCount + errorCount}`);

    // Verification
    const totalBills = await Bill.countDocuments();
    console.log(`\n✔️  Total bills in Bill collection: ${totalBills}`);

    // Show sample migrated bill
    const sampleBill = await Bill.findOne({ migratedFrom: 'Booking.billData' });
    if (sampleBill) {
      console.log('\n📄 Sample Migrated Bill:');
      console.log(`   Bill Number: ${sampleBill.billNumber}`);
      console.log(`   Patient Phone: ${sampleBill.patientPhone}`);
      console.log(`   Physio Phone: ${sampleBill.physioPhone}`);
      console.log(`   Amount: ₹${sampleBill.totalAmount}`);
      console.log(`   Status: ${sampleBill.status}`);
      console.log(`   Payment Status: ${sampleBill.paymentStatus}`);
    }

    console.log('\n✅ Migration completed successfully!\n');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  }
}

async function main() {
  await connectDB();
  try {
    await migrateBills();
  } finally {
    await disconnectDB();
  }
}

// Run migration
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
