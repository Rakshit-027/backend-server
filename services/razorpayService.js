const axios = require('axios');

/**
 * Validate UPI ID using Razorpay API
 * @param {string} vpa - The UPI ID (e.g., username@bankname)
 * @returns {Promise<Object>} - Object with vpa, success status, and customer_name
 */
const validateUPI = async (vpa) => {
  try {
    if (!vpa || !vpa.trim()) {
      throw new Error('VPA/UPI ID is required');
    }

    console.log('[razorpayService] Validating UPI ID:', vpa);

    // DEVELOPMENT MODE: Skip UPI validation for test keys
    // In production (LIVE_MODE=true), actual Razorpay validation is performed
    const isLiveMode = process.env.RAZORPAY_MODE === 'live' || process.env.NODE_ENV === 'production';
    
    if (!isLiveMode) {
      console.log('[razorpayService] ⚠️  DEVELOPMENT MODE - Skipping actual UPI validation');
      console.log('[razorpayService] In production, set RAZORPAY_MODE=live for real validation');
      
      // Return success for development
      return {
        success: true,
        vpa: vpa.toLowerCase().trim(),
        customer_name: 'Test User',
        verified: true,
        isDevelopment: true,
      };
    }

    // Razorpay API credentials
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      throw new Error('Razorpay credentials not configured. Please add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env');
    }

    // Create basic auth header
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    // Call Razorpay VPA validation API
    const response = await axios.post(
      'https://api.razorpay.com/v1/payments/validate/vpa',
      { vpa: vpa.toLowerCase().trim() },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${auth}`,
        },
        timeout: 10000, // 10 second timeout
      }
    );

    console.log('[razorpayService] VPA validation successful:', {
      vpa: response.data.vpa,
      success: response.data.success,
      customer_name: response.data.customer_name,
    });

    return {
      success: true,
      vpa: response.data.vpa,
      customer_name: response.data.customer_name,
      verified: response.data.success,
    };
  } catch (error) {
    console.error('[razorpayService] UPI validation failed:', {
      message: error.message,
      code: error.code,
      status: error.response?.status,
      data: error.response?.data,
    });

    // Return meaningful error messages
    if (error.response?.status === 400) {
      return {
        success: false,
        verified: false,
        error: 'Invalid UPI ID format or UPI ID does not exist',
      };
    }

    if (error.response?.status === 401) {
      return {
        success: false,
        verified: false,
        error: 'Authentication failed with Razorpay API',
      };
    }

    if (error.code === 'ECONNABORTED') {
      return {
        success: false,
        verified: false,
        error: 'Request timeout. Please check your internet connection.',
      };
    }

    return {
      success: false,
      verified: false,
      error: error.message || 'Failed to validate UPI ID',
    };
  }
};

module.exports = {
  validateUPI,
};
