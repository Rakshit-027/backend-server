const { Expo } = require('expo-server-sdk');

class BackendPushNotificationService {
  constructor() {
    this.expo = new Expo();
  }

  // Send push notification to a single user
  async sendPushNotification(pushToken, title, body, data = {}) {
    if (!Expo.isExpoPushToken(pushToken)) {
      console.error(`Push token ${pushToken} is not a valid Expo push token`);
      return { success: false, error: 'Invalid push token' };
    }

    const message = {
      to: pushToken,
      sound: 'default',
      title,
      body,
      data,
      priority: 'high',
      channelId: 'default',
    };

    try {
      const chunks = this.expo.chunkPushNotifications([message]);
      const tickets = [];

      for (let chunk of chunks) {
        const ticketChunk = await this.expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      }

      console.log('Push notification sent successfully:', tickets);
      return { success: true, tickets };
    } catch (error) {
      console.error('Error sending push notification:', error);
      return { success: false, error: error.message };
    }
  }

  // Send push notifications to multiple users
  async sendBulkPushNotifications(notifications) {
    const messages = [];

    for (const notification of notifications) {
      const { pushToken, title, body, data = {} } = notification;
      
      if (Expo.isExpoPushToken(pushToken)) {
        messages.push({
          to: pushToken,
          sound: 'default',
          title,
          body,
          data,
          priority: 'high',
          channelId: 'default',
        });
      } else {
        console.warn(`Invalid push token: ${pushToken}`);
      }
    }

    if (messages.length === 0) {
      return { success: false, error: 'No valid push tokens provided' };
    }

    try {
      const chunks = this.expo.chunkPushNotifications(messages);
      const tickets = [];

      for (let chunk of chunks) {
        const ticketChunk = await this.expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      }

      console.log('Bulk push notifications sent successfully:', tickets.length);
      return { success: true, tickets };
    } catch (error) {
      console.error('Error sending bulk push notifications:', error);
      return { success: false, error: error.message };
    }
  }

  // Send appointment notification
  async sendAppointmentNotification(userPhone, userType, pushToken, notificationType, appointmentDetails) {
    let title, body, data;

    switch (notificationType) {
      case 'appointment_confirmed':
        title = '✅ Appointment Confirmed';
        body = `Your appointment on ${appointmentDetails.date} at ${appointmentDetails.time} has been confirmed.`;
        data = { screen: 'PatientDashboard', view: 'appointments', type: 'appointment' };
        break;
      
      case 'appointment_reminder':
        title = '⏰ Appointment Reminder';
        body = `You have an appointment tomorrow at ${appointmentDetails.time}. Don't forget!`;
        data = { screen: 'PatientDashboard', view: 'appointments', type: 'reminder' };
        break;
      
      case 'new_appointment':
        title = '📅 New Appointment Booked';
        body = `A new appointment has been booked for ${appointmentDetails.date} at ${appointmentDetails.time}.`;
        data = { screen: userType === 'patient' ? 'PatientDashboard' : 'PhysioDashboard', view: 'appointments', type: 'new' };
        break;
      
      default:
        title = '📋 Appointment Update';
        body = 'You have an appointment update.';
        data = { screen: 'PatientDashboard', view: 'appointments', type: 'general' };
    }

    return await this.sendPushNotification(pushToken, title, body, data);
  }

  // Send payment notification
  async sendPaymentNotification(pushToken, notificationType, paymentDetails) {
    let title, body, data;

    switch (notificationType) {
      case 'payment_received':
        title = '💰 Payment Received';
        body = `Payment of ₹${paymentDetails.amount} has been received for your appointment.`;
        data = { screen: 'PaymentHistory', type: 'payment_received' };
        break;
      
      case 'payment_reminder':
        title = '💳 Payment Reminder';
        body = `Please complete payment of ₹${paymentDetails.amount} for your upcoming appointment.`;
        data = { screen: 'PaymentHistory', type: 'payment_reminder' };
        break;
      
      default:
        title = '💳 Payment Update';
        body = 'You have a payment update.';
        data = { screen: 'PaymentHistory', type: 'general' };
    }

    return await this.sendPushNotification(pushToken, title, body, data);
  }

  // Send chat notification
  async sendChatNotification(pushToken, senderName, message) {
    const title = `💬 New message from ${senderName}`;
    const body = message.length > 50 ? `${message.substring(0, 50)}...` : message;
    const data = { screen: 'ChatScreen', type: 'chat', sender: senderName };

    return await this.sendPushNotification(pushToken, title, body, data);
  }
}

module.exports = new BackendPushNotificationService();
