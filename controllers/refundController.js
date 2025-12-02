const Refund = require('../models/Refund');
const OnlineBooking = require('../models/OnlineBooking');
const HomeVisitBooking = require('../models/HomeVisitBooking');
const OfflineBooking = require('../models/OfflineBooking');

// Get all pending refund requests (Admin)
exports.getAllRefunds = async (req, res) => {
  try {
    const { status } = req.query;
    
    const filter = status ? { status } : {};
    
    const refunds = await Refund.find(filter)
      .sort({ createdAt: -1 });
    
    res.status(200).json({
      success: true,
      count: refunds.length,
      data: refunds,
    });
  } catch (error) {
    console.error('Error fetching refunds:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching refunds',
      error: error.message,
    });
  }
};

// Get refund by ID
exports.getRefundById = async (req, res) => {
  try {
    const { refundId } = req.params;
    
    const refund = await Refund.findById(refundId);
    
    if (!refund) {
      return res.status(404).json({
        success: false,
        message: 'Refund not found',
      });
    }
    
    // Fetch associated booking details
    let booking = null;
    if (refund.bookingType === 'OnlineBooking') {
      booking = await OnlineBooking.findById(refund.bookingId);
    } else if (refund.bookingType === 'HomeVisitBooking') {
      booking = await HomeVisitBooking.findById(refund.bookingId);
    } else if (refund.bookingType === 'OfflineBooking') {
      booking = await OfflineBooking.findById(refund.bookingId);
    }
    
    res.status(200).json({
      success: true,
      data: {
        refund,
        booking,
      },
    });
  } catch (error) {
    console.error('Error fetching refund:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching refund',
      error: error.message,
    });
  }
};

// Update refund status (Mark as processing, completed, or failed)
exports.updateRefundStatus = async (req, res) => {
  try {
    const { refundId } = req.params;
    const { status, refundId: razorpayRefundId, notes, processedBy } = req.body;
    
    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required',
      });
    }
    
    const validStatuses = ['pending', 'processing', 'completed', 'failed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
      });
    }
    
    const updateData = {
      status,
      updatedAt: new Date(),
    };
    
    if (razorpayRefundId) updateData.refundId = razorpayRefundId;
    if (notes) updateData.notes = notes;
    if (processedBy) updateData.processedBy = processedBy;
    if (status === 'completed') updateData.refundedAt = new Date();
    
    const refund = await Refund.findByIdAndUpdate(
      refundId,
      updateData,
      { new: true }
    );
    
    if (!refund) {
      return res.status(404).json({
        success: false,
        message: 'Refund not found',
      });
    }
    
    console.log(`✅ Refund ${refundId} updated to status: ${status}`);
    
    res.status(200).json({
      success: true,
      message: `Refund ${status}`,
      data: refund,
    });
  } catch (error) {
    console.error('Error updating refund:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating refund',
      error: error.message,
    });
  }
};

// Get refund statistics (Admin dashboard)
exports.getRefundStats = async (req, res) => {
  try {
    const pending = await Refund.countDocuments({ status: 'pending' });
    const processing = await Refund.countDocuments({ status: 'processing' });
    const completed = await Refund.countDocuments({ status: 'completed' });
    const failed = await Refund.countDocuments({ status: 'failed' });
    
    const totalAmount = await Refund.aggregate([
      { $match: { status: 'pending' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    
    res.status(200).json({
      success: true,
      data: {
        pending,
        processing,
        completed,
        failed,
        total: pending + processing + completed + failed,
        pendingAmount: totalAmount.length > 0 ? totalAmount[0].total : 0,
      },
    });
  } catch (error) {
    console.error('Error fetching refund stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching refund statistics',
      error: error.message,
    });
  }
};

module.exports = exports;
