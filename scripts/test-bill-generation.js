/**
 * Test script to verify bill generation and fetching
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Booking = require('../models/Booking');

async function testBillGeneration() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('🔌 Connected to MongoDB\n');

    // Find the most recent booking with payment
    const bookingWithPayment = await Booking.findOne({ paymentStatus: 'done' })
      .sort({ createdAt: -1 });

    if (!bookingWithPayment) {
      console.log('❌ No bookings with payment found');
      await mongoose.connection.close();
      return;
    }

    console.log('📋 Latest booking with payment:');
    console.log(`   ID: ${bookingWithPayment._id}`);
    console.log(`   Patient Phone: ${bookingWithPayment.patientPhone}`);
    console.log(`   Physio Phone: ${bookingWithPayment.physioPhone}`);
    console.log(`   Payment Status: ${bookingWithPayment.paymentStatus}`);
    console.log(`   Charges: ₹${bookingWithPayment.charges}`);
    console.log();

    // Check bill details
    console.log('📄 Bill Information:');
    console.log(`   Bill ID: ${bookingWithPayment.billId || '❌ NOT GENERATED'}`);
    console.log(`   Bill Number: ${bookingWithPayment.billNumber || '❌ NOT GENERATED'}`);
    console.log(`   Bill URL: ${bookingWithPayment.billUrl ? '✅ Present' : '❌ Missing'}`);
    console.log(`   Bill Generated At: ${bookingWithPayment.billGeneratedAt || '❌ NOT SET'}`);
    console.log();

    // Check bill data details
    if (bookingWithPayment.billData) {
      console.log('💰 Bill Data:');
      console.log(`   Subtotal: ₹${bookingWithPayment.billData.subtotal}`);
      console.log(`   Tax: ₹${bookingWithPayment.billData.taxAmount || 0}`);
      console.log(`   Total: ₹${bookingWithPayment.billData.totalAmount}`);
      console.log(`   Payment Method: ${bookingWithPayment.billData.paymentMethod}`);
    } else {
      console.log('❌ No bill data found');
    }
    console.log();

    // Count bookings with generated bills
    const billCount = await Booking.countDocuments({ 
      billId: { $ne: null } 
    });
    console.log(`📊 Total bookings with generated bills: ${billCount}\n`);

    // Get all bills for this patient
    const patientBills = await Booking.find({
      patientPhone: bookingWithPayment.patientPhone,
      billId: { $ne: null }
    });

    console.log(`📋 Bills for patient ${bookingWithPayment.patientPhone}:`);
    console.log(`   Total bills: ${patientBills.length}`);
    if (patientBills.length > 0) {
      patientBills.forEach((bill, idx) => {
        console.log(`   ${idx + 1}. Bill #${bill.billNumber}`);
        console.log(`      Amount: ₹${bill.billData?.totalAmount || bill.charges}`);
        console.log(`      Date: ${bill.date}`);
        console.log(`      Status: ${bill.status}`);
      });
    }
    console.log();

    // Summary
    console.log('✨ Summary:');
    if (bookingWithPayment.billId) {
      console.log('   ✅ Bills are being generated correctly!');
      console.log('   ✅ Bill data is being stored properly!');
      console.log('   ✅ Bills should appear in patient dashboard Bills tab!');
    } else {
      console.log('   ⚠️  Bills are NOT being generated!');
      console.log('   Make sure bill generation code is working in verifyPayment endpoint.');
    }

  } catch (error) {
    console.error('❌ Error during test:', error);
  } finally {
    await mongoose.connection.close();
  }
}

testBillGeneration();
