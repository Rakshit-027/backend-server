const express = require('express');
const router = express.Router();
const Call = require('../models/Call');

// Optional auth middleware
const optionalAuth = (req, res, next) => {
  let token;
  
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = decoded;
      console.log('✅ Call auth: Token verified');
    } catch (err) {
      console.log('⚠️ Call auth: Token invalid, proceeding without auth');
    }
  } else {
    console.log('⚠️ Call auth: No token provided, proceeding without auth');
  }
  
  next();
};

// Initiate a call
router.post('/initiate', optionalAuth, async (req, res) => {
  const { caller, callerName, callerRole, receiver, receiverName, receiverRole, callType = 'audio' } = req.body;
  
  if (!caller || !receiver || !callerRole || !receiverRole) {
    return res.status(400).json({ success: false, error: 'Missing required fields' });
  }

  try {
    // Check if receiver already has an active call with someone else
    const existingReceiverCall = await Call.findOne({
      receiver: receiver,
      status: { $in: ['initiated', 'ringing', 'accepted'] }
    });

    if (existingReceiverCall) {
      return res.status(400).json({ 
        success: false, 
        error: 'Receiver is already on a call',
        callId: existingReceiverCall._id 
      });
    }

    // Cancel any existing outgoing calls from this caller to the same receiver
    // This handles the case where user accidentally closed the screen and is retrying
    await Call.updateMany(
      {
        caller: caller,
        receiver: receiver,
        status: { $in: ['initiated', 'ringing'] }
      },
      { status: 'cancelled' }
    );

    const call = await Call.create({
      caller,
      callerName,
      callerRole,
      receiver,
      receiverName,
      receiverRole,
      callType,
      status: 'initiated'
    });

    res.json({ success: true, call, callId: call._id });
  } catch (error) {
    console.error('Error initiating call:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get incoming call details
router.get('/incoming/:receiver', optionalAuth, async (req, res) => {
  const { receiver } = req.params;

  if (!receiver) {
    return res.status(400).json({ success: false, error: 'Receiver phone number required' });
  }

  try {
    const call = await Call.findOne({
      receiver: receiver,
      status: { $in: ['initiated', 'ringing'] }
    }).sort({ initiatedAt: -1 });

    if (!call) {
      return res.json({ success: true, call: null });
    }

    // Update status to ringing
    call.status = 'ringing';
    await call.save();

    res.json({ success: true, call });
  } catch (error) {
    console.error('Error fetching incoming call:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Accept a call
router.put('/accept/:callId', optionalAuth, async (req, res) => {
  const { callId } = req.params;

  if (!callId) {
    return res.status(400).json({ success: false, error: 'Call ID required' });
  }

  try {
    const call = await Call.findById(callId);

    if (!call) {
      return res.status(404).json({ success: false, error: 'Call not found' });
    }

    call.status = 'accepted';
    call.startTime = new Date();
    await call.save();

    res.json({ success: true, call });
  } catch (error) {
    console.error('Error accepting call:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Reject a call
router.put('/reject/:callId', optionalAuth, async (req, res) => {
  const { callId } = req.params;
  const { rejectionReason = 'User declined' } = req.body;

  if (!callId) {
    return res.status(400).json({ success: false, error: 'Call ID required' });
  }

  try {
    const call = await Call.findById(callId);

    if (!call) {
      return res.status(404).json({ success: false, error: 'Call not found' });
    }

    call.status = 'rejected';
    call.rejectionReason = rejectionReason;
    call.endTime = new Date();
    await call.save();

    res.json({ success: true, call });
  } catch (error) {
    console.error('Error rejecting call:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// End a call
router.put('/end/:callId', optionalAuth, async (req, res) => {
  const { callId } = req.params;

  if (!callId) {
    return res.status(400).json({ success: false, error: 'Call ID required' });
  }

  try {
    const call = await Call.findById(callId);

    if (!call) {
      return res.status(404).json({ success: false, error: 'Call not found' });
    }

    call.endTime = new Date();
    
    // Calculate duration if call was accepted
    if (call.startTime) {
      call.duration = Math.floor((call.endTime - call.startTime) / 1000);
      call.status = 'ended';
    } else {
      // Call was not accepted
      call.status = 'missed';
    }

    await call.save();

    res.json({ success: true, call });
  } catch (error) {
    console.error('Error ending call:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get call history for a user
router.get('/history/:phoneNumber', optionalAuth, async (req, res) => {
  const { phoneNumber } = req.params;
  const { page = 1, limit = 50 } = req.query;

  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: 'Phone number required' });
  }

  try {
    const skip = (page - 1) * limit;

    const calls = await Call.find({
      $or: [
        { caller: phoneNumber },
        { receiver: phoneNumber }
      ],
      status: { $in: ['ended', 'missed', 'rejected'] }
    })
      .sort({ endTime: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Call.countDocuments({
      $or: [
        { caller: phoneNumber },
        { receiver: phoneNumber }
      ],
      status: { $in: ['ended', 'missed', 'rejected'] }
    });

    res.json({
      success: true,
      calls,
      pagination: {
        total,
        pages: Math.ceil(total / limit),
        currentPage: page,
        limit
      }
    });
  } catch (error) {
    console.error('Error fetching call history:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get active call status
router.get('/status/:phoneNumber', optionalAuth, async (req, res) => {
  const { phoneNumber } = req.params;

  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: 'Phone number required' });
  }

  try {
    const call = await Call.findOne({
      $or: [
        { caller: phoneNumber },
        { receiver: phoneNumber }
      ],
      status: { $in: ['initiated', 'ringing', 'accepted'] }
    });

    res.json({ success: true, call: call || null });
  } catch (error) {
    console.error('Error fetching call status:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Cancel a call (by caller)
router.put('/cancel/:callId', optionalAuth, async (req, res) => {
  const { callId } = req.params;

  if (!callId) {
    return res.status(400).json({ success: false, error: 'Call ID required' });
  }

  try {
    const call = await Call.findById(callId);

    if (!call) {
      return res.status(404).json({ success: false, error: 'Call not found' });
    }

    call.status = 'missed';
    call.endTime = new Date();
    await call.save();

    res.json({ success: true, call });
  } catch (error) {
    console.error('Error cancelling call:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
