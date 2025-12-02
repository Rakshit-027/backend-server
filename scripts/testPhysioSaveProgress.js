const axios = require('axios');
const jwt = require('jsonwebtoken');

(async () => {
  try {
    const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api/physio';
    const physioPhone = process.env.TEST_PHYSIO_PHONE || '+919999999999';
    const token = jwt.sign({ id: '000000000000000000000000', role: 'physiotherapist', phoneNumber: physioPhone }, process.env.JWT_SECRET || 'secret');

    const bookingId = process.env.TEST_BOOKING_ID || '000000000000000000000000';

    const res = await axios.post(`${API_BASE_URL}/progress`, {
      appointmentId: bookingId,
      assessment: 'Test assessment',
      treatment: 'Test treatment',
      bookingType: 'home_visit',
      paymentConfirmed: true,
      paymentMethod: 'cash',
      followUpRequired: false,
      followUpNotes: 'No follow up'
    }, { headers: { Authorization: `Bearer ${token}` } });

    console.log('Result:', res.data);
  } catch (err) {
    console.error('Error testing physio save progress:', err.response ? err.response.data : err.message);
  }
})();
