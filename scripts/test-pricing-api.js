/**
 * Script to test the pricing API endpoint directly
 * Run with: node scripts/test-pricing-api.js
 */

require('dotenv').config();
const axios = require('axios');

async function testPricingAPI() {
  try {
    const baseURL = 'http://10.191.35.201:3000';
    const physioPhone = '+919876543210';
    
    console.log('🧪 Testing Pricing API Endpoint\n');
    console.log(`Base URL: ${baseURL}`);
    console.log(`Physio Phone: ${physioPhone}\n`);

    const url = `${baseURL}/api/appointments/pricing/${physioPhone}`;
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
        console.log(error.response.data);
      }
      
      console.log('\n🔍 Debugging Info:');
      console.log(`Status Code: ${error.response?.status}`);
      console.log(`Status Text: ${error.response?.statusText}`);
    }

  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

testPricingAPI();
