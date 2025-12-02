/**
 * Test: Verify Payment for an existing booking (no bookingData payload) and ensure bill creation
 * Usage:
 *   node scripts/testVerifyPaymentExistingBooking.js
 */

require('dotenv').config();
const mongoose = require('mongoose');
const crypto = require('crypto');
const Booking = require('../models/Booking');
const OnlineBooking = require('../models/OnlineBooking');
const bookingController = require('../controllers/bookingController');
const Bill = require('../models/Bill');

const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/physio_db';

async function connect() {
  await mongoose.connect(MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true });
  console.log('Connected to DB', MONGODB_URI);
}

async function disconnect() {
  await mongoose.disconnect();
}

async function main() {
  await connect();
  try {
    console.log('\nCreating an OnlineBooking test record...');
    const onb = new OnlineBooking({
      patientPhone: '9991112222',
      patientName: 'Test Patient',
      physioId: '6927f755edc87f9bfe060e30',
      physioPhone: '8883334444',
      physioName: 'Test Physio',
      bookingType: 'online_consultation',
      bookingDate: new Date(),
      timeSlot: '10:30',
      problemDescription: 'Test problem description',
      consultationFee: 300,
      totalAmount: 300,
      paymentMethod: 'online',
      paymentStatus: 'pending'
    });
    const saved = await onb.save();
    console.log('Created OnlineBooking', saved._id);

    // Simulate Razorpay payment
    const razorpay_order_id = 'order_TEST_' + Date.now();
    const razorpay_payment_id = 'pay_TEST_' + Date.now();
    const secret = process.env.RAZORPAY_KEY_SECRET || 'eExN1Wc4llWXa4ujRJSB3m5v';
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

    const req = { body: { razorpay_payment_id, razorpay_order_id, razorpay_signature: signature, bookingId: saved._id.toString() } };
    const res = {
      status: (code) => ({ json: (obj) => console.log('STATUS', code, JSON.stringify(obj, null, 2)) }),
      json: (obj) => console.log('STATUS 200', JSON.stringify(obj, null, 2))
    };

    console.log('\nCalling bookingController.verifyPayment for existing booking...');
    await bookingController.verifyPayment(req, res);

    console.log('\nChecking Bill table for booking...');
    const bill = await Bill.findOne({ bookingId: saved._id });
    if (bill) {
      console.log('✅ Bill found for booking:', bill._id, 'billNumber:', bill.billNumber, 'totalAmount:', bill.totalAmount);
    } else {
      console.warn('⚠️  No Bill found for booking', saved._id);
    }
  } catch (err) {
    console.error('Test failed:', err);
  } finally {
    await disconnect();
  }
}

main().catch(err => console.error(err));
