/**
 * FCM Push Notification Service using Firebase Cloud Messaging HTTP v1 API
 * 
 * This service sends push notifications via FCM using the modern HTTP v1 API.
 * It uses a Service Account JSON file for authentication.
 * 
 * Setup:
 * 1. Go to Firebase Console > Project Settings > Service accounts
 * 2. Click "Generate new private key" to download the service account JSON
 * 3. Save it as 'firebase-service-account.json' in the backend folder
 *    OR set the path in FCM_SERVICE_ACCOUNT_PATH environment variable
 */

const axios = require('axios');
const { google } = require('googleapis');
const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');
const DeviceToken = require('../models/DeviceToken');
const Notification = require('../models/Notification');

// FCM HTTP v1 API endpoint
const FCM_API_URL = 'https://fcm.googleapis.com/v1/projects/{project_id}/messages:send';

/**
 * Normalize phone number to match how it's stored in DeviceToken
 * Handles formats like 9876543210, +919876543210, 919876543210
 */
const normalizePhoneNumber = (phone) => {
  if (!phone) return null;
  // Remove all non-digits
  const cleaned = String(phone).replace(/\D/g, '');
  // If 10 digits, assume Indian number and add 91
  if (cleaned.length === 10) return '+91' + cleaned;
  // If 12 digits starting with 91, add +
  if (cleaned.length === 12 && cleaned.startsWith('91')) return '+' + cleaned;
  // If 13 digits starting with 91, it's already in +91 format
  if (cleaned.length === 13 && cleaned.startsWith('91')) return '+' + cleaned.slice(0, 2) + cleaned.slice(2);
  // Return as-is with + prefix if not already there
  return cleaned.startsWith('+') ? cleaned : '+' + cleaned;
};

// Initialize Firebase Admin SDK if not already initialized
let firebaseAdminApp = null;

/**
 * Get the Firebase Admin SDK instance
 */
const getFirebaseAdminApp = () => {
  if (firebaseAdminApp) {
    return firebaseAdminApp;
  }

  try {
    const serviceAccountPath = process.env.FCM_SERVICE_ACCOUNT_PATH || 
                                path.join(__dirname, '..', 'firebase-service-account.json');
    
    console.log('[FCM] Initializing Firebase Admin with service account from:', serviceAccountPath);
    
    if (!fs.existsSync(serviceAccountPath)) {
      throw new Error('Service account file not found at: ' + serviceAccountPath);
    }

    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
    
    firebaseAdminApp = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });

    console.log('[FCM] Firebase Admin SDK initialized successfully');
    return firebaseAdminApp;
  } catch (error) {
    console.error('[FCM] Failed to initialize Firebase Admin:', error.message);
    throw error;
  }
};

/**
 * Get the service account credentials
 */
const getServiceAccount = () => {
  try {
    console.log('[FCM getServiceAccount] START - __dirname:', __dirname);
    
    // Try environment variable path first
    const envPath = process.env.FCM_SERVICE_ACCOUNT_PATH;
    console.log('[FCM getServiceAccount] envPath from env:', envPath);
    if (envPath && fs.existsSync(envPath)) {
      console.log('[FCM] Loading service account from envPath:', envPath);
      return JSON.parse(fs.readFileSync(envPath, 'utf8'));
    }

    // Try default location in backend folder
    const defaultPath = path.join(__dirname, '..', 'firebase-service-account.json');
    console.log('[FCM getServiceAccount] Trying default path:', defaultPath);
    console.log('[FCM getServiceAccount] defaultPath exists?', fs.existsSync(defaultPath));
    if (fs.existsSync(defaultPath)) {
      console.log('[FCM] Loading service account from default path');
      const content = fs.readFileSync(defaultPath, 'utf8');
      console.log('[FCM] File read successfully, parsing JSON...');
      return JSON.parse(content);
    }

    // Try keys folder
    const keysPath = path.join(__dirname, '..', 'keys', 'firebase-service-account.json');
    console.log('[FCM getServiceAccount] Trying keys path:', keysPath);
    if (fs.existsSync(keysPath)) {
      console.log('[FCM] Loading service account from keys folder');
      return JSON.parse(fs.readFileSync(keysPath, 'utf8'));
    }

    console.error('[FCM] Service account file not found at any location');
    console.error('[FCM] Tried:', defaultPath, keysPath);
    return null;
  } catch (error) {
    console.error('[FCM] Error loading service account:', error.message);
    console.error('[FCM] Error stack:', error.stack);
    return null;
  }
};

/**
 * Get OAuth2 access token for FCM API  
 * Now using Firebase Admin SDK which handles token management internally
 */
const getAccessToken = async () => {
  console.log('[FCM getAccessToken] START');
  
  try {
    const app = getFirebaseAdminApp();
    const messaging = admin.messaging(app);
    
    // Firebase Admin SDK handles token management internally
    // We just need to return a reference to the messaging service
    console.log('[FCM getAccessToken] Firebase Admin messaging service ready');
    return messaging;
  } catch (error) {
    console.error('[FCM getAccessToken] Error:', error.message);
    throw error;
  }
};

/**
 * Send a push notification to a single FCM token
 * @param {string} fcmToken - The device's FCM token
 * @param {Object} payload - The notification payload
 * @param {string} payload.title - Notification title
 * @param {string} payload.body - Notification body
 * @param {Object} payload.data - Custom data to send with the notification
 * @returns {Promise<Object>} - FCM response
 */
const sendPushNotification = async (fcmToken, { title, body, data = {} }) => {
  try {
    if (!fcmToken) {
      console.error('[FCM] No FCM token provided');
      return { success: false, error: 'No FCM token provided' };
    }

    console.log('[FCM sendPushNotification] Sending to token:', fcmToken.substring(0, 20) + '...');

    const app = getFirebaseAdminApp();
    const messaging = admin.messaging(app);

    // Convert all data values to strings (FCM requirement)
    const stringData = {};
    Object.keys(data).forEach(key => {
      stringData[key] = String(data[key]);
    });
    stringData.timestamp = new Date().toISOString();

    const message = {
      notification: {
        title,
        body,
      },
      data: stringData,
      android: {
        priority: 'high',
        notification: {
          sound: 'default',
          channel_id: 'physiophy_notifications',
          color: '#6E5FBD',
          click_action: 'FLUTTER_NOTIFICATION_CLICK',
        },
      },
      apns: {
        payload: {
          aps: {
            alert: {
              title,
              body,
            },
            sound: 'default',
            badge: 1,
          },
        },
      },
    };

    console.log('[FCM] Calling messaging.send()...');
    const messageId = await messaging.send({
      ...message,
      token: fcmToken,
    });

    console.log('[FCM] Notification sent successfully, messageId:', messageId);

    return {
      success: true,
      messageId,
    };
  } catch (error) {
    console.error('[FCM] Error sending notification:', error.message);
    
    // Handle invalid tokens
    if (error.code === 'messaging/invalid-registration-token' || 
        error.code === 'messaging/registration-token-not-registered') {
      await DeviceToken.removeInvalidToken(fcmToken);
      console.log('[FCM] Removed invalid token from database');
    }
    
    return { success: false, error: error.message };
  }
};

/**
 * Send push notifications to multiple FCM tokens
 * @param {string[]} fcmTokens - Array of FCM tokens
 * @param {Object} payload - The notification payload
 * @returns {Promise<Object>} - Summary of results
 */
const sendPushNotificationToMultiple = async (fcmTokens, { title, body, data = {} }) => {
  if (!fcmTokens || fcmTokens.length === 0) {
    return { success: false, error: 'No tokens provided' };
  }

  const results = {
    totalSent: 0,
    totalFailed: 0,
    invalidTokens: [],
    errors: [],
  };

  // Send to each token (HTTP v1 doesn't support batch to multiple tokens)
  for (const token of fcmTokens) {
    try {
      const result = await sendPushNotification(token, { title, body, data });
      if (result.success) {
        results.totalSent++;
      } else {
        results.totalFailed++;
        if (result.error?.includes('UNREGISTERED') || result.error?.includes('INVALID')) {
          results.invalidTokens.push(token);
        }
      }
    } catch (error) {
      results.totalFailed++;
      results.errors.push({ token: token.substring(0, 20), error: error.message });
    }
  }

  return {
    success: results.totalSent > 0,
    sent: results.totalSent,
    failed: results.totalFailed,
    invalidTokensRemoved: results.invalidTokens.length,
    errors: results.errors,
  };
};

/**
 * Send a push notification to a user by their userId
 * Also creates an in-app notification record for the notification screens
 * @param {string} userId - The user's phone number or unique ID
 * @param {Object} payload - The notification payload
 * @param {string} payload.title - Notification title
 * @param {string} payload.body - Notification body
 * @param {string} payload.type - Notification type (e.g., 'appointment', 'payment', 'chat')
 * @param {Object} payload.data - Custom data
 * @param {boolean} saveToDb - Whether to save the notification to database (default: true)
 * @returns {Promise<Object>} - Results
 */
const sendPushToUser = async (userId, { title, body, type = 'general', data = {} }, saveToDb = true) => {
  try {
    if (!userId) {
      return { success: false, error: 'No userId provided' };
    }

    // Normalize the phone number to match stored format
    const normalizedUserId = normalizePhoneNumber(userId);
    console.log('[FCM] Normalized userId from', userId, 'to', normalizedUserId);

    // Get all active tokens for the user
    const tokenDocs = await DeviceToken.getActiveTokens(normalizedUserId);
    
    if (!tokenDocs || tokenDocs.length === 0) {
      console.log('[FCM] No active tokens found for user:', normalizedUserId);
      
      // Still save to database if requested (user can see it in-app)
      if (saveToDb) {
        await saveNotificationToDb(normalizedUserId, { title, body, type, data });
      }
      
      return { 
        success: false, 
        error: 'No active tokens', 
        savedToDb: saveToDb 
      };
    }

    // Extract tokens
    const tokens = tokenDocs.map(doc => doc.fcmToken);
    const userType = tokenDocs[0].userType;

    // Send to all tokens
    let pushResult;
    if (tokens.length === 1) {
      pushResult = await sendPushNotification(tokens[0], { title, body, data: { ...data, type } });
    } else {
      pushResult = await sendPushNotificationToMultiple(tokens, { title, body, data: { ...data, type } });
    }

    // Save notification to database for in-app notification screens
    if (saveToDb) {
      await saveNotificationToDb(normalizedUserId, { title, body, type, data, userType });
    }

    return {
      success: pushResult.success,
      pushResult,
      tokensCount: tokens.length,
      savedToDb: saveToDb,
    };
  } catch (error) {
    console.error('[FCM] Error in sendPushToUser:', error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Save notification to the database for in-app display
 * @param {string} userId - The user's phone number
 * @param {Object} notificationData - Notification details
 */
const saveNotificationToDb = async (userId, { title, body, type, data = {}, userType = 'patient' }) => {
  try {
    const notification = new Notification({
      recipientPhone: userId,
      recipientType: userType,
      type: type || 'general',
      title,
      message: body,
      metadata: data,
      channels: { push: true, sms: false, email: false },
      priority: data.priority || 'medium',
    });

    await notification.save();
    console.log('[FCM] Notification saved to database:', notification._id);
    return notification;
  } catch (error) {
    console.error('[FCM] Error saving notification to database:', error.message);
    return null;
  }
};

/**
 * Send a topic notification (useful for broadcast messages)
 * @param {string} topic - The FCM topic to send to
 * @param {Object} payload - The notification payload
 * @returns {Promise<Object>} - FCM response
 */
const sendTopicNotification = async (topic, { title, body, data = {} }) => {
  try {
    const accessToken = await getAccessToken();
    const fcmUrl = getFCMUrl();

    // Convert all data values to strings
    const stringData = {};
    Object.keys(data).forEach(key => {
      stringData[key] = String(data[key]);
    });

    const message = {
      message: {
        topic: topic,
        notification: {
          title,
          body,
        },
        data: stringData,
        android: {
          priority: 'high',
          notification: {
            sound: 'default',
            channel_id: 'physiophy_notifications',
          },
        },
      },
    };

    const response = await axios.post(fcmUrl, message, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    return {
      success: true,
      messageId: response.data.name,
    };
  } catch (error) {
    console.error('[FCM] Topic notification error:', error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Check if FCM is properly configured
 */
const isConfigured = () => {
  return !!getServiceAccount();
};

module.exports = {
  sendPushNotification,
  sendPushNotificationToMultiple,
  sendPushToUser,
  sendTopicNotification,
  saveNotificationToDb,
  isConfigured,
};
