const Notification = require('../models/Notification');
const Booking = require('../models/Booking');
const Patient = require('../models/Patient');
const Physiotherapist = require('../models/Physiotherapist');
const pushNotificationService = require('./pushNotificationService');
const fast2smsService = require('./fast2smsService');
const fast2smsTemplates = require('../config/fast2smsTemplates');

// Try to load FCM service (optional, will fallback to Expo if not configured)
let fcmPushService;
try {
  fcmPushService = require('./fcmPushService');
} catch (e) {
  console.log('[NotificationService] FCM service not available, using Expo push only');
}

// Check if FCM is configured
const isFCMConfigured = () => {
  return !!process.env.FCM_SERVER_KEY && fcmPushService;
};

class NotificationService {
  
  // Create a new notification
  static async createNotification({
    recipientPhone,
    recipientType,
    type,
    title,
    message,
    relatedId = null,
    relatedType = 'general',
    priority = 'medium',
    scheduledFor = null,
    channels = { push: true, sms: false, email: false },
    metadata = {}
  }) {
    try {
      // Validate required fields
      if (!recipientPhone) {
        console.warn('Notification creation skipped: Phone number not provided');
        console.warn('Notification details:', { recipientType, type, title, message });
        return null; // Return null instead of throwing error
      }
      
      if (!recipientType) {
        console.warn('Notification creation skipped: Recipient type not provided');
        return null;
      }
      
      if (!type || !title || !message) {
        console.warn('Notification creation skipped: Missing required fields', { type, title, message });
        return null;
      }

      console.log(`Creating notification for ${recipientPhone} (${recipientType}): ${title}`);

      const notification = new Notification({
        recipientPhone,
        recipientType,
        type,
        title,
        message,
        relatedId,
        relatedType,
        priority,
        scheduledFor,
        channels,
        metadata,
      });

      await notification.save();
      console.log(`Notification created successfully for ${recipientPhone}: ${title}`);

      // Send push notification if enabled
      if (channels.push) {
        try {
          await this.sendPushNotificationToUser(recipientPhone, recipientType, type, title, message, metadata);
        } catch (pushError) {
          console.error('Error sending push notification:', pushError);
          // Don't fail the entire notification creation if push notification fails
        }
      }

      // Send WhatsApp template (via Fast2SMS) if sms channel is enabled
      if (channels.sms) {
        try {
          await this.sendWhatsAppTemplateForNotification(notification);
        } catch (smsErr) {
          console.error('Error sending WhatsApp (Fast2SMS) template:', smsErr.message || smsErr);
        }
      }

      return notification;
    } catch (error) {
      console.error('Error creating notification:', error);
      throw error;
    }
  }

  // Build variables for templates and send using fast2smsService
  static async sendWhatsAppTemplateForNotification(notification) {
    try {
      if (!notification || !notification.recipientPhone || !notification.type) {
        console.warn('[WhatsAppTemplate] Whatsapp template not sent: missing notification data', { notification });
        return;
      }

      console.log('[WhatsAppTemplate] Processing notification type:', notification.type);

      let template = fast2smsTemplates[notification.type] || fast2smsTemplates[notification.type.replace(/_/g, '')] || null;
      
      if (!template) {
        // Map some known notification types to available templates
        const mapping = {
          appointment_confirmed: fast2smsTemplates.clinic_appointment_confirmed,
          payment_received: fast2smsTemplates.payment_confirmation,
          payment_reminder: fast2smsTemplates.payment_confirmation,
          appointment_reminder: null,
        };
        if (mapping[notification.type]) {
          template = mapping[notification.type];
          console.log('[WhatsAppTemplate] Mapped notification type to template:', notification.type, '-> payment_confirmation');
        }
      }

      // If appointment type and we have serviceType metadata, choose template according to serviceType
      if (notification.type === 'appointment_confirmed') {
        const st = notification.metadata?.serviceType || '';
        if (st && st.toLowerCase().includes('online')) {
          template = fast2smsTemplates.online_consultation_confirmed;
        } else if (st && (st.toLowerCase().includes('home') || st.toLowerCase().includes('home_visit') || st.toLowerCase().includes('homevisit'))) {
          template = fast2smsTemplates.home_visit_confirmed;
        } else {
          template = fast2smsTemplates.clinic_appointment_confirmed;
        }
      }

      // If still no template, skip
      if (!template) {
        console.warn('[WhatsAppTemplate] No WhatsApp template mapping for notification type:', notification.type);
        return;
      }

      // Build variables values from notification fields and metadata
      const meta = notification.metadata || {};
      const recipientName = meta.patientName || meta.name || '';
      const physioName = meta.physioName || meta.practitioner || '';
      const physioContact = meta.physioContact || '';
      const receiptId = meta.receipt || meta.receiptId || meta.paymentId || '';
      const amount = meta.amount || notification.metadata?.amount || '';
      const transactionDate = meta.transactionDate || new Date().toLocaleString();
      const paymentMethod = meta.paymentMethod || meta.method || '';
      const date = meta.date || notification.metadata?.date || '';
      const time = meta.time || notification.metadata?.time || '';
      const clinicLocation = meta.clinicLocation || meta.location || '';
      const meetingLink = meta.meetingLink || meta.link || '';
      const address = meta.address || '';

      // Prepare variables in order of template.vars
      const varValues = (template.vars || []).map(key => {
        switch (key) {
          case 'otp': return meta.otp || '';
          case 'patientName': return recipientName;
          case 'physioName': return physioName;
          case 'physioContact': return physioContact;
          case 'receiptId': return receiptId;
          case 'amount': return amount;
          case 'transactionDate': return transactionDate;
          case 'paymentMethod': return paymentMethod;
          case 'date': return date;
          case 'time': return time;
          case 'clinicLocation': return clinicLocation;
          case 'practitioner': return physioName;
          case 'meetingLink': return meetingLink;
          case 'address': return address;
          default: return meta[key] || '';
        }
      });

      console.log('[WhatsAppTemplate] Template vars:', template.vars);
      console.log('[WhatsAppTemplate] Variable values:', varValues);

      // Format phone number to country code (assuming India, 91) if needed
      let phone = String(notification.recipientPhone || '').trim().replace(/[^0-9]/g, '');
      if (phone.length === 10) phone = '91' + phone;
      if (phone.startsWith('0')) phone = phone.replace(/^0+/, '');
      if (!phone) {
        console.warn('[WhatsAppTemplate] Invalid phone number:', notification.recipientPhone);
        return;
      }

      const messageId = process.env.FAST2SMS_API_MANUAL_MESSAGE_ID || template.id;

      console.log('[WhatsAppTemplate] Sending to phone:', phone, 'with messageId:', messageId);
      const response = await fast2smsService.sendWhatsAppTemplate(phone, messageId, varValues);
      console.log('[WhatsAppTemplate] Fast2SMS send result:', response);
      
      // If this notification relates to a booking, update booking.lastWhatsAppSend
      try {
        const bookingIdFromMeta = notification.metadata?.bookingId || null;
        if (bookingIdFromMeta) {
          const OnlineBooking = require('../models/OnlineBooking');
          const Booking = require('../models/Booking');
          const HomeVisitBooking = require('../models/HomeVisitBooking');
          const OfflineBooking = require('../models/OfflineBooking');
          let bookingDoc = await OnlineBooking.findById(bookingIdFromMeta) 
            || await Booking.findById(bookingIdFromMeta) 
            || await HomeVisitBooking.findById(bookingIdFromMeta)
            || await OfflineBooking.findById(bookingIdFromMeta);
          if (bookingDoc) {
            bookingDoc.lastWhatsAppSend = {
              success: (response && (response.success === true || response.status === 'OK' || response.status === 'ok')) || false,
              providerResponse: response,
              attemptedAt: new Date(),
            };
            await bookingDoc.save();
            console.log('[WhatsAppTemplate] Updated booking.lastWhatsAppSend for booking', bookingIdFromMeta);
          }
        }
      } catch (bErr) {
        console.warn('[WhatsAppTemplate] Could not update booking.lastWhatsAppSend:', bErr.message || bErr);
      }
      return response;
    } catch (error) {
      console.error('[WhatsAppTemplate] Error in sendWhatsAppTemplateForNotification:', error.message || error);
      throw error;
    }
  }

  // Get notifications for a user
  static async getNotifications(recipientPhone, limit = 50, skip = 0) {
    try {
      const notifications = await Notification.find({ recipientPhone })
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip);
      
      return notifications;
    } catch (error) {
      console.error('Error fetching notifications:', error);
      throw error;
    }
  }

  // Mark notification as read
  static async markAsRead(notificationId, recipientPhone) {
    try {
      const result = await Notification.findOneAndUpdate(
        { _id: notificationId, recipientPhone },
        { isRead: true },
        { new: true }
      );
      return result;
    } catch (error) {
      console.error('Error marking notification as read:', error);
      throw error;
    }
  }

  // Mark all notifications as read for a user
  static async markAllAsRead(recipientPhone) {
    try {
      const result = await Notification.updateMany(
        { recipientPhone, isRead: false },
        { isRead: true }
      );
      return result;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      throw error;
    }
  }

  // Get unread notification count
  static async getUnreadCount(recipientPhone) {
    try {
      // Validate phone number
      if (!recipientPhone || recipientPhone === 'undefined' || recipientPhone === 'null') {
        console.warn('Invalid phone number provided for unread count:', recipientPhone);
        return 0;
      }
      
      const count = await Notification.countDocuments({
        recipientPhone,
        isRead: false,
      });
      return count;
    } catch (error) {
      console.error('Error getting unread count:', error);
      return 0;
    }
  }

  // Send push notification to user
  static async sendPushNotificationToUser(recipientPhone, recipientType, notificationType, title, message, metadata = {}) {
    try {
      // Try FCM first if configured
      if (isFCMConfigured()) {
        console.log(`[NotificationService] Using FCM for push notification to ${recipientPhone}`);
        const result = await fcmPushService.sendPushToUser(
          recipientPhone,
          {
            title,
            body: message,
            type: notificationType,
            data: { ...metadata, screen: 'NotificationCenter', type: notificationType }
          },
          false // Don't save to DB again, already handled by createNotification
        );
        console.log(`[NotificationService] FCM result:`, result.success ? 'Success' : result.error);
        return result;
      }

      // Fallback to Expo push (legacy)
      let user;
      let pushToken;

      // Get user and push token based on type
      if (recipientType === 'patient') {
        user = await Patient.findOne({ phoneNumber: recipientPhone });
        pushToken = user?.pushToken;
      } else if (recipientType === 'physiotherapist') {
        user = await Physiotherapist.findOne({ phoneNumber: recipientPhone });
        pushToken = user?.pushToken;
      }

      if (!pushToken) {
        console.log(`No push token found for ${recipientType}: ${recipientPhone}`);
        return { success: false, reason: 'No push token' };
      }

      // Check if user has push notifications enabled
      if (user?.notificationPreferences?.push === false) {
        console.log(`Push notifications disabled for ${recipientType}: ${recipientPhone}`);
        return { success: false, reason: 'Push notifications disabled' };
      }

      // Send appropriate push notification based on type
      let result;
      if (notificationType.includes('appointment')) {
        result = await pushNotificationService.sendAppointmentNotification(
          recipientPhone,
          recipientType,
          pushToken,
          notificationType,
          metadata
        );
      } else if (notificationType.includes('payment')) {
        result = await pushNotificationService.sendPaymentNotification(
          pushToken,
          notificationType,
          metadata
        );
      } else if (notificationType.includes('chat')) {
        result = await pushNotificationService.sendChatNotification(
          pushToken,
          metadata.senderName || 'Someone',
          message
        );
      } else {
        // General notification
        result = await pushNotificationService.sendPushNotification(
          pushToken,
          title,
          message,
          { screen: 'NotificationCenter', type: notificationType }
        );
      }

      console.log(`Push notification sent to ${recipientType} ${recipientPhone}:`, result.success ? 'Success' : result.error);
      return result;
    } catch (error) {
      console.error('Error sending push notification to user:', error);
      return { success: false, error: error.message };
    }
  }

  // Appointment-related notifications
  static async sendAppointmentConfirmation(booking) {
    try {
      const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : (booking.date || '');
      const timeStr = booking.timeSlot || booking.time || '';
      console.log('Sending appointment confirmation for booking:', {
        id: booking?._id,
        patientPhone: booking?.patientPhone,
        physioPhone: booking?.physioPhone,
        date: dateStr,
        time: timeStr
      });
      console.log('[NotificationService] booking.meetingLink:', booking?.meetingLink);

      // Validate that the booking object has the required fields
      if (!booking || typeof booking !== 'object') {
        console.warn('Cannot send appointment confirmation: booking is not a valid object');
        return; // Don't throw error, just return
      }

      let patientName = '';
      let physioName = '';
      try {
        const Pat = await Patient.findOne({ phoneNumber: booking.patientPhone });
        if (Pat) patientName = Pat.fullName || Pat.name || '';
      } catch (pErr) {
        // ignore
      }

      try {
        const Phys = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
        if (Phys) physioName = Phys.fullName || Phys.name || Phys.firstName || '';
      } catch (phErr) {
        // ignore
      }

      let patientNotification = null;
      let physioNotification = null;
      if (!booking.patientPhone) {
        console.warn('Cannot send patient notification: patientPhone is missing from booking object');
        console.warn('Booking object keys:', Object.keys(booking));
        // Continue with physiotherapist notification if available
      } else {
        // Notification for patient
        patientNotification = await this.createNotification({
          recipientPhone: booking.patientPhone,
          recipientType: 'patient',
          type: 'appointment_confirmed',
          title: 'Appointment Confirmed',
          message: `Your appointment with physiotherapist on ${dateStr} at ${timeStr} has been confirmed.`,
          relatedId: booking._id?.toString(),
          relatedType: 'booking',
          priority: 'medium',
          metadata: { bookingId: booking._id, date: dateStr || booking.date, time: timeStr || booking.time, patientName, physioName, clinicLocation: booking?.clinicLocation || '', serviceType: booking.serviceType || booking.bookingType || '', meetingLink: booking.meetingLink || '' },
          channels: { push: true, sms: true }
        });
      }

      if (!booking.physioPhone) {
        console.warn('Cannot send physiotherapist notification: physioPhone is missing from booking object');
        console.warn('Booking object keys:', Object.keys(booking));
        // Continue without physiotherapist notification
      } else {
        // Notification for physiotherapist
        physioNotification = await this.createNotification({
          recipientPhone: booking.physioPhone,
          recipientType: 'physiotherapist',
          type: 'appointment_confirmed',
          title: 'New Appointment Booked',
          message: `You have a new appointment scheduled for ${dateStr} at ${timeStr}.`,
          relatedId: booking._id?.toString(),
          relatedType: 'booking',
          priority: 'medium',
          metadata: { bookingId: booking._id, date: dateStr || booking.date, time: timeStr || booking.time, patientName, physioName, meetingLink: booking.meetingLink || '', serviceType: booking.serviceType || booking.bookingType || '' },
          channels: { push: true, sms: false }
        });
      }

      console.log('Appointment confirmation notifications sent successfully', { patientNotification: !!patientNotification, physioNotification: !!physioNotification });
      return { patientNotification, physioNotification };
    } catch (error) {
      console.error('Error sending appointment confirmation:', error);
      throw error;
    }
  }

  static async sendAppointmentReminder(booking, hoursBeforeAppointment = 24) {
    try {
      console.log('Sending appointment reminder for booking:', {
        id: booking?._id,
        patientPhone: booking?.patientPhone,
        physioPhone: booking?.physioPhone,
        hoursBeforeAppointment
      });

      if (!booking || typeof booking !== 'object') {
        console.warn('Cannot send appointment reminder: booking is not a valid object');
        return; // Don't throw error, just return
      }

      // Helper to parse time strings (e.g., "02:00 PM" -> "14:00:00")
      const parseTimeTo24 = (s) => {
        if (!s) return '00:00:00';
        const t = String(s).trim().toUpperCase();
        const m = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
        if (!m) {
          const mm2 = t.match(/^(\d{1,2}):(\d{2})$/);
          if (mm2) return `${String(mm2[1]).padStart(2, '0')}:${mm2[2]}:00`;
          return '00:00:00';
        }
        let hh = parseInt(m[1], 10);
        const mm = m[2];
        const ampm = m[3];
        if (ampm) {
          if (ampm === 'PM' && hh !== 12) hh += 12;
          if (ampm === 'AM' && hh === 12) hh = 0;
        }
        return `${String(hh).padStart(2, '0')}:${mm}:00`;
      };

      if (!booking.patientPhone) {
        console.warn('Cannot send appointment reminder: patientPhone is missing from booking');
        // Continue with physiotherapist reminder if available
      } else {
        // Helper to parse time strings (e.g., "02:00 PM" -> "14:00:00")
        const parseTimeTo24 = (s) => {
          if (!s) return '00:00:00';
          const t = String(s).trim().toUpperCase();
          const m = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
          if (!m) {
            const mm2 = t.match(/^(\d{1,2}):(\d{2})$/);
            if (mm2) return `${String(mm2[1]).padStart(2, '0')}:${mm2[2]}:00`;
            return '00:00:00';
          }
          let hh = parseInt(m[1], 10);
          const mm = m[2];
          const ampm = m[3];
          if (ampm) {
            if (ampm === 'PM' && hh !== 12) hh += 12;
            if (ampm === 'AM' && hh === 12) hh = 0;
          }
          return `${String(hh).padStart(2, '0')}:${mm}:00`;
        };

        const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : (booking.date || null);
        const timeStrRaw = booking.timeSlot || booking.time || '';
        const time24 = parseTimeTo24(timeStrRaw);
        const appointmentDateTime = (dateStr && time24) ? new Date(`${dateStr}T${time24}`) : null;
        let scheduledFor = new Date();
        if (appointmentDateTime && !isNaN(appointmentDateTime.getTime())) {
          scheduledFor = new Date(appointmentDateTime.getTime() - (hoursBeforeAppointment * 60 * 60 * 1000));
        } else {
          console.warn('sendAppointmentReminder: Could not compute appointmentDateTime for patient. Falling back to immediate schedule.', { dateStr, timeStrRaw });
          scheduledFor = new Date();
        }

        // Reminder for patient
        await this.createNotification({
          recipientPhone: booking.patientPhone,
          recipientType: 'patient',
          type: 'appointment_reminder',
          title: 'Appointment Reminder',
          message: `Reminder: You have an appointment scheduled for ${dateStr || booking.date} at ${timeStrRaw || booking.time}.`,
          relatedId: booking._id?.toString(),
          relatedType: 'booking',
          priority: 'high',
          scheduledFor: scheduledFor,
          metadata: { bookingId: booking._id, date: dateStr || booking.date, time: timeStrRaw || booking.time, hoursBeforeAppointment }
        });
      }

      if (!booking.physioPhone) {
        console.warn('Cannot send appointment reminder: physioPhone is missing from booking');
        // Continue without physiotherapist reminder
      } else {
        const dateStrP = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : (booking.date || null);
        const timeStrRawP = booking.timeSlot || booking.time || '';
        const time24P = parseTimeTo24(timeStrRawP);
        const appointmentDateTimeP = (dateStrP && time24P) ? new Date(`${dateStrP}T${time24P}`) : null;
        let scheduledForP = new Date();
        if (appointmentDateTimeP && !isNaN(appointmentDateTimeP.getTime())) {
          scheduledForP = new Date(appointmentDateTimeP.getTime() - (hoursBeforeAppointment * 60 * 60 * 1000));
        } else {
          console.warn('sendAppointmentReminder: Could not compute appointmentDateTime for physio. Falling back to immediate schedule.', { dateStrP, timeStrRawP });
          scheduledForP = new Date();
        }

        // Reminder for physiotherapist
        await this.createNotification({
          recipientPhone: booking.physioPhone,
          recipientType: 'physiotherapist',
          type: 'appointment_reminder',
          title: 'Appointment Reminder',
          message: `Reminder: You have an appointment scheduled for ${dateStrP || booking.date} at ${timeStrRawP || booking.time}.`,
          relatedId: booking._id?.toString(),
          relatedType: 'booking',
          priority: 'high',
          scheduledFor: scheduledForP,
          metadata: { bookingId: booking._id, date: dateStrP || booking.date, time: timeStrRawP || booking.time, hoursBeforeAppointment }
        });
      }

      console.log('Appointment reminder notifications sent successfully');
    } catch (error) {
      console.error('Error sending appointment reminder:', error);
      // Don't throw error for reminders, just log it
    }
  }

  // Payment-related notifications
  static async sendPaymentConfirmation(booking) {
    try {
      console.log('[PaymentConfirmation] Sending payment confirmation for booking:', booking._id);

      if (!booking.patientPhone) {
        console.error('[PaymentConfirmation] Cannot send payment confirmation: patientPhone is missing');
        return;
      }

      let patientName = '';
      let physioName = '';
      try {
        const Pat = await Patient.findOne({ phoneNumber: booking.patientPhone });
        if (Pat) patientName = Pat.fullName || Pat.name || '';
      } catch (pErr) {
        console.warn('[PaymentConfirmation] Could not fetch patient name:', pErr.message);
      }

      try {
        const Phys = await Physiotherapist.findOne({ phoneNumber: booking.physioPhone });
        if (Phys) physioName = Phys.fullName || Phys.name || Phys.firstName || '';
      } catch (phErr) {
        console.warn('[PaymentConfirmation] Could not fetch physio name:', phErr.message);
      }

      const dateStr = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : (booking.date || '');
      const timeStr = booking.timeSlot || booking.time || '';
      const receiptId = booking.razorpayPaymentId || booking.paymentId || booking._id?.toString() || '';
      const amountValue = booking.charges || booking.totalAmount || 0;
      const amount = amountValue ? `₹${amountValue}` : 'N/A';
      const transactionDate = new Date().toLocaleString();
      const paymentMethod = booking.paymentMethod || 'online';
      
      console.log('[PaymentConfirmation] Metadata:', { patientName, receiptId, amount, transactionDate, paymentMethod });
      
      const notificationResult = await this.createNotification({
        recipientPhone: booking.patientPhone,
        recipientType: 'patient',
        type: 'payment_received',
        title: 'Payment Confirmed',
        message: `Your payment of ${amount} has been successfully processed for appointment on ${dateStr} at ${timeStr}.`,
        relatedId: booking._id.toString(),
        relatedType: 'payment',
        priority: 'high',
        metadata: { 
          amount, 
          receiptId, 
          paymentId: booking.razorpayPaymentId,
          patientName, 
          physioName, 
          transactionDate, 
          paymentMethod,
          bookingId: booking._id 
        },
        channels: { push: true, sms: true }
      });

      console.log('[PaymentConfirmation] Notification created:', notificationResult?._id);

      if (booking.physioPhone) {
        try {
          await this.createNotification({
            recipientPhone: booking.physioPhone,
            recipientType: 'physiotherapist',
            type: 'payment_received',
            title: 'Payment Received',
            message: `Payment of ${amount} received for appointment on ${dateStr} at ${timeStr}.`,
            relatedId: booking._id.toString(),
            relatedType: 'payment',
            priority: 'high',
            metadata: { amount, paymentId: booking.razorpayPaymentId, patientName, physioName, bookingId: booking._id },
            channels: { push: true, sms: false }
          });
        } catch (physioNotifErr) {
          console.warn('[PaymentConfirmation] Could not send physio notification:', physioNotifErr.message);
        }
      } else {
        console.warn('[PaymentConfirmation] Cannot send physiotherapist payment notification: physioPhone is missing');
      }

      console.log('[PaymentConfirmation] Payment confirmation notifications sent successfully');
    } catch (error) {
      console.error('[PaymentConfirmation] Error sending payment confirmation:', error.message || error);
    }
  }

  static async sendPaymentReminder(booking) {
    try {
      console.log('Sending payment reminder for booking:', booking._id);

      if (!booking.patientPhone) {
        console.error('Cannot send payment reminder: patientPhone is missing');
        return;
      }

      if (booking.paymentStatus === 'pending' && booking.paymentMethod === 'cash') {
        const dateStrPR = booking.bookingDate ? (booking.bookingDate instanceof Date ? booking.bookingDate.toISOString().split('T')[0] : String(booking.bookingDate)) : (booking.date || '');
        const timeStrPR = booking.timeSlot || booking.time || '';
        await this.createNotification({
          recipientPhone: booking.patientPhone,
          recipientType: 'patient',
          type: 'payment_reminder',
          title: 'Payment Pending',
          message: `Please ensure you have ₹${booking.charges || booking.totalAmount || 'N/A'} cash ready for your appointment on ${dateStrPR} at ${timeStrPR}.`,
          relatedId: booking._id.toString(),
          relatedType: 'payment',
          priority: 'medium',
          metadata: { amount: booking.charges, date: booking.date }
        });

        console.log('Payment reminder sent successfully');
      }
    } catch (error) {
      console.error('Error sending payment reminder:', error);
    }
  }

  // Chat notifications
  static async sendChatNotification(senderPhone, recipientPhone, message, chatId) {
    try {
      await this.createNotification({
        recipientPhone,
        recipientType: 'patient', // This should be determined based on user type
        type: 'chat_message',
        title: 'New Message',
        message: message.length > 50 ? message.substring(0, 47) + '...' : message,
        relatedId: chatId,
        relatedType: 'chat',
        priority: 'medium',
        metadata: { senderPhone, fullMessage: message }
      });
    } catch (error) {
      console.error('Error sending chat notification:', error);
    }
  }

  // Process scheduled notifications
  static async processScheduledNotifications() {
    try {
      const now = new Date();
      const scheduledNotifications = await Notification.find({
        scheduledFor: { $lte: now },
        sent: false,
      });

      for (const notification of scheduledNotifications) {
        // Mark as sent
        notification.sent = true;
        notification.sentAt = now;
        await notification.save();

        console.log(`Processed scheduled notification: ${notification.title} for ${notification.recipientPhone}`);
      }

      return scheduledNotifications.length;
    } catch (error) {
      console.error('Error processing scheduled notifications:', error);
      return 0;
    }
  }

  // Delete old notifications (cleanup)
  static async cleanupOldNotifications(daysOld = 30) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const result = await Notification.deleteMany({
        createdAt: { $lt: cutoffDate },
        isRead: true,
      });

      console.log(`Cleaned up ${result.deletedCount} old notifications`);
      return result.deletedCount;
    } catch (error) {
      console.error('Error cleaning up notifications:', error);
      return 0;
    }
  }
}

module.exports = NotificationService;
