/**
 * Script to test URL-encoded phone number in API call
 * Run with: node scripts/test-pricing-api-encoded.js
 */

require('dotenv').config();
const axios = require('axios');

async function testPricingAPIEncoded() {
  try {
    const baseURL = 'http://10.191.35.201:3000';
    const physioPhone = '+919876543210';
    const encodedPhone = encodeURIComponent(physioPhone); // Converts + to %2B
    
    console.log('🧪 Testing Pricing API Endpoint with URL Encoding\n');
    console.log(`Base URL: ${baseURL}`);
    console.log(`Original Phone: ${physioPhone}`);
    console.log(`Encoded Phone: ${encodedPhone}\n`);

    const url = `${baseURL}/api/appointments/pricing/${encodedPhone}`;
    console.log(`📍 Calling: ${url}\n`);

    try {
      const response = await axios.get(url);
      console.log('✅ SUCCESS - Response:');
      console.log(JSON.stringify(response.data, null, 2));
    } catch (error) {
      console.log('❌ ERROR - Status:', error.response?.status);
      console.log('Error Message:', error.message);
      
      if (error.response?.data) {
        console.log('\nResponse Data:');
        if (typeof error.response.data === 'string') {
          console.log(error.response.data);
        } else {
          console.log(JSON.stringify(error.response.data, null, 2));
        }
      }
      
      console.log('\n🔍 Debugging Info:');
      console.log(`Status Code: ${error.response?.status}`);
      console.log(`Status Text: ${error.response?.statusText}`);
    }

  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

testPricingAPIEncoded();
