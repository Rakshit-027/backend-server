/**
 * fast2smsTemplates.js
 * Mapping of internal notification types to Fast2SMS/WhatsApp template message IDs
 * Allows env override for message IDs as well as a helper to build template variables
 */

const templates = {
  otp: {
    id: process.env.FAST2SMS_OTP_MESSAGE_ID || '8290',
    vars: ['otp'],
  },
  payment_confirmation: {
    id: process.env.FAST2SMS_PAYMENT_CONFIRMATION_MESSAGE_ID || '8302',
    vars: ['patientName', 'receiptId', 'amount', 'transactionDate', 'paymentMethod'],
  },
  clinic_appointment_confirmed: {
    id: process.env.FAST2SMS_CLINIC_APPOINTMENT_CONFIRMED_MESSAGE_ID || '8305',
    vars: ['patientName', 'physioName', 'date', 'time', 'clinicLocation'],
  },
  online_consultation_confirmed: {
    id: process.env.FAST2SMS_ONLINE_CONSULTATION_CONFIRMED_MESSAGE_ID || '8334',
    vars: ['patientName', 'practitioner', 'date', 'time', 'meetingLink'],
  },
  home_visit_confirmed: {
    id: process.env.FAST2SMS_HOME_VISIT_CONFIRMED_MESSAGE_ID || '8466',
    vars: ['patientName', 'physioName', 'physioContact', 'date', 'time', 'address'],
  },
};

module.exports = templates;
