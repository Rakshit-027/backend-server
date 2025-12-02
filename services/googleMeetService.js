const { google } = require('googleapis');

/**
 * Create a Google Calendar event with a Meet link using service account credentials
 * Requires the following env vars:
 * - GOOGLE_SERVICE_ACCOUNT_JSON (base64 or raw JSON string) OR GOOGLE_SERVICE_ACCOUNT_FILE
 * - GOOGLE_CALENDAR_ID (calendar id to create events in) - optional, default 'primary'
 *
 * Returns: { hangoutLink, htmlLink, eventId }
 */

const parseServiceAccount = () => {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const envVal = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    // Try parse raw JSON first
    try {
      const json = JSON.parse(envVal);
      console.log('[googleMeetService] Using GOOGLE_SERVICE_ACCOUNT_JSON (raw JSON)');
      return json;
    } catch (e) {
      // Try base64 decode then parse
      try {
        const decoded = Buffer.from(envVal, 'base64').toString('utf8');
        const json = JSON.parse(decoded);
        console.log('[googleMeetService] Using GOOGLE_SERVICE_ACCOUNT_JSON (base64 decoded)');
        return json;
      } catch (e2) {
        console.error('[googleMeetService] Failed to parse GOOGLE_SERVICE_ACCOUNT_JSON (raw or base64)');
        throw e2;
      }
    }
  }

  if (process.env.GOOGLE_SERVICE_ACCOUNT_FILE) {
    try {
      const fs = require('fs');
      const filePath = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
      const content = fs.readFileSync(filePath);
      console.log('[googleMeetService] Using GOOGLE_SERVICE_ACCOUNT_FILE:', filePath);
      return JSON.parse(content.toString());
    } catch (e) {
      console.error('[googleMeetService] Failed to read GOOGLE_SERVICE_ACCOUNT_FILE');
      throw e;
    }
  }

  return null;
};

const createMeetEvent = async ({ summary, description, startTime, endTime, attendeesEmails = [], requestId = null }) => {
  const serviceAccount = parseServiceAccount();
  if (!serviceAccount) {
    throw new Error('Google service account credentials not found in env');
  }

  const calendarId = process.env.GOOGLE_CALENDAR_ID || 'primary';
  const jwtClient = new google.auth.JWT(
    serviceAccount.client_email,
    null,
    serviceAccount.private_key,
    ['https://www.googleapis.com/auth/calendar']
  );

  const calendar = google.calendar({ version: 'v3', auth: jwtClient });

  const eventResource = {
    summary: summary || 'PhysioPhy Online Consultation',
    description: description || 'Online Consultation scheduled via PhysioPhy',
    start: {
      dateTime: new Date(startTime).toISOString(),
      timeZone: 'UTC',
    },
    end: {
      dateTime: new Date(endTime).toISOString(),
      timeZone: 'UTC',
    },
    attendees: (attendeesEmails || []).filter(Boolean).map(email => ({ email })),
    conferenceData: {
      createRequest: {
        requestId: requestId || 'physiophy-' + Date.now().toString(),
        conferenceSolutionKey: { type: 'hangoutsMeet' }
      }
    }
  };

  try {
    // Make API call with conferenceDataVersion
    const response = await calendar.events.insert({
      calendarId,
      requestBody: eventResource,
      conferenceDataVersion: 1,
    });
    const event = response.data;
    console.log('[googleMeetService] Google Calendar event created:', event.id);
    return {
      hangoutLink: event.hangoutLink || (event.conferenceData && event.conferenceData.entryPoints && event.conferenceData.entryPoints[0] && event.conferenceData.entryPoints[0].uri) || null,
      htmlLink: event.htmlLink || null,
      eventId: event.id
    };
  } catch (err) {
    console.error('[googleMeetService] Error creating Google Meet event:', err.message || err);
    if (err.errors) console.error(err.errors);
    throw err;
  }
};

module.exports = {
  createMeetEvent,
};
