const bookingController = require('../controllers/bookingController');

const req = {
  body: {
    amount: 1000,
    currency: 'INR',
    receipt: 'test_receipt_123',
    bookingData: { test: true, totalAmount: 1000 }
  }
};

const res = {
  status: (code) => ({ json: (obj) => console.log('STATUS', code, JSON.stringify(obj, null, 2)) }),
  json: (obj) => console.log('STATUS 200', JSON.stringify(obj, null, 2))
};

(async () => {
  await bookingController.createRazorpayOrder(req, res);
})();
