const mongoose = require('mongoose');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');
const OfflineBooking = require('../models/OfflineBooking');

require('dotenv').config();
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/physio_db';

(async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected');
    const phone = '9226174408';
    const [home, online, offline] = await Promise.all([
      HomeVisitBooking.find({ physioPhone: phone }).lean(),
      OnlineBooking.find({ physioPhone: phone }).lean(),
      OfflineBooking.find({ physioPhone: phone }).lean(),
    ]);
    console.log('home', home.map(h => ({ id: h._id, estimatedAmount: h.estimatedAmount, totalAmount: h.totalAmount, sessionFee: h.sessionFee, charges: h.charges }))); 
    console.log('online', online.map(o => ({ id: o._id, totalAmount: o.totalAmount, consultationFee: o.consultationFee, sessionFee: o.sessionFee, charges: o.charges }))); 
    console.log('offline', offline.map(o => ({ id: o._id, totalAmount: o.totalAmount, estimatedAmount: o.estimatedAmount, consultationFee: o.consultationFee, charges: o.charges }))); 
    await mongoose.disconnect();
  } catch (err) { console.error(err); }
})();