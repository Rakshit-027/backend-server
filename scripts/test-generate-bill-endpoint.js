/*
 * Integration Test: generate-bill endpoint
 * Usage:
 *  - From backend folder: node scripts/test-generate-bill-endpoint.js
 *  - Optional args: --bookingId=<id> --useHttp --baseUrl=http://localhost:5000 --token=<JWT_TOKEN>
 *
 * This script will:
 *  - Connect to the configured MongoDB
 *  - Find a paid booking without a bill across Booking, OnlineBooking, HomeVisitBooking, OfflineBooking, OfflineAppointment
 *  - If none found, optionally create a small Booking (legacy) for testing
 *  - Call the `billController.generateBill` controller directly with a mocked req/res object
 *     or call the HTTP endpoint if --useHttp is passed
 *  - Print the response and validate that a Bill document exists
 */

require('dotenv').config();
const mongoose = require('mongoose');
const axios = require('axios');
const argv = require('minimist')(process.argv.slice(2));

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/physio_db';
const BASE_URL = argv.baseUrl || process.env.BASE_URL || 'http://localhost:5000';
const USE_HTTP = !!argv.useHttp;
const TOKEN = argv.token || process.env.TEST_USER_TOKEN || '';
const PROVIDED_BOOKING_ID = argv.bookingId || null;
const SKIP_CREATE = !!argv.skipCreate;

const Booking = require('../models/Booking');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OnlineBooking = require('../models/OnlineBooking');
const OfflineBooking = require('../models/OfflineBooking');
const OfflineAppointment = require('../models/OfflineAppointment');
const Bill = require('../models/Bill');
const billController = require('../controllers/billController');

async function connectDB() {
  await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
  console.log('✅ MongoDB connected to', MONGO_URI);
}

async function disconnectDB() {
  await mongoose.disconnect();
  console.log('✅ MongoDB disconnected');
}

async function findPaidBookingWithoutBill(providedId) {
  // If a booking id was provided, try to fetch it across models
  if (providedId) {
    console.log('🔎 Looking for provided booking id across models:', providedId);
    const models = [Booking, HomeVisitBooking, OnlineBooking, OfflineBooking, OfflineAppointment];
    for (const M of models) {
      try {
        const b = await M.findById(providedId);
        if (b) return { booking: b, model: M.modelName };
      } catch (err) {
        // ignore cast errors
      }
    }
    return null;
  }

  console.log('🔎 Finding a paid booking without a bill across models...');
  const modelCandidates = [
    { model: Booking, name: 'Booking' },
    { model: HomeVisitBooking, name: 'HomeVisitBooking' },
    { model: OnlineBooking, name: 'OnlineBooking' },
    { model: OfflineBooking, name: 'OfflineBooking' },
    { model: OfflineAppointment, name: 'OfflineAppointment' },
  ];

  for (const candidate of modelCandidates) {
    const query = {
      $and: [
        { billId: { $in: [null, undefined, '', false] } },
        { $or: [
            { paymentStatus: 'done' },
            { paymentStatus: 'paid' },
            { paymentStatus: 'done' },
            { paymentStatus: 'paid' },
            { paymentMethod: 'cash', paymentStatus: 'done' },
          ]
        }
      ]
    };

    try {
      const b = await candidate.model.findOne(query).sort({ createdAt: -1 }).lean();
      if (b) {
        return { booking: b, model: candidate.name };
      }
    } catch (err) {
      // If model doesn't exist or query fails, we continue
      console.warn(`⚠️  Query on ${candidate.name} failed: ${err.message}`);
    }
  }

  return null;
}

async function createLegacyBookingForTest() {
  console.log('🔧 Creating test legacy Booking (Booking collection) for generateBill test...');
  const b = new Booking({
    patientPhone: '9999999999',
    physioPhone: '8888888888',
    date: new Date().toISOString().split('T')[0],
    time: '10:00',
    duration: 60,
    charges: 500,
    serviceType: 'consultation',
    paymentMethod: 'online',
    paymentStatus: 'done'
  });
  await b.save();
  console.log('✅ Created test legacy Booking:', b._id);
  return b;
}

function makeResMock() {
  let sent = false;
  let statusCode = 200;
  let body = null;
  const res = {
    status: (code) => { statusCode = code; return res; },
    json: (obj) => { body = obj; sent = true; return res; },
    _getResponse: () => ({ sent, statusCode, body })
  };
  return res;
}

async function callGenerateBillDirect(booking) {
  const req = {
    body: { bookingId: booking._id.toString(), paymentId: 'test-payment-id' },
    user: { phoneNumber: '8888888888' }
  };
  const res = makeResMock();

  console.log('▶️ Calling billController.generateBill directly');
  await billController.generateBill(req, res);
  const resp = res._getResponse();
  console.log('🏁 Controller Response:', JSON.stringify(resp, null, 2));
  return resp;
}

async function callGenerateBillHttp(booking) {
  const url = `${BASE_URL.replace(/\/$/, '')}/api/bills/generate-bill`;
  console.log(`▶️ Calling HTTP endpoint: POST ${url}`);
  try {
    const headers = {};
    if (TOKEN) headers['Authorization'] = `Bearer ${TOKEN}`;
    const resp = await axios.post(url, { bookingId: booking._id.toString(), paymentId: 'test-payment-id' }, { headers, timeout: 30000 });
    console.log('🏁 HTTP Response:', resp.status, resp.data);
    return { sent: true, statusCode: resp.status, body: resp.data };
  } catch (err) {
    console.error('❌ HTTP call failed:', err.message);
    if (err.response) console.error('    Response:', err.response.status, err.response.data);
    return { sent: true, statusCode: err.response?.status || 500, body: err.response?.data || { error: err.message } };
  }
}

async function validateBillCreated(booking) {
  // Bill may store bookingId (objectId) or booking.billId referencing external id -> search both
  const billByBooking = await Bill.findOne({ bookingId: booking._id });
  if (billByBooking) return billByBooking;

  // Try by billNumber or invoice reference in booking (if booking has billNumber or billId that's external)
  const byInvoiceId = booking.billId ? await Bill.findOne({ billId: booking.billId }) : null;
  if (byInvoiceId) return byInvoiceId;

  return null;
}

async function main() {
  try {
    await connectDB();

    let search = await findPaidBookingWithoutBill(PROVIDED_BOOKING_ID);
    let booking = search?.booking;
    const modelName = search?.model || null;

    if (!booking) {
      if (SKIP_CREATE) {
        console.error('❌ No suitable booking found and SKIP_CREATE is set. Exiting.');
        return process.exit(1);
      }
      console.log('ℹ️ No paid booking without bill found; creating a test legacy Booking.');
      booking = await createLegacyBookingForTest();
    } else {
      console.log(`ℹ️ Selected booking from ${modelName}:`, booking._id);
    }

    // Call endpoint either via direct controller or HTTP
    let resp;
    if (USE_HTTP) {
      resp = await callGenerateBillHttp(booking);
    } else {
      // If booking is a lean object (plain object), we need to rehydrate to a mongoose document so billController.save() works
      const BookingModel = (booking.__t ? require(`../models/${booking.__t}`) : null);
      let bookingDoc = booking;
      if (!(booking instanceof mongoose.Model)) {
        // Try to find full document in DB for the same ID in one of our models
        const models = [Booking, HomeVisitBooking, OnlineBooking, OfflineBooking, OfflineAppointment];
        for (const M of models) {
          const found = await M.findById(booking._id);
          if (found) { bookingDoc = found; break; }
        }
      }

      resp = await callGenerateBillDirect(bookingDoc);
    }

    console.log('\n🔍 Verifying Bill existence in DB...');
    const bill = await validateBillCreated(booking);
    if (bill) {
      console.log('✅ Bill found:', bill._id.toString());
      console.log(`   Bill Number: ${bill.billNumber}`);
      console.log(`   Total Amount: ₹${bill.totalAmount}`);
      console.log(`   Payment Status: ${bill.paymentStatus}`);
    } else {
      console.warn('⚠️ No Bill created in DB for this booking yet.');
      // Print booking fields for debugging
      const bFull = await (Booking.findById(booking._id) || HomeVisitBooking.findById(booking._id) || OnlineBooking.findById(booking._id) || OfflineBooking.findById(booking._id) || OfflineAppointment.findById(booking._id));
      console.log('Booking data sample:', bFull ? bFull.toObject() : booking);
    }

    // Exit code: success if bill exists
    process.exit(bill ? 0 : 2);

  } catch (err) {
    console.error('❌ Test script failed with error:', err.message || err);
    if (err.stack) console.error(err.stack);
    process.exit(1);
  } finally {
    try { await disconnectDB(); } catch (e) { /* ignore */ }
  }
}

// Run
main();
