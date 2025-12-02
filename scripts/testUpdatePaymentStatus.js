const axios = require('axios');
const jwt = require('jsonwebtoken');

(async () => {
  try {
    const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
    const physioPhone = process.env.TEST_PHYSIO_PHONE || '+919999999999';
    const token = jwt.sign({ id: '000000000000000000000000', role: 'physiotherapist', phoneNumber: physioPhone }, process.env.JWT_SECRET || 'secret');

    const bookingId = process.env.TEST_BOOKING_ID || '000000000000000000000000';

    // Try updating payment status as 'done' for home_visit and ensure mapping to 'paid'
    const res = await axios.post(`${API_BASE_URL}/update-payment-status`, {
      bookingId: bookingId,
      paymentStatus: 'done'
    }, { headers: { Authorization: `Bearer ${token}` } });

    console.log('Result:', res.data);
  } catch (err) {
    console.error('Error testing update payment status:', err.response ? err.response.data : err.message);
  }
})();
