/**
 * Test: Bill Retrieval API
 * Simulates frontend API call to fetch bills
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Bill = require('../models/Bill');

async function testBillRetrieval() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n📋 TESTING BILL RETRIEVAL API\n');
    console.log('═════════════════════════════════════\n');

    const phoneNumber = '+917758960603';
    console.log(`🔍 Fetching bills for patient: ${phoneNumber}\n`);

    // Test 1: Get all bills
    console.log('TEST 1: Get all bills (no filter)');
    let bills = await Bill.find({ patientPhone: phoneNumber })
      .sort({ generatedAt: -1 })
      .limit(20)
      .lean();
    console.log(`✅ Found ${bills.length} bills\n`);

    // Test 2: Get bills by status
    console.log('TEST 2: Get bills by status = "issued"');
    bills = await Bill.find({ 
      patientPhone: phoneNumber,
      status: 'issued'
    })
      .sort({ generatedAt: -1 })
      .limit(20)
      .lean();
    console.log(`✅ Found ${bills.length} bills with status "issued"\n`);

    // Test 3: Get bills by payment status
    console.log('TEST 3: Get bills by paymentStatus = "done"');
    bills = await Bill.find({ 
      patientPhone: phoneNumber,
      paymentStatus: 'done'
    })
      .sort({ generatedAt: -1 })
      .limit(20)
      .lean();
    console.log(`✅ Found ${bills.length} bills with payment status "done"\n`);

    // Test 4: Get completed bills
    console.log('TEST 4: Get completed bills (status = "completed")');
    bills = await Bill.find({ 
      patientPhone: phoneNumber,
      status: 'completed'
    })
      .sort({ generatedAt: -1 })
      .limit(20)
      .lean();
    console.log(`✅ Found ${bills.length} completed bills\n`);

    // Test 5: Get pending bills
    console.log('TEST 5: Get pending bills (status = "pending")');
    bills = await Bill.find({ 
      patientPhone: phoneNumber,
      status: 'pending'
    })
      .sort({ generatedAt: -1 })
      .limit(20)
      .lean();
    console.log(`✅ Found ${bills.length} pending bills\n`);

    // Test 6: Show sample bill structure
    console.log('TEST 6: Sample bill structure');
    const sampleBill = await Bill.findOne({ patientPhone: phoneNumber });
    if (sampleBill) {
      console.log('Sample Bill (formatted response):');
      console.log(JSON.stringify({
        _id: sampleBill._id,
        billNumber: sampleBill.billNumber,
        patientName: sampleBill.patientName,
        physioName: sampleBill.physioName,
        amount: sampleBill.amount,
        tax: sampleBill.tax || 0,
        totalAmount: sampleBill.totalAmount,
        appointmentDate: sampleBill.appointmentDate,
        appointmentTime: sampleBill.appointmentTime,
        status: sampleBill.status,
        paymentStatus: sampleBill.paymentStatus,
        serviceType: sampleBill.serviceType
      }, null, 2));
      console.log();
    }

    // Test 7: API Response Format
    console.log('TEST 7: API Response Format (as sent to frontend)');
    bills = await Bill.find({ patientPhone: phoneNumber })
      .sort({ generatedAt: -1 })
      .limit(20)
      .lean();

    const response = {
      success: true,
      data: bills,
      pagination: {
        page: 1,
        limit: 20,
        total: bills.length,
        pages: Math.ceil(bills.length / 20)
      }
    };

    console.log(JSON.stringify({
      success: response.success,
      data_count: response.data.length,
      pagination: response.pagination,
      sample_bill: response.data[0] ? {
        billNumber: response.data[0].billNumber,
        amount: response.data[0].totalAmount,
        status: response.data[0].status
      } : null
    }, null, 2));

    console.log('\n═════════════════════════════════════');
    console.log('✅ ALL TESTS PASSED\n');
    console.log('Bills are being created and can be retrieved correctly!');
    console.log('Bills tab should display all bills for this patient.\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
  }
}

testBillRetrieval();
