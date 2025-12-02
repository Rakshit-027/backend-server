/**
 * Database Test: Verify Bills Exist in Bill Collection
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Bill = require('../models/Bill');

async function testBillsInDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n📋 TESTING BILLS IN DATABASE\n');
    console.log('═════════════════════════════════════\n');

    const phoneNumber = '+917758960603';
    console.log(`🔍 Searching bills for patient: ${phoneNumber}\n`);

    // Test 1: Get all bills for this patient
    console.log('Test 1: Get all bills (no filter)');
    let bills = await Bill.find({ patientPhone: phoneNumber });
    console.log(`✅ Found ${bills.length} bills\n`);

    // Test 2: Get by status = 'issued'
    console.log('Test 2: Get bills by status = "issued"');
    bills = await Bill.find({ patientPhone: phoneNumber, status: 'issued' });
    console.log(`✅ Found ${bills.length} bills\n`);

    // Test 3: Get by status = 'completed'
    console.log('Test 3: Get bills by status = "completed"');
    bills = await Bill.find({ patientPhone: phoneNumber, status: 'completed' });
    console.log(`✅ Found ${bills.length} bills\n`);

    // Test 4: Get by status = 'pending'
    console.log('Test 4: Get bills by status = "pending"');
    bills = await Bill.find({ patientPhone: phoneNumber, status: 'pending' });
    console.log(`✅ Found ${bills.length} bills\n`);

    // Test 5: Show all bills for this patient
    bills = await Bill.find({ patientPhone: phoneNumber }).sort({ createdAt: -1 });
    console.log(`Total bills: ${bills.length}\n`);

    if (bills.length > 0) {
      console.log('Sample bills:');
      bills.slice(0, 3).forEach((bill, i) => {
        console.log(`\n${i + 1}. Bill Number: ${bill.billNumber}`);
        console.log(`   Amount: ₹${bill.totalAmount}`);
        console.log(`   Status: ${bill.status}`);
        console.log(`   Payment Status: ${bill.paymentStatus}`);
        console.log(`   Physio: ${bill.physioName}`);
      });
    } else {
      console.log('❌ No bills found for this patient!');
      
      // Debug: Show total bills in collection
      const totalBills = await Bill.countDocuments();
      console.log(`\nTotal bills in database: ${totalBills}`);
      
      if (totalBills > 0) {
        const sample = await Bill.findOne();
        console.log('\nSample bill from DB:');
        console.log(`  Patient Phone: ${sample.patientPhone}`);
        console.log(`  Bill Number: ${sample.billNumber}`);
      }
    }

    console.log('\n═════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

testBillsInDB();
