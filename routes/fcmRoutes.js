/**
 * FCM Device Token and Push Notification Routes
 * 
 * Endpoints:
 * - POST /api/device-token - Register/update FCM device token
 * - DELETE /api/device-token - Remove FCM device token (logout)
 * - POST /api/notify - Send notification to a user
 * - POST /api/notify/broadcast - Send notification to multiple users
 */

const express = require('express');
const router = express.Router();
const DeviceToken = require('../models/DeviceToken');
const fcmPushService = require('../services/fcmPushService');

/**
 * POST /api/device-token
 * Register or update an FCM device token
 */
router.post('/device-token', async (req, res) => {
  try {
    const { userId, userType, fcmToken, platform, deviceInfo } = req.body;

    // Validation
    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    if (!fcmToken) {
      return res.status(400).json({
        success: false,
        error: 'fcmToken is required',
      });
    }

    if (!userType || !['patient', 'physiotherapist', 'doctor', 'admin'].includes(userType)) {
      return res.status(400).json({
        success: false,
        error: 'Valid userType is required (patient, physiotherapist, doctor, admin)',
      });
    }

    // Upsert the token
    const token = await DeviceToken.upsertToken(
      userId,
      userType,
      fcmToken,
      platform || 'android',
      deviceInfo || {}
    );

    console.log(`[DeviceToken] Token registered for ${userType}: ${userId}`);

    res.json({
      success: true,
      message: 'Device token registered successfully',
      tokenId: token._id,
    });
  } catch (error) {
    console.error('[DeviceToken] Error registering token:', error);

    // Handle duplicate key error
    if (error.code === 11000) {
      return res.json({
        success: true,
        message: 'Token already registered',
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to register device token',
    });
  }
});

/**
 * DELETE /api/device-token
 * Remove device token (for logout)
 */
router.delete('/device-token', async (req, res) => {
  try {
    const { userId, userType, fcmToken } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    if (fcmToken) {
      // Deactivate specific token
      await DeviceToken.deactivateToken(userId, fcmToken);
      console.log(`[DeviceToken] Token deactivated for user: ${userId}`);
    } else {
      // Deactivate all tokens for user
      await DeviceToken.deactivateAllTokens(userId);
      console.log(`[DeviceToken] All tokens deactivated for user: ${userId}`);
    }

    res.json({
      success: true,
      message: 'Device token(s) removed successfully',
    });
  } catch (error) {
    console.error('[DeviceToken] Error removing token:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove device token',
    });
  }
});

/**
 * GET /api/device-token/:userId
 * Get all active tokens for a user (admin/debug)
 */
router.get('/device-token/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const tokens = await DeviceToken.getActiveTokens(userId);

    res.json({
      success: true,
      count: tokens.length,
      tokens: tokens.map(t => ({
        id: t._id,
        platform: t.platform,
        lastUsed: t.lastUsed,
        createdAt: t.createdAt,
      })),
    });
  } catch (error) {
    console.error('[DeviceToken] Error fetching tokens:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch tokens',
    });
  }
});

/**
 * POST /api/notify
 * Send a push notification to a specific user
 * Also saves the notification to the database for in-app viewing
 */
router.post('/notify', async (req, res) => {
  try {
    const { userId, title, body, type, data, saveToDb } = req.body;

    // Validation
    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        error: 'title and body are required',
      });
    }

    console.log(`[Notify] Sending notification to user: ${userId}`);

    const result = await fcmPushService.sendPushToUser(
      userId,
      {
        title,
        body,
        type: type || 'general',
        data: data || {},
      },
      saveToDb !== false // Default to true
    );

    if (result.success) {
      res.json({
        success: true,
        message: 'Notification sent successfully',
        details: {
          tokensCount: result.tokensCount,
          savedToDb: result.savedToDb,
        },
      });
    } else {
      // Still return 200 if notification was saved to DB
      if (result.savedToDb) {
        res.json({
          success: true,
          message: 'Notification saved (push delivery failed)',
          error: result.error,
          savedToDb: true,
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error || 'Failed to send notification',
        });
      }
    }
  } catch (error) {
    console.error('[Notify] Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * POST /api/notify/broadcast
 * Send a notification to multiple users
 */
router.post('/notify/broadcast', async (req, res) => {
  try {
    const { userIds, title, body, type, data, saveToDb } = req.body;

    // Validation
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'userIds array is required',
      });
    }

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        error: 'title and body are required',
      });
    }

    console.log(`[Notify] Broadcasting to ${userIds.length} users`);

    const results = {
      total: userIds.length,
      successful: 0,
      failed: 0,
      errors: [],
    };

    // Send to each user
    for (const userId of userIds) {
      try {
        const result = await fcmPushService.sendPushToUser(
          userId,
          { title, body, type: type || 'general', data: data || {} },
          saveToDb !== false
        );

        if (result.success || result.savedToDb) {
          results.successful++;
        } else {
          results.failed++;
          results.errors.push({ userId, error: result.error });
        }
      } catch (err) {
        results.failed++;
        results.errors.push({ userId, error: err.message });
      }
    }

    res.json({
      success: results.successful > 0,
      message: `Sent to ${results.successful}/${results.total} users`,
      results,
    });
  } catch (error) {
    console.error('[Notify Broadcast] Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * POST /api/notify/topic
 * Send a notification to all users subscribed to a topic
 */
router.post('/notify/topic', async (req, res) => {
  try {
    const { topic, title, body, data } = req.body;

    if (!topic) {
      return res.status(400).json({
        success: false,
        error: 'topic is required',
      });
    }

    if (!title || !body) {
      return res.status(400).json({
        success: false,
        error: 'title and body are required',
      });
    }

    const result = await fcmPushService.sendTopicNotification(topic, {
      title,
      body,
      data: data || {},
    });

    if (result.success) {
      res.json({
        success: true,
        message: 'Topic notification sent successfully',
        messageId: result.messageId,
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
      });
    }
  } catch (error) {
    console.error('[Notify Topic] Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * POST /api/notify/test
 * Send a test notification (for development)
 */
router.post('/notify/test', async (req, res) => {
  try {
    const { userId, userType } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    const result = await fcmPushService.sendPushToUser(
      userId,
      {
        title: '🔔 Test Notification',
        body: 'This is a test notification from PhysioPhy. If you see this, push notifications are working!',
        type: 'test',
        data: {
          screen: 'NotificationCenter',
          test: true,
          timestamp: new Date().toISOString(),
        },
      },
      true
    );

    res.json({
      success: result.success || result.savedToDb,
      message: result.success 
        ? 'Test notification sent!' 
        : (result.savedToDb ? 'Saved to DB (no push token)' : 'Failed'),
      details: result,
    });
  } catch (error) {
    console.error('[Notify Test] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

module.exports = router;
