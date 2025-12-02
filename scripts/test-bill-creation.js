/**
 * Diagnostic Script: Check Bill Creation Process
 * This script tests the Bill model and bookingController to verify bill creation
 * 
 * Usage: node scripts/test-bill-creation.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Bill = require('../models/Bill');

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

async function testBillCreation() {
  try {
    console.log('\n📋 Testing Bill Creation Process...\n');

    // Check recent bookings with payments
    console.log('📊 Checking recent bookings with payment...');
    const recentBookings = await Booking.find({
      paymentStatus: 'done',
    })
      .sort({ createdAt: -1 })
      .limit(5);

    console.log(`Found ${recentBookings.length} recent paid bookings\n`);

    if (recentBookings.length === 0) {
      console.log('No paid bookings found. Cannot test bill creation.');
      return;
    }

    // Check for corresponding bills
    for (const booking of recentBookings) {
      console.log(`\n🔍 Checking booking: ${booking._id}`);
      console.log(`   Patient: ${booking.patientPhone}`);
      console.log(`   Physio: ${booking.physioPhone}`);
      console.log(`   Date: ${booking.date} ${booking.time}`);
      console.log(`   Amount: ₹${booking.charges}`);
      console.log(`   Payment Status: ${booking.paymentStatus}`);
      console.log(`   Bill Number in Booking: ${booking.billNumber || 'Not set'}`);

      // Check if Bill exists
      const bill = await Bill.findOne({ bookingId: booking._id });
      if (bill) {
        console.log(`   ✅ Bill found in Bill collection:`);
        console.log(`      Bill ID: ${bill._id}`);
        console.log(`      Bill Number: ${bill.billNumber}`);
        console.log(`      Status: ${bill.status}`);
        console.log(`      Payment Status: ${bill.paymentStatus}`);
        console.log(`      Total Amount: ₹${bill.totalAmount}`);
      } else {
        console.log(`   ⚠️  No Bill found for this booking`);

        // Try to create a test bill
        console.log(`   🔨 Attempting to create test bill...`);
        try {
          const testBill = new Bill({
            bookingId: booking._id,
            billNumber: `TEST-${Date.now()}-${Math.random()
              .toString(36)
              .substr(2, 9)
              .toUpperCase()}-${booking._id.toString().slice(-6).toUpperCase()}`,
            patientPhone: booking.patientPhone,
            patientName: booking.patientName || 'Test Patient',
            physioPhone: booking.physioPhone,
            physioName: booking.physiotherapistName || 'Test Physio',
            appointmentDate: booking.date,
            appointmentTime: booking.time,
            serviceType: booking.serviceType || 'online_consultation',
            amount: booking.charges,
            tax: 0,
            totalAmount: booking.charges,
            paymentStatus: 'done',
            status: 'issued',
            paymentId: booking.paymentId,
            razorpayPaymentId: booking.razorpayPaymentId,
            razorpayOrderId: booking.razorpayOrderId,
          });

          await testBill.save();
          console.log(`   ✅ Test bill created successfully: ${testBill._id}`);
          console.log(`      Bill Number: ${testBill.billNumber}`);
        } catch (billCreateError) {
          console.error(`   ❌ Error creating test bill:`, billCreateError.message);
          if (billCreateError.errors) {
            console.error(`      Validation errors:`, Object.keys(billCreateError.errors));
            for (const field in billCreateError.errors) {
              console.error(`      - ${field}: ${billCreateError.errors[field].message}`);
            }
          }
        }
      }
    }

    // Summary
    console.log('\n\n📊 Summary:');
    const totalBills = await Bill.countDocuments();
    const totalBookings = await Booking.countDocuments({ paymentStatus: 'done' });
    const billsWithBookings = await Bill.countDocuments({ bookingId: { $ne: null } });

    console.log(`   Total Bills in collection: ${totalBills}`);
    console.log(`   Total paid Bookings: ${totalBookings}`);
    console.log(`   Bills linked to Bookings: ${billsWithBookings}`);
    console.log(`   Missing bills: ${totalBookings - billsWithBookings}`);

    if (totalBills === 0) {
      console.log('\n⚠️  No bills found in database');
      console.log('   Make sure to complete a payment first to generate bills.');
    }

    console.log('\n✅ Diagnostic test completed\n');
  } catch (error) {
    console.error('❌ Test failed:', error);
    throw error;
  }
}

async function main() {
  await connectDB();
  try {
    await testBillCreation();
  } finally {
    await disconnectDB();
  }
}

// Run test
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
