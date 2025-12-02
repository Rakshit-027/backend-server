const bookingController = require('../controllers/bookingController');
const crypto = require('crypto');

// sample payment & booking data from user logs
const razorpay_payment_id = 'pay_RkhfrwdtvzOFHH';
const razorpay_order_id = 'order_RkhfcR8Tzpflg5';
const receipt = 'hv_9226174408_1764233173118';

const bookingData = {
  phoneNumber: '9226174408',
  patientName: 'Rakshit Waghmare ',
  physioId: '6927f755edc87f9bfe060e30',
  physioName: 'Test physio',
  physioPhone: '+917758960603',
  bookingType: 'home_visit',
  bookingDate: '2025-11-28',
  timeSlot: '02:00 PM',
  patientAddress: 'Nagpur City',
  patientPincode: '440004',
  location: { latitude: 21.1772601, longitude: 79.0999519 },
  problemDescription: 'Dffg',
  packageType: 'sevenDays',
  numberOfSessions: 1,
  packagePrice: 650,
  sessionFee: 650,
  estimatedAmount: 650,
  totalAmount: 650,
  status: 'pending',
  paymentMethod: 'online',
  paymentStatus: 'pending'
};

// compute signature for test using env SECRET or read from .env
const secret = process.env.RAZORPAY_KEY_SECRET || 'eExN1Wc4llWXa4ujRJSB3m5v';
const body = razorpay_order_id + '|' + razorpay_payment_id;
const expectedSignature = crypto.createHmac('sha256', secret).update(body).digest('hex');

const req = { body: { razorpay_payment_id, razorpay_order_id, razorpay_signature: expectedSignature, receipt, bookingData } };

const res = {
  status: (code) => ({ json: (obj) => console.log('STATUS', code, JSON.stringify(obj, null, 2)) }),
  json: (obj) => console.log('STATUS 200', JSON.stringify(obj, null, 2))
};

(async () => {
  await bookingController.verifyPayment(req, res);
})();
