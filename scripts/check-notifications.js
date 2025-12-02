/**
 * Check notification messages for recent bookings
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Notification = require('../models/Notification');
const Booking = require('../models/Booking');

async function checkNotifications() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/appointment_booking', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('🔌 Connected to MongoDB\n');

    // Get recent bookings with done payment status
    const recentBookings = await Booking.find({ paymentStatus: 'done' })
      .sort({ createdAt: -1 })
      .limit(5);

    console.log(`📊 Found ${recentBookings.length} bookings with payment status 'done'\n`);

    for (const booking of recentBookings) {
      console.log(`\n${'='.repeat(80)}`);
      console.log(`Booking: ${booking._id}`);
      console.log(`Patient: ${booking.patientPhone}`);
      console.log(`Physio: ${booking.physioPhone}`);
      console.log(`Payment Status: ${booking.paymentStatus}`);
      console.log(`Created: ${booking.createdAt}`);
      console.log(`${'='.repeat(80)}`);

      // Get notifications for patient
      const patientNotifications = await Notification.find({
        recipientPhone: booking.patientPhone,
        relatedId: booking._id.toString(),
      }).sort({ createdAt: -1 });

      console.log(`\n📬 Patient Notifications (${booking.patientPhone}):`);
      if (patientNotifications.length === 0) {
        console.log('   ❌ No notifications found');
      } else {
        patientNotifications.forEach((notif, idx) => {
          console.log(`\n   ${idx + 1}. Type: ${notif.type}`);
          console.log(`      Title: ${notif.title}`);
          console.log(`      Message: ${notif.message}`);
          console.log(`      Created: ${notif.createdAt}`);
        });
      }

      // Get notifications for physiotherapist
      const physioNotifications = await Notification.find({
        recipientPhone: booking.physioPhone,
        relatedId: booking._id.toString(),
      }).sort({ createdAt: -1 });

      console.log(`\n📬 Physiotherapist Notifications (${booking.physioPhone}):`);
      if (physioNotifications.length === 0) {
        console.log('   ❌ No notifications found');
      } else {
        physioNotifications.forEach((notif, idx) => {
          console.log(`\n   ${idx + 1}. Type: ${notif.type}`);
          console.log(`      Title: ${notif.title}`);
          console.log(`      Message: ${notif.message}`);
          console.log(`      Created: ${notif.createdAt}`);
        });
      }
    }

    console.log(`\n${'='.repeat(80)}\n`);

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.connection.close();
  }
}

checkNotifications();
