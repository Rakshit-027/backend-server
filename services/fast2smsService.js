const axios = require('axios');

/**
 * Sends a WhatsApp template message using Fast2SMS
 * @param {string} phoneNumber - Phone number in international format without + (e.g. 919876543210)
 * @param {string} messageId - Template message id
 * @param {Array<string>} variables - Array of variables in the order required by the template
 * @param {string} [customPhoneNumberId] - Optional custom phone number ID to override env var
 * @returns {Promise<object>} - Fast2SMS response object
 */
const sendWhatsAppTemplate = async (phoneNumber, messageId, variables = [], customPhoneNumberId = null) => {
  try {
    if (!process.env.FAST2SMS_API_KEY) {
      throw new Error('Missing Fast2SMS API Key');
    }

    const message_id = messageId || process.env.FAST2SMS_PAYMENT_MESSAGE_ID || process.env.FAST2SMS_OTP_MESSAGE_ID;
    const phone_number_id = customPhoneNumberId || process.env.FAST2SMS_PHONE_NUMBER_ID;

    if (!phone_number_id) {
      throw new Error('Missing Fast2SMS Phone Number ID');
    }

    const variables_values = Array.isArray(variables) ? variables.join('|') : (variables || '');

    const apiBase = 'https://www.fast2sms.com/dev/whatsapp';
    const params = {
      message_id: message_id,
      phone_number_id: phone_number_id,
      numbers: phoneNumber,
      variables_values: variables_values,
    };

    const maskKey = (k) => (k ? `${String(k).slice(0,4)}...${String(k).slice(-4)}` : '----');
    console.log('[fast2smsService] Sending WhatsApp template', { apiBase, paramsSummary: { message_id, phone_number_id, numbersSample: String(phoneNumber).slice(-6), variables_values: variables_values, apiKeyMask: maskKey(process.env.FAST2SMS_API_KEY) } });

    // Attempt send with a small retry on transient errors
    const maxAttempts = 2;
    let attempt = 0;
    let lastError = null;
    while (attempt < maxAttempts) {
      try {
        attempt += 1;
        console.log(`[fast2smsService] Attempt ${attempt} - GET ${apiBase} with params`);
        const response = await axios.get(apiBase, {
          params,
          headers: { authorization: process.env.FAST2SMS_API_KEY },
          timeout: 10000,
        });
        console.log('[fast2smsService] Fast2SMS response:', response.data);
        return response.data;
      } catch (err) {
        lastError = err;
        console.error(`[fast2smsService] Attempt ${attempt} failed:`, err.message || err);
        if (err.response) {
          console.error('   Response status:', err.response.status);
          console.error('   Response data:', err.response.data);
        }
        // If auth failed (401), try once more using query param 'authorization' (some Fast2SMS setups expect it)
        if (err.response && err.response.status === 401) {
          console.warn('[fast2smsService] Authorization failed with header; will retry using query-param authorization (masked key)');
          try {
            const qp = Object.assign({}, params, { authorization: process.env.FAST2SMS_API_KEY });
            const resp2 = await axios.get(apiBase, { params: qp, timeout: 10000 });
            console.log('[fast2smsService] Fast2SMS response (query-param auth):', resp2.data);
            return resp2.data;
          } catch (err2) {
            lastError = err2;
            console.error('[fast2smsService] Query-param retry failed:', err2.message || err2);
            if (err2.response) {
              console.error('   Response status:', err2.response.status);
              console.error('   Response data:', err2.response.data);
            }
          }
        }
        if (attempt < maxAttempts) {
          // small backoff before retry
          await new Promise(r => setTimeout(r, 500 * attempt));
          console.log('[fast2smsService] Retrying...');
        }
      }
    }
    // If we reach here all attempts failed
    throw lastError;
  } catch (error) {
    console.error('[fast2smsService] Error sending WhatsApp template:', error.message || error);
    if (error.response) {
      console.error('   Response status:', error.response.status);
      console.error('   Response data:', error.response.data);
    }
    throw error;
  }
};

module.exports = {
  sendWhatsAppTemplate,
};
