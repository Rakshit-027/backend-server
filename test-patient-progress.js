const axios = require('axios');
const jwt = require('jsonwebtoken');
require('dotenv').config();

// Create a test doctor token with phoneNumber
const testDoctorId = '6911cad26eba7d8e007ebdfd';
const testDoctorPhone = '369';
const testPatientId = '6910b30ea6e973a135d3aba7'; // Rakshit 2

const testToken = jwt.sign(
  { id: testDoctorId, phoneNumber: testDoctorPhone, role: 'doctor' },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

console.log('Test token:', testToken);

async function testPatientProgress() {
  try {
    console.log(`\nTesting /api/doctor/patient/${testPatientId}/progress endpoint...`);
    
    const response = await axios.get(`http://localhost:3000/api/doctor/patient/${testPatientId}/progress`, {
      headers: {
        'Authorization': `Bearer ${testToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000
    });

    console.log('✅ Success!');
    console.log('Status:', response.status);
    console.log('\n📋 Patient Info:');
    console.log('  Name:', response.data.patient?.fullName);
    console.log('  Phone:', response.data.patient?.phoneNumber);
    console.log('  Profile Picture:', response.data.patient?.profilePicture);
    console.log('  Gender:', response.data.patient?.gender);
    console.log('  Progress Sessions:', response.data.patient?.progress?.sessions?.length || 0);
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

testPatientProgress();
