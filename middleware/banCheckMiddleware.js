const Physiotherapist = require('../models/Physiotherapist');

/**
 * Middleware to check if physiotherapist is banned
 * Prevents banned physios from accepting appointments
 */
exports.checkPhysioBan = async (req, res, next) => {
  try {
    const { physioPhone } = req.body;
    
    if (!physioPhone) {
      // If no physioPhone in body, try to get from auth or params
      const phone = req.user?.phoneNumber || req.params.physioPhone || req.query.physioPhone;
      if (!phone) {
        return next(); // Skip check if no phone number found
      }
      req.body.physioPhone = phone;
    }
    
    const physio = await Physiotherapist.findOne({ phoneNumber: req.body.physioPhone });
    
    if (!physio) {
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found',
      });
    }
    
    // Check if banned
    if (physio.isBanned) {
      // Check if temporary ban has expired
      if (physio.banExpiry && new Date() >= physio.banExpiry) {
        // Lift the ban automatically
        physio.isBanned = false;
        physio.banExpiry = null;
        physio.banReason = null;
        await physio.save();
        
        console.log(`✅ [Ban Lifted] Automatic ban lift for ${physio.fullName}`);
        return next(); // Allow to proceed
      }
      
      // Still banned
      const banMessage = physio.banExpiry
        ? `You are temporarily banned until ${physio.banExpiry.toISOString().split('T')[0]}. Reason: ${physio.banReason || 'Multiple appointment rejections'}`
        : `Your account has been permanently banned. Reason: ${physio.banReason || 'Multiple appointment rejections'}. Please contact support.`;
      
      return res.status(403).json({
        success: false,
        message: banMessage,
        isBanned: true,
        banExpiry: physio.banExpiry,
        banReason: physio.banReason,
        demeritPoints: physio.demeritPoints,
      });
    }
    
    // Add demerit points info to request for display
    req.physioDemeritPoints = physio.demeritPoints || 110;
    req.physioWarningIssued = physio.warningIssued || false;
    
    next();
  } catch (error) {
    console.error('[Ban Check] Error:', error);
    // Don't block the request if ban check fails
    next();
  }
};

/**
 * Get physiotherapist demerit status
 * For display in physio dashboard
 */
exports.getPhysioDemeritStatus = async (req, res) => {
  try {
    const { physioPhone } = req.params;
    
    const physio = await Physiotherapist.findOne({ phoneNumber: physioPhone });
    
    if (!physio) {
      return res.status(404).json({
        success: false,
        message: 'Physiotherapist not found',
      });
    }
    
    const demeritPoints = physio.demeritPoints || 110;
    let status = 'good';
    let message = 'All good! Keep up the excellent work.';
    
    if (demeritPoints === 100) {
      status = 'warning';
      message = 'Warning: You have reached 100 points. Be careful with rejections.';
    } else if (demeritPoints < 100 && demeritPoints >= 95) {
      status = 'caution';
      message = `Caution: You have ${demeritPoints} points. Approaching warning level.`;
    } else if (demeritPoints < 95) {
      status = 'critical';
      message = physio.isBanned 
        ? `Banned: ${physio.banReason || 'Low demerit points'}`
        : `Critical: Only ${demeritPoints} points remaining. Risk of ban.`;
    }
    
    res.status(200).json({
      success: true,
      data: {
        demeritPoints,
        status,
        message,
        isBanned: physio.isBanned || false,
        banExpiry: physio.banExpiry,
        banReason: physio.banReason,
        warningIssued: physio.warningIssued || false,
        warningDate: physio.warningDate,
      },
    });
  } catch (error) {
    console.error('[Demerit Status] Error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching demerit status',
      error: error.message,
    });
  }
};
