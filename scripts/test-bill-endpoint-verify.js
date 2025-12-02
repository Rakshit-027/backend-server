/**
 * Test: Verify Bill Endpoint Returns Correct Data
 */
require('dotenv').config();
const axios = require('axios');

const API_BASE_URL = 'http://10.191.35.201:3000';
const phoneNumber = '+917758960603';
const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY4OTRhZDJmMTU2MTcxZDQ5MjRiNDYyOSIsImVtYWlsIjp1bmRlZmluZWQsInBob25lTnVtYmVyIjoiKzkxNzc1ODk2MDYwMyIsInJvbGUiOiJwYXRpZW50IiwiaWF0IjoxNzYwNTI1MTMyLCJleHAiOjE4NDY5MjUxMzJ9.TtjF98P_OB7H5DlYtFQzD2b3sRQWUJL8MaE0cVHVg3E'; // Replace with valid token

async function testBillEndpoint() {
  try {
    console.log('\n📋 TESTING BILL ENDPOINT\n');
    console.log('═════════════════════════════════════\n');

    console.log(`🔍 Fetching bills for: ${phoneNumber}\n`);
    
    const url = `${API_BASE_URL}/api/bills/patient-bills/${encodeURIComponent(phoneNumber)}`;
    console.log(`URL: ${url}\n`);

    const response = await axios.get(url, {
      headers: { 
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('✅ Response received:\n');
    console.log(`Success: ${response.data.success}`);
    console.log(`Response keys: ${Object.keys(response.data).join(', ')}\n`);

    // Check what field contains the bills
    const billsData = response.data.data || response.data.bills;
    console.log(`Bills count: ${billsData ? billsData.length : 'N/A'}`);

    if (billsData && billsData.length > 0) {
      console.log(`\n📊 Sample Bill:`);
      const bill = billsData[0];
      console.log(`  Bill Number: ${bill.billNumber}`);
      console.log(`  Amount: ₹${bill.totalAmount}`);
      console.log(`  Status: ${bill.status}`);
      console.log(`  Payment Status: ${bill.paymentStatus}`);
    } else {
      console.log('\n⚠️  No bills found');
    }

    console.log(`\n📄 Full response:`);
    console.log(JSON.stringify(response.data, null, 2));

    console.log('\n═════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testBillEndpoint();
