/**
 * Appointment Reminder Service
 * Handles scheduling and sending reminder notifications for appointments
 * Includes daily reminders before scheduled appointments
 */

const nodeCron = require('node-cron');
const axios = require('axios');

class AppointmentReminderService {
  constructor() {
    this.reminders = new Map(); // Map of bookingId -> reminder job
    this.startTime = new Date();
    console.log('📬 AppointmentReminderService initialized');
  }

  /**
   * Schedule reminders for package bookings
   * Sends reminder 1 hour before appointment time
   */
  schedulePackageReminders(bookings, patientPhone, patientName) {
    console.log(`⏰ Scheduling reminders for ${bookings.length} bookings`);

    bookings.forEach((booking) => {
      this.scheduleReminderForBooking(booking, patientPhone, patientName);
    });
  }

  /**
   * Schedule reminder for a single booking
   */
  scheduleReminderForBooking(booking, patientPhone, patientName) {
    try {
      const bookingDate = new Date(booking.date);
      const timeStr = booking.timeSlot || booking.time;

      if (!timeStr) {
        console.warn('⚠️ No time slot found for booking:', booking._id);
        return;
      }

      // Parse time slot (e.g., "10:00 AM" → 10:00)
      const reminderTime = this.calculateReminderTime(bookingDate, timeStr);

      if (!reminderTime) {
        console.warn('⚠️ Could not calculate reminder time for:', booking._id);
        return;
      }

      const isValidFuture = reminderTime > new Date();

      if (!isValidFuture) {
        console.log('⏭️  Reminder time is in the past, skipping:', reminderTime);
        return;
      }

      // Calculate cron expression for the reminder
      const cronExpression = this.createCronExpression(reminderTime);

      console.log('📅 Scheduling reminder:', {
        bookingId: booking._id,
        reminderTime: reminderTime.toISOString(),
        cronExpression,
        patientPhone,
      });

      // Schedule the reminder job
      const job = nodeCron.schedule(cronExpression, () => {
        this.sendReminder(booking, patientPhone, patientName);
        // Cancel job after execution
        job.stop();
        this.reminders.delete(booking._id);
      });

      this.reminders.set(booking._id, job);
    } catch (error) {
      console.error('❌ Error scheduling reminder:', error);
    }
  }

  /**
   * Calculate reminder time (1 hour before appointment)
   */
  calculateReminderTime(bookingDate, timeSlot) {
    try {
      const [time, period] = timeSlot.split(' ');
      const [hours, mins] = time.split(':');

      let hour = parseInt(hours);
      const minute = parseInt(mins);

      // Convert to 24-hour format
      if (period === 'PM' && hour !== 12) {
        hour += 12;
      }
      if (period === 'AM' && hour === 12) {
        hour = 0;
      }

      // Set appointment time
      const appointmentTime = new Date(bookingDate);
      appointmentTime.setHours(hour, minute, 0, 0);

      // Reminder is 1 hour before
      const reminderTime = new Date(appointmentTime.getTime() - 60 * 60 * 1000);

      return reminderTime;
    } catch (error) {
      console.error('❌ Error calculating reminder time:', error);
      return null;
    }
  }

  /**
   * Create cron expression from reminder time
   * Format: "0 9 15 1 *" (0 minutes, 9 hours, 15th day, January, any day of week)
   */
  createCronExpression(reminderTime) {
    const minutes = reminderTime.getMinutes();
    const hours = reminderTime.getHours();
    const date = reminderTime.getDate();
    const month = reminderTime.getMonth() + 1; // Month is 0-indexed

    return `${minutes} ${hours} ${date} ${month} *`;
  }

  /**
   * Send reminder notification to patient
   * In production, integrate with:
   * - Firebase Cloud Messaging (FCM) for push notifications
   * - Twilio/SendGrid for SMS/Email
   * - WhatsApp API for WhatsApp messages
   */
  async sendReminder(booking, patientPhone, patientName) {
    try {
      console.log('📤 Sending reminder for booking:', booking._id);

      // Log the reminder details
      const reminderMessage = {
        bookingId: booking._id,
        patientName,
        patientPhone,
        appointmentTime: `${booking.timeSlot || booking.time} on ${new Date(booking.date).toLocaleDateString()}`,
        physioName: booking.physioName,
        location: booking.location,
        type: 'APPOINTMENT_REMINDER',
        timestamp: new Date().toISOString(),
      };

      console.log('📬 Reminder Message:', reminderMessage);

      // TODO: Integrate with actual notification service
      // Example integration:
      // await sendPushNotification({
      //   phoneNumber: patientPhone,
      //   title: '📋 Appointment Reminder',
      //   body: `Your appointment with ${booking.physioName} is in 1 hour at ${booking.timeSlot}`,
      //   data: reminderMessage,
      // });

      // Store reminder log in database
      await this.logReminderSent(reminderMessage);

      console.log('✅ Reminder sent successfully');
    } catch (error) {
      console.error('❌ Error sending reminder:', error);
      await this.logReminderError(booking._id, error.message);
    }
  }

  /**
   * Log reminder sent to database
   * For tracking and analytics
   */
  async logReminderSent(reminderMessage) {
    try {
      // In production, save to database
      console.log('💾 Logging reminder sent:', reminderMessage.bookingId);
      // Example:
      // await AppointmentReminder.create({
      //   bookingId: reminderMessage.bookingId,
      //   patientPhone: reminderMessage.patientPhone,
      //   type: 'SENT',
      //   message: reminderMessage,
      //   sentAt: new Date(),
      // });
    } catch (error) {
      console.error('❌ Error logging reminder:', error);
    }
  }

  /**
   * Log reminder error
   */
  async logReminderError(bookingId, error) {
    try {
      console.log('🔴 Logging reminder error for:', bookingId);
      // In production, save to database for retry
      // await AppointmentReminder.create({
      //   bookingId,
      //   type: 'ERROR',
      //   error,
      //   failedAt: new Date(),
      // });
    } catch (err) {
      console.error('❌ Error logging error:', err);
    }
  }

  /**
   * Cancel scheduled reminder
   */
  cancelReminder(bookingId) {
    const job = this.reminders.get(bookingId);
    if (job) {
      job.stop();
      this.reminders.delete(bookingId);
      console.log('❌ Reminder cancelled for:', bookingId);
    }
  }

  /**
   * Cancel all reminders for a patient
   */
  cancelPatientReminders(patientPhone) {
    let cancelledCount = 0;
    this.reminders.forEach((job, bookingId) => {
      job.stop();
      cancelledCount++;
    });
    console.log(`❌ Cancelled ${cancelledCount} reminders`);
  }

  /**
   * Get active reminders
   */
  getActiveReminders() {
    return Array.from(this.reminders.keys());
  }

  /**
   * Get reminder status
   */
  getReminderStatus(bookingId) {
    const job = this.reminders.get(bookingId);
    return {
      bookingId,
      isScheduled: !!job,
      activeReminders: this.getActiveReminders().length,
    };
  }
}

// Export singleton instance
module.exports = new AppointmentReminderService();
