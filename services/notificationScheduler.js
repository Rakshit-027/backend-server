const cron = require('node-cron');
const NotificationService = require('./notificationService');

class NotificationScheduler {
  constructor() {
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) {
      console.log('Notification scheduler is already running');
      return;
    }

    // Run every hour to check for scheduled notifications
    this.task = cron.schedule('0 * * * *', async () => {
      console.log('Processing scheduled notifications...');
      try {
        await NotificationService.processScheduledNotifications();
      } catch (error) {
        console.error('Error processing scheduled notifications:', error);
      }
    });

    this.isRunning = true;
    console.log('Notification scheduler started');
  }

  stop() {
    if (this.task) {
      this.task.stop();
      this.isRunning = false;
      console.log('Notification scheduler stopped');
    }
  }

  // Method to manually trigger notification processing (for testing)
  async processNow() {
    console.log('Manually processing scheduled notifications...');
    try {
      await NotificationService.processScheduledNotifications();
    } catch (error) {
      console.error('Error processing scheduled notifications:', error);
    }
  }
}

module.exports = new NotificationScheduler();
