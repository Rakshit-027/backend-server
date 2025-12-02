/**
 * Test: Fetch Bills from DB by patient phone normalized (last 10 digits)
 * Usage: node scripts/testFetchPatientBillsDB.js --phone=9226174408
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const argv = require('minimist')(process.argv.slice(2));

const phone = argv.phone || argv.p || null;
const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/physio_db';

async function connect() {
  await mongoose.connect(MONGODB_URI, { useNewUrlParser: true });
}
async function disconnect() { await mongoose.disconnect(); }

(async function main() {
  await connect();
  try {
    if (!phone) return console.error('Please pass --phone=XXXXXXXXXX');
    const normalized = String(phone).replace(/[^0-9]/g, '').slice(-10);
    console.log('Searching normalized phone:', normalized);
    const bills = await Bill.find({ $or: [ { patientPhone: phone }, { patientPhoneNormalized: normalized } ] }).sort({ createdAt: -1 }).limit(50);
    console.log('Found', bills.length, 'bills');
    for (const b of bills) {
      console.log(b._id.toString(), b.billNumber, b.totalAmount, b.paymentStatus, b.generatedAt, b.patientPhone, b.patientPhoneNormalized);
    }
  } catch (err) {
    console.error('Error:', err);
  } finally { await disconnect(); }
})();
