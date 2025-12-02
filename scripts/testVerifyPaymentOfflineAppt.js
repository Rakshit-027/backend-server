const bookingController = require('../controllers/bookingController');
const crypto = require('crypto');

const razorpay_payment_id = 'pay_test_off';
const razorpay_order_id = 'order_test_off';
const receipt = 'off_12345';
const bookingData = {
  phoneNumber: '9226174410',
  patientName: 'Test Offline',
  centerId: '6507d4d7e55e389a12345678',
  centerName: 'Health Center 1',
  slotId: '6507d4d7e55e389a11223344',
  bookingDate: '2025-12-01',
  timeSlot: '04:00 PM',
  bookingType: 'offline_appointment',
};

const secret = process.env.RAZORPAY_KEY_SECRET || 'eExN1Wc4llWXa4ujRJSB3m5v';
const body = razorpay_order_id + '|' + razorpay_payment_id;
const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');
const req = { body: { razorpay_payment_id, razorpay_order_id, razorpay_signature: signature, receipt, bookingData } };
const res = { status: (code) => ({ json: (obj) => console.log('STATUS', code, JSON.stringify(obj, null, 2)) }), json: (obj) => console.log('STATUS 200', JSON.stringify(obj, null, 2)) };
(async () => {
  await bookingController.verifyPayment(req, res);
})();