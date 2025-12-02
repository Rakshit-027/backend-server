const axios = require('axios');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
require('dotenv').config();

// Create a test doctor token - use real doctor ID from database
const testDoctorId = '6911cad26eba7d8e007ebdfd'; // Real doctor from DB
const testDoctorPhone = '369'; // Real doctor phone
const testToken = jwt.sign(
  { id: testDoctorId, phoneNumber: testDoctorPhone, role: 'doctor' },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

console.log('Test token:', testToken);

async function testEndpoint() {
  try {
    console.log('Testing /api/doctor/referred-patients endpoint...');
    
    const response = await axios.get('http://localhost:3000/api/doctor/referred-patients', {
      headers: {
        'Authorization': `Bearer ${testToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000
    });

    console.log('✅ Success!');
    console.log('Status:', response.status);
    console.log('Data:', JSON.stringify(response.data, null, 2));
  } catch (err) {
    console.error('❌ Error:');
    if (err.response) {
      console.error('Status:', err.response.status);
      console.error('Data:', err.response.data);
    } else if (err.request) {
      console.error('No response received');
      console.error('Error:', err.message);
    } else {
      console.error('Error:', err.message);
    }
  }
}

testEndpoint();
