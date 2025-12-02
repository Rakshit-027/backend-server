const Booking = require('../models/Booking');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');
const OfflineBooking = require('../models/OfflineBooking');
const mongoose = require('mongoose');
require('dotenv').config();

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/physio_db';
(async () => {
  try {
    await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to DB');
    const phoneNumber = '9226174408';
    const [legacyBookings, homeVisits, onlineBookings, offlineBookings] = await Promise.all([
      Booking.find({ physioPhone: phoneNumber }).lean(),
      HomeVisitBooking.find({ physioPhone: phoneNumber }).lean(),
      OnlineBooking.find({ physioPhone: phoneNumber }).lean(),
      OfflineBooking.find({ physioPhone: phoneNumber }).lean(),
    ]);
    console.log('legacyBookings:', legacyBookings.length);
    console.log('homeVisits:', homeVisits.length);
    console.log('onlineBookings:', onlineBookings.length);
    console.log('offlineBookings:', offlineBookings.length);
    await mongoose.disconnect();
  } catch (error) { console.error('test error', error); }
})();