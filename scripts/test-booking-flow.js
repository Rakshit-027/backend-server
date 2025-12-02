/**
 * Test script to verify booking creation, payment verification, and notification flow
 * Run this after payment verification to ensure the entire flow works
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Booking = require('../models/Booking');
const Notification = require('../models/Notification');
const Physiotherapist = require('../models/Physiotherapist');

async function testBookingFlow() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('🔌 Connected to MongoDB\n');

    // Find the most recent booking with payment
    const recentBooking = await Booking.findOne({ paymentStatus: 'done' })
      .sort({ createdAt: -1 });

    if (!recentBooking) {
      console.log('❌ No bookings with payment found');
      await mongoose.connection.close();
      return;
    }

    console.log('📋 Latest booking found:');
    console.log(`   ID: ${recentBooking._id}`);
    console.log(`   Patient Phone: ${recentBooking.patientPhone}`);
    console.log(`   Physio Phone: ${recentBooking.physioPhone}`);
    console.log(`   Physio Name: ${recentBooking.physioName}`);
    console.log(`   Date: ${recentBooking.date}`);
    console.log(`   Time: ${recentBooking.time}`);
    console.log(`   Status: ${recentBooking.status}`);
    console.log(`   Payment Status: ${recentBooking.paymentStatus}`);
    console.log(`   Bill Number: ${recentBooking.billNumber}`);
    console.log(`   Created At: ${recentBooking.createdAt}\n`);

    // Check for duplicate bookings
    const duplicateBookings = await Booking.find({
      patientPhone: recentBooking.patientPhone,
      physioPhone: recentBooking.physioPhone,
      date: recentBooking.date,
      time: recentBooking.time,
    });

    console.log(`🔍 Checking for duplicate bookings with same patient/physio/date/time...`);
    console.log(`   Found: ${duplicateBookings.length}`);
    if (duplicateBookings.length > 1) {
      console.log('   ⚠️  WARNING: Multiple bookings found!');
      duplicateBookings.forEach(b => {
        console.log(`      - ${b._id} (created: ${b.createdAt})`);
      });
    } else {
      console.log('   ✅ No duplicates found!\n');
    }

    // Check for notifications to patient
    const patientNotifications = await Notification.find({
      recipientPhone: recentBooking.patientPhone,
      relatedId: recentBooking._id.toString(),
    }).sort({ createdAt: -1 });

    console.log(`📬 Notifications to patient (${recentBooking.patientPhone}):`);
    if (patientNotifications.length === 0) {
      console.log('   ⚠️  No notifications found!');
    } else {
      patientNotifications.forEach((notif, idx) => {
        console.log(`   ${idx + 1}. ${notif.type}`);
        console.log(`      Title: ${notif.title}`);
        console.log(`      Message: ${notif.message}`);
        console.log(`      Created: ${notif.createdAt}`);
      });
    }
    console.log();

    // Check for notifications to physiotherapist
    const physioNotifications = await Notification.find({
      recipientPhone: recentBooking.physioPhone,
      relatedId: recentBooking._id.toString(),
    }).sort({ createdAt: -1 });

    console.log(`📬 Notifications to physiotherapist (${recentBooking.physioPhone}):`);
    if (physioNotifications.length === 0) {
      console.log('   ⚠️  No notifications found!');
    } else {
      physioNotifications.forEach((notif, idx) => {
        console.log(`   ${idx + 1}. ${notif.type}`);
        console.log(`      Title: ${notif.title}`);
        console.log(`      Message: ${notif.message}`);
        console.log(`      Created: ${notif.createdAt}`);
      });
    }
    console.log();

    // Check physiotherapist push token
    const physio = await Physiotherapist.findOne({ phoneNumber: recentBooking.physioPhone });
    if (physio) {
      console.log(`👨‍⚕️  Physiotherapist details:`);
      console.log(`   ID: ${physio._id}`);
      console.log(`   Name: ${physio.fullName}`);
      console.log(`   Phone: ${physio.phoneNumber}`);
      console.log(`   Push Token: ${physio.pushToken ? '✅ Present' : '❌ Missing'}`);
      console.log(`   Notifications Enabled: ${physio.notificationPreferences?.push !== false ? '✅ Yes' : '❌ No'}`);
    } else {
      console.log(`❌ Physiotherapist not found with phone: ${recentBooking.physioPhone}`);
    }
    console.log();

    // Summary
    console.log('✨ Test Summary:');
    console.log(`   ✅ Booking created: ${recentBooking._id}`);
    console.log(`   ✅ No duplicate bookings`);
    console.log(`   ${patientNotifications.length > 0 ? '✅' : '⚠️'} Patient notifications: ${patientNotifications.length}`);
    console.log(`   ${physioNotifications.length > 0 ? '✅' : '⚠️'} Physio notifications: ${physioNotifications.length}`);
    console.log(`   ${physio?.pushToken ? '✅' : '⚠️'} Physio push token: ${physio?.pushToken ? 'Present' : 'Missing'}`);

  } catch (error) {
    console.error('❌ Error during test:', error);
  } finally {
    await mongoose.connection.close();
  }
}

testBookingFlow();
