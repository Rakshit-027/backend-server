/**
 * Test: Verify Bill Info Stored in Booking
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Bill = require('../models/Bill');

async function testBillBookingSync() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n📋 TESTING BILL-BOOKING SYNCHRONIZATION\n');
    console.log('═════════════════════════════════════\n');

    // Get recent bookings with payments
    console.log('🔍 Checking recent paid bookings...\n');
    
    const recentBookings = await Booking.find({
      paymentStatus: 'done'
    })
      .sort({ createdAt: -1 })
      .limit(3);

    if (recentBookings.length === 0) {
      console.log('No paid bookings found.');
      return;
    }

    console.log(`Found ${recentBookings.length} recent paid bookings\n`);

    for (let i = 0; i < recentBookings.length; i++) {
      const booking = recentBookings[i];
      console.log(`\n━━━ BOOKING ${i + 1} ━━━`);
      console.log(`ID: ${booking._id}`);
      console.log(`Patient: ${booking.patientPhone}`);
      console.log(`Amount: ₹${booking.charges || booking.totalAmount || 'N/A'}`);
      console.log(`Payment Status: ${booking.paymentStatus}`);
      
      // Check bill info in booking
      console.log(`\n📄 Bill Info in Booking Document:`);
      console.log(`   billId: ${booking.billId || '❌ NOT SET'}`);
      console.log(`   billNumber: ${booking.billNumber || '❌ NOT SET'}`);
      console.log(`   billUrl: ${booking.billUrl || '❌ NOT SET'}`);
      console.log(`   billGeneratedAt: ${booking.billGeneratedAt || '❌ NOT SET'}`);

      // Check if corresponding Bill exists
      const bill = await Bill.findOne({ 
        $or: [
          { bookingId: booking._id },
          { billNumber: booking.billNumber }
        ]
      });

      if (bill) {
        console.log(`\n✅ Corresponding Bill Found:`);
        console.log(`   Bill ID: ${bill._id}`);
        console.log(`   Bill Number: ${bill.billNumber}`);
        console.log(`   Amount: ₹${bill.totalAmount}`);
        console.log(`   Status: ${bill.status}`);
        console.log(`   Payment Status: ${bill.paymentStatus}`);

        // Verify sync
        if (booking.billNumber === bill.billNumber) {
          console.log(`\n✅ SYNC CHECK: billNumber MATCHES`);
        } else {
          console.log(`\n⚠️  SYNC CHECK: billNumber MISMATCH`);
          console.log(`   Booking: ${booking.billNumber}`);
          console.log(`   Bill: ${bill.billNumber}`);
        }

        if (booking.billId === bill._id.toString() || booking.billId === bill.billId) {
          console.log(`✅ SYNC CHECK: billId MATCHES`);
        } else {
          console.log(`⚠️  SYNC CHECK: billId MISMATCH`);
          console.log(`   Booking: ${booking.billId}`);
          console.log(`   Bill: ${bill._id}`);
        }
      } else {
        console.log(`\n❌ No Bill Found`);
        console.log(`   Expected billNumber: ${booking.billNumber}`);
        console.log(`   Expected bookingId: ${booking._id}`);
      }
    }

    // Summary
    console.log('\n\n═════════════════════════════════════');
    console.log('SUMMARY:\n');

    const bookingsWithBills = await Booking.countDocuments({
      paymentStatus: 'done',
      billNumber: { $ne: null }
    });

    const totalPaidBookings = await Booking.countDocuments({
      paymentStatus: 'done'
    });

    const billsInDB = await Bill.countDocuments();

    console.log(`Paid Bookings: ${totalPaidBookings}`);
    console.log(`Bookings with Bill Info: ${bookingsWithBills}`);
    console.log(`Total Bills in DB: ${billsInDB}`);

    if (bookingsWithBills === totalPaidBookings) {
      console.log(`\n✅ ALL BOOKINGS HAVE BILL INFO`);
    } else {
      console.log(`\n⚠️  ${totalPaidBookings - bookingsWithBills} bookings missing bill info`);
    }

    console.log('\n═════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

testBillBookingSync();
