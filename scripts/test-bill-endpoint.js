/**
 * Test: Bill Fetching from Frontend Perspective
 * Simulates what PatientDashboard does
 */
require('dotenv').config();
const axios = require('axios');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');

const API_BASE_URL = 'http://10.191.35.201:3000';
const TEST_PHONE = '+917758960603';

async function testBillFetching() {
  try {
    console.log('\n📋 TESTING BILL FETCHING ENDPOINT\n');
    console.log('═════════════════════════════════════\n');

    // First, check if bills exist in DB
    console.log('Step 1: Check bills in database');
    await mongoose.connect(process.env.MONGODB_URI);
    
    const Bill = require('../models/Bill');
    const bills = await Bill.find({ patientPhone: TEST_PHONE });
    console.log(`✅ Found ${bills.length} bills for patient ${TEST_PHONE}\n`);
    
    if (bills.length > 0) {
      console.log('Sample bill:');
      console.log(`  ID: ${bills[0]._id}`);
      console.log(`  Number: ${bills[0].billNumber}`);
      console.log(`  Amount: ₹${bills[0].totalAmount}`);
      console.log(`  Status: ${bills[0].status}\n`);
    }

    await mongoose.disconnect();

    // Now test the API endpoint
    console.log('Step 2: Test API endpoint (without auth)\n');

    try {
      const params = new URLSearchParams();
      params.append('page', 1);
      params.append('limit', 20);
      params.append('status', 'all');

      const url = `${API_BASE_URL}/api/bills/patient-bills/${encodeURIComponent(TEST_PHONE)}?${params.toString()}`;
      console.log(`URL: ${url}\n`);

      const response = await axios.get(url);
      
      console.log('✅ API Response received:');
      console.log(`Status: ${response.status}`);
      console.log(`Success: ${response.data.success}`);
      console.log(`Bills count: ${response.data.data ? response.data.data.length : 'no data'}`);
      
      if (response.data.data && response.data.data.length > 0) {
        console.log(`\nSample response bill:`);
        const bill = response.data.data[0];
        console.log(`  billNumber: ${bill.billNumber}`);
        console.log(`  amount: ₹${bill.totalAmount}`);
        console.log(`  status: ${bill.status}`);
      }

      console.log(`\nFull response structure:`);
      console.log(JSON.stringify({
        success: response.data.success,
        billsCount: response.data.data?.length,
        pagination: response.data.pagination,
      }, null, 2));

    } catch (apiError) {
      console.error('❌ API Error:');
      console.error(`Status: ${apiError.response?.status}`);
      console.error(`Message: ${apiError.message}`);
      if (apiError.response?.data) {
        console.error(`Data:`, apiError.response.data);
      }
    }

    console.log('\n═════════════════════════════════════');
    console.log('DEBUGGING CHECKLIST:\n');
    console.log('[ ] 1. Bills exist in Bill collection');
    console.log('[ ] 2. API endpoint returns 200 status');
    console.log('[ ] 3. Response has success: true');
    console.log('[ ] 4. Response has data array');
    console.log('[ ] 5. Response has pagination info');
    console.log('[ ] 6. Frontend can parse response');
    console.log('\n═════════════════════════════════════\n');

  } catch (error) {
    console.error('Fatal error:', error.message);
  }
}

testBillFetching();
