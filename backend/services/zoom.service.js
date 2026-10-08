// backend/services/zoom.service.js
const { zoomClient } = require('../config/zoom');
const logger = require('../utils/logger');

/**
 * Crea una reunión de Zoom programada.
 * @param {Object} opts
 * @param {string} opts.topic
 * @param {string} opts.startTime   ISO 8601 UTC ("2025-01-20T15:00:00Z")
 * @param {number} opts.durationMin
 * @param {string} [opts.agenda]
 * @param {string} [opts.timezone]  Ej: "America/Caracas"
 */
async function createZoomMeeting({
  topic, startTime, durationMin = 60, agenda = '', timezone = 'America/Caracas'
}) {
  const userId = process.env.ZOOM_USER_ID || 'me';

  try {
    const { data } = await zoomClient.post(`/users/${userId}/meetings`, {
      topic,
      type: 2,                        // Scheduled meeting
      start_time: startTime,
      duration: durationMin,
      timezone,
      agenda,
      settings: {
        host_video: true,
        participant_video: true,
        join_before_host: true,
        waiting_room: true,           // 🔒 Seguridad: sala de espera
        mute_upon_entry: true,
        approval_type: 2,             // No requiere registro
        audio: 'both',
        auto_recording: 'none',       // 🔒 Confidencialidad: no grabar
        meeting_authentication: false,
        encryption_type: 'enhanced_encryption', // E2EE
        watermark: false,
        use_pmi: false
      }
    });

    return {
      id: String(data.id),
      uuid: data.uuid,
      topic: data.topic,
      start_time: data.start_time,
      duration: data.duration,
      join_url: data.join_url,
      password: data.password,
      host_email: data.host_email
    };
  } catch (err) {
    logger.error({ err: err.response?.data || err.message },
      'Zoom createMeeting failed');
    throw Object.assign(new Error('No se pudo crear la reunión Zoom'),
      { status: 502 });
  }
}

async function deleteZoomMeeting(meetingId) {
  try {
    await zoomClient.delete(`/meetings/${meetingId}`);
    return { deleted: true };
  } catch (err) {
    logger.warn({ meetingId, err: err.message }, 'Zoom delete failed');
    return { deleted: false };
  }
}

async function updateZoomMeeting(meetingId, patch) {
  const { data } = await zoomClient.patch(`/meetings/${meetingId}`, patch);
  return data;
}

module.exports = { createZoomMeeting, deleteZoomMeeting, updateZoomMeeting };