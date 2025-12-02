const bookingController = require('../controllers/bookingController');

// Create mock request and response objects
const req = {
  body: {
    orderId: 'order_test_ABC123',
    amount: 1000,
    currency: 'INR',
    receipt: 'rcpt_12345',
    customerName: 'Test User',
    customerEmail: 'test@example.com',
    customerPhone: '9876543210',
    bookingData: { payload: 'hello', totalAmount: 1000 }
  },
  get: (name) => 'localhost:3000', // host
  protocol: 'http'
};

const res = {
  status: (code) => ({ json: (obj) => console.log('STATUS', code, JSON.stringify(obj, null, 2)) }),
  json: (obj) => console.log('STATUS 200', JSON.stringify(obj, null, 2))
};

(async () => {
  await bookingController.createRazorpayCheckoutUrl(req, res);
})();
