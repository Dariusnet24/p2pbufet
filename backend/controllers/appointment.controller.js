// backend/controllers/appointment.controller.js
const { pool } = require('../config/db');
const { createZoomMeeting } = require('../services/zoom.service');
const logger = require('../utils/logger');

// Listar citas
async function listMine(req, res, next) {
  try {
    const sql = `
      SELECT a.*, c.case_code, c.title AS case_title,
             cl.full_name AS client_name, lw.full_name AS lawyer_name
        FROM appointments a
        LEFT JOIN cases c ON c.id = a.case_id
        JOIN users cl ON cl.id = a.client_id
        LEFT JOIN users lw ON lw.id = a.lawyer_id
       WHERE ${req.scope.clause}
       ORDER BY a.scheduled_at ASC`;
    const [rows] = await pool.execute(sql, req.scope.params);
    res.json({ success: true, appointments: rows });
  } catch (err) { next(err); }
}

// Crear cita de Zoom (NUEVO)
async function createZoomAppointment(req, res, next) {
  try {
    const { case_id, title, scheduled_at, duration_min, notes } = req.body;
    // Si es abogado, se asigna a sí mismo. Si es admin, usa el lawyer_id enviado o null.
    const lawyer_id = req.user.role === 'lawyer' ? req.user.id : (req.body.lawyer_id || null);
    const client_id = req.body.client_id; 

    if (!case_id || !title || !scheduled_at || !client_id) {
      return res.status(400).json({ error: 'Faltan datos obligatorios' });
    }

    // 1. Crear la reunión en Zoom
    const zoomData = await createZoomMeeting({
      topic: title,
      startTime: new Date(scheduled_at).toISOString(),
      durationMin: duration_min || 60,
      agenda: notes || ''
    });

    // 2. Guardar en la base de datos
    const [r] = await pool.execute(
      `INSERT INTO appointments
        (case_id, client_id, lawyer_id, appointment_type, title,
         zoom_url, zoom_meeting_id, zoom_password, scheduled_at, duration_min, notes)
       VALUES (?,?,?, 'ZOOM', ?, ?, ?, ?, ?, ?, ?)`,
      [
        case_id, client_id, lawyer_id, title,
        zoomData.join_url, zoomData.id, zoomData.password,
        new Date(scheduled_at), duration_min || 60, notes || null
      ]
    );

    // 3. Registrar en bitácora del caso
    await pool.execute(
      `INSERT INTO case_updates (case_id, author_id, update_type, content, is_internal)
       VALUES (?,?,?,?,0)`,
      [case_id, req.user.id, 'REUNION', `Cita de Zoom programada para el ${new Date(scheduled_at).toLocaleString('es-VE')}`, 0]
    );

    res.status(201).json({ success: true, id: r.insertId, zoom: zoomData });
  } catch (err) {
    logger.error({ err: err.message }, 'Error creando cita Zoom');
    next(err);
  }
}

module.exports = { listMine, createZoomAppointment };
