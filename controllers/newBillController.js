const Bill = require('../models/Bill');
const Booking = require('../models/Booking');
const Physiotherapist = require('../models/Physiotherapist');
const Patient = require('../models/Patient');
const Razorpay = require('razorpay');
require('dotenv').config();

/**
 * Get all bills for a patient with advanced filtering
 * Filters by: status, paymentStatus, date range
 */
exports.getPatientBills = async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    const { page = 1, limit = 20, status = 'all', paymentStatus } = req.query;

    console.log('📋 Fetching bills for patient:', phoneNumber);
    console.log('   Filters - Status:', status, 'Payment Status:', paymentStatus);

    const skip = (page - 1) * limit;
    let query = { patientPhone: phoneNumber };

    // Filter by bill status
    if (status && status !== 'all' && status !== 'list') {
      if (status === 'completed') {
        query.status = 'completed';
      } else if (status === 'pending') {
        query.$or = [
          { status: 'pending' },
          { paymentStatus: 'pending' }
        ];
      } else if (status === 'issued') {
        query.status = 'issued';
      }
    }

    // Filter by payment status if provided
    if (paymentStatus) {
      query.paymentStatus = paymentStatus;
    }

    console.log('📊 Query:', JSON.stringify(query));

    const bills = await Bill.find(query)
      .sort({ generatedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const total = await Bill.countDocuments(query);

    console.log(`✅ Found ${bills.length} bills out of ${total} total`);

    res.json({
      success: true,
      data: bills,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error('❌ Error fetching patient bills:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch bills',
    });
  }
};

/**
 * Get bill details
 */
exports.getBillDetails = async (req, res) => {
  try {
    const { billId } = req.params;

    console.log('📄 Fetching bill details:', billId);

    const bill = await Bill.findById(billId)
      .populate('physioId', 'fullName phoneNumber specializations designation')
      .populate('bookingId')
      .lean();

    if (!bill) {
      return res.status(404).json({
        success: false,
        error: 'Bill not found',
      });
    }

    res.json({
      success: true,
      data: bill,
    });
  } catch (error) {
    console.error('❌ Error fetching bill details:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch bill details',
    });
  }
};

/**
 * Get bills for a physiotherapist (earnings dashboard)
 */
exports.getPhysiotherapistBills = async (req, res) => {
  try {
    const { phoneNumber } = req.params;
    const { page = 1, limit = 20, status = 'all', dateFrom, dateTo } = req.query;

    console.log('💼 Fetching bills for physiotherapist:', phoneNumber);

    const skip = (page - 1) * limit;
    let query = { physioPhone: phoneNumber };

    if (status && status !== 'all') {
      query.status = status;
    }

    if (dateFrom || dateTo) {
      query.generatedAt = {};
      if (dateFrom) query.generatedAt.$gte = new Date(dateFrom);
      if (dateTo) query.generatedAt.$lte = new Date(dateTo);
    }

    const bills = await Bill.find(query)
      .sort({ generatedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const total = await Bill.countDocuments(query);

    // Calculate earnings summary
    const earningsSummary = await Bill.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalBills: { $sum: 1 },
          totalAmount: { $sum: '$totalAmount' },
          paidAmount: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'done'] }, '$totalAmount', 0]
            }
          },
          pendingAmount: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'pending'] }, '$totalAmount', 0]
            }
          },
        }
      }
    ]);

    res.json({
      success: true,
      data: bills,
      summary: earningsSummary[0] || {
        totalBills: 0,
        totalAmount: 0,
        paidAmount: 0,
        pendingAmount: 0,
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: total,
      },
    });
  } catch (error) {
    console.error('❌ Error fetching physiotherapist bills:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to fetch bills',
    });
  }
};

/**
 * Update bill status to completed
 */
exports.markBillAsCompleted = async (req, res) => {
  try {
    const { billId } = req.params;

    console.log('✅ Marking bill as completed:', billId);

    const bill = await Bill.findByIdAndUpdate(
      billId,
      { status: 'completed' },
      { new: true }
    );

    if (!bill) {
      return res.status(404).json({
        success: false,
        error: 'Bill not found',
      });
    }

    res.json({
      success: true,
      message: 'Bill marked as completed',
      data: bill,
    });
  } catch (error) {
    console.error('❌ Error updating bill status:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update bill status',
    });
  }
};

/**
 * Update bill claim information
 */
exports.updateBillClaim = async (req, res) => {
  try {
    const { billId } = req.params;
    const { claimNumber, claimStatus } = req.body;

    console.log('🏥 Updating bill claim information:', billId);

    const bill = await Bill.findByIdAndUpdate(
      billId,
      {
        claimNumber,
        claimStatus: claimStatus || 'claimed',
        claimSubmittedAt: claimStatus === 'claimed' ? new Date() : bill.claimSubmittedAt,
      },
      { new: true }
    );

    if (!bill) {
      return res.status(404).json({
        success: false,
        error: 'Bill not found',
      });
    }

    res.json({
      success: true,
      message: 'Bill claim information updated',
      data: bill,
    });
  } catch (error) {
    console.error('❌ Error updating bill claim:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update bill claim',
    });
  }
};

/**
 * Resend bill via email/SMS
 */
exports.resendBill = async (req, res) => {
  try {
    const { billId } = req.params;

    console.log('📧 Resending bill:', billId);

    const bill = await Bill.findById(billId);

    if (!bill) {
      return res.status(404).json({
        success: false,
        error: 'Bill not found',
      });
    }

    // If Razorpay invoice exists, resend via Razorpay
    if (bill.billId) {
      try {
        const razorpay = new Razorpay({
          key_id: process.env.RAZORPAY_KEY_ID,
          key_secret: process.env.RAZORPAY_KEY_SECRET,
        });

        await razorpay.invoices.send(bill.billId, 'sms');
        console.log('✅ Bill resent via Razorpay');
      } catch (razorpayError) {
        console.warn('⚠️ Razorpay resend failed:', razorpayError.message);
      }
    }

    res.json({
      success: true,
      message: 'Bill resend initiated',
      data: bill,
    });
  } catch (error) {
    console.error('❌ Error resending bill:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to resend bill',
    });
  }
};

/**
 * Diagnostic: Check bill generation status for a patient
 */
exports.diagnosisPatientBills = async (req, res) => {
  try {
    const { phoneNumber } = req.params;

    console.log('🔍 Diagnostic check for patient bills:', phoneNumber);

    const totalBills = await Bill.countDocuments({ patientPhone: phoneNumber });
    const issuedBills = await Bill.countDocuments({
      patientPhone: phoneNumber,
      status: 'issued',
    });
    const completedBills = await Bill.countDocuments({
      patientPhone: phoneNumber,
      status: 'completed',
    });
    const paidBills = await Bill.countDocuments({
      patientPhone: phoneNumber,
      paymentStatus: 'done',
    });
    const pendingBills = await Bill.countDocuments({
      patientPhone: phoneNumber,
      paymentStatus: 'pending',
    });

    const recentBills = await Bill.find({ patientPhone: phoneNumber })
      .sort({ generatedAt: -1 })
      .limit(5)
      .lean();

    res.json({
      success: true,
      phoneNumber,
      summary: {
        totalBills,
        issuedBills,
        completedBills,
        paidBills,
        pendingBills,
      },
      recentBills,
      status: totalBills > 0 ? 'Bills exist' : 'No bills found',
    });
  } catch (error) {
    console.error('❌ Error in diagnostic:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to run diagnostic',
    });
  }
};
