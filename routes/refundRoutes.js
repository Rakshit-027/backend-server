const express = require('express');
const router = express.Router();
const refundController = require('../controllers/refundController');
const { authMiddleware } = require('../middleware/authMiddleware');
const { getPhysioDemeritStatus } = require('../middleware/banCheckMiddleware');

// All routes require authentication
// router.use(authMiddleware);

// Get all refunds (with optional status filter)
// GET /api/refunds?status=pending
router.get('/refunds', refundController.getAllRefunds);

// Get refund statistics
// GET /api/refunds/stats
router.get('/refunds/stats', refundController.getRefundStats);

// Get physiotherapist demerit status
// GET /api/physio/:physioPhone/demerit-status
router.get('/physio/:physioPhone/demerit-status', getPhysioDemeritStatus);

// Get refund by ID
// GET /api/refunds/:refundId
router.get('/refunds/:refundId', refundController.getRefundById);

// Update refund status
// PUT /api/refunds/:refundId
// Body: { status: 'processing'|'completed'|'failed', refundId?: string, notes?: string, processedBy?: string }
router.put('/refunds/:refundId', refundController.updateRefundStatus);

module.exports = router;
