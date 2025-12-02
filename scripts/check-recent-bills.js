/**
 * Quick Check: Recent Bills Created
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Bill = require('../models/Bill');

async function checkBills() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n📋 CHECKING RECENT BILLS...\n');

    const bills = await Bill.find().sort({ createdAt: -1 }).limit(5);
    
    if (bills.length === 0) {
      console.log('❌ No bills found in database');
      return;
    }

    console.log(`✅ Found ${bills.length} recent bills:\n`);

    bills.forEach((bill, idx) => {
      console.log(`Bill ${idx + 1}:`);
      console.log(`  Bill Number: ${bill.billNumber}`);
      console.log(`  Patient: ${bill.patientPhone} (${bill.patientName})`);
      console.log(`  Physio: ${bill.physioPhone} (${bill.physioName})`);
      console.log(`  Date: ${bill.appointmentDate} ${bill.appointmentTime}`);
      console.log(`  Amount: ₹${bill.totalAmount}`);
      console.log(`  Status: ${bill.status}`);
      console.log(`  Payment Status: ${bill.paymentStatus}`);
      console.log(`  Created: ${bill.createdAt}\n`);
    });

    // Summary
    const totalBills = await Bill.countDocuments();
    const totalAmount = await Bill.aggregate([
      { $group: { _id: null, total: { $sum: '$totalAmount' } } }
    ]);

    console.log('📊 SUMMARY:');
    console.log(`   Total Bills: ${totalBills}`);
    console.log(`   Total Revenue: ₹${totalAmount[0]?.total || 0}\n`);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

checkBills();
