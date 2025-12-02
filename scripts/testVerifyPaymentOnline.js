const bookingController = require('../controllers/bookingController');
const crypto = require('crypto');

const razorpay_payment_id = 'pay_test2';
const razorpay_order_id = 'order_test2';
const receipt = 'oc_12345';
const bookingData = {
  phoneNumber: '9226174409',
  patientName: 'Test Online',
  physioId: '6927aaaaedc87f9bfe060e30',
  physioName: 'Online Physio',
  physioPhone: '+919999999999',
  bookingType: 'online_consultation',
  bookingDate: '2025-11-30',
  timeSlot: '03:00 PM',
  problemDescription: 'Back pain',
  packageType: 'perConsultation',
  numberOfSessions: 1,
  totalAmount: 300,
  paymentMethod: 'online'
};

const secret = process.env.RAZORPAY_KEY_SECRET || 'eExN1Wc4llWXa4ujRJSB3m5v';
const body = razorpay_order_id + '|' + razorpay_payment_id;
const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');
const req = { body: { razorpay_payment_id, razorpay_order_id, razorpay_signature: signature, receipt, bookingData } };
const res = { status: (code) => ({ json: (obj) => console.log('STATUS', code, JSON.stringify(obj, null, 2)) }), json: (obj) => console.log('STATUS 200', JSON.stringify(obj, null, 2)) };
(async () => {
  await bookingController.verifyPayment(req, res);
})();