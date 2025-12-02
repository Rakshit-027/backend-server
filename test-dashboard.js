const axios = require('axios');
const jwt = require('jsonwebtoken');
require('dotenv').config();

// Create a test doctor token with phoneNumber
const testDoctorId = '6911cad26eba7d8e007ebdfd';
const testDoctorPhone = '369';
const testToken = jwt.sign(
  { id: testDoctorId, phoneNumber: testDoctorPhone, role: 'doctor' },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

console.log('Test token:', testToken);

async function testDashboard() {
  try {
    console.log('Testing /api/doctor/dashboard endpoint...');
    
    const response = await axios.get('http://localhost:3000/api/doctor/dashboard', {
      headers: {
        'Authorization': `Bearer ${testToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000
    });

    console.log('✅ Success!');
    console.log('Status:', response.status);
    console.log('\n� Full Response:');
    console.log(JSON.stringify(response.data, null, 2));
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

testDashboard();
