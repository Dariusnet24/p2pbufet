// backend/controllers/document.controller.js
const { uploadDocumentToImgBB, deleteDocument } = require('../services/imgbb.service');
const { pool } = require('../config/db');
const logger = require('../utils/logger');

async function upload(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se recibió archivo' });
    }

    const { case_id, appointment_id, doc_type } = req.body;

    if (case_id) {
      const [rows] = await pool.execute(
        `SELECT id FROM cases
          WHERE id = ?
            AND (client_id = ? OR lawyer_id = ? OR ? = 'admin')`,
        [case_id, req.user.id, req.user.id, req.user.role]
      );
      if (!rows.length) {
        return res.status(403).json({ error: 'Sin acceso a este expediente' });
      }
    }

    const result = await uploadDocumentToImgBB({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      uploadedBy: req.user.id,
      caseId: case_id || null,
      appointmentId: appointment_id || null,
      docType: doc_type || 'OTRO'
    });

    res.status(201).json({ success: true, document: result });
  } catch (err) {
    logger.error({ err: err.message }, 'document.upload');
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const result = await deleteDocument(
      Number(req.params.id), req.user.id, req.user.role
    );
    res.json(result);
  } catch (err) { next(err); }
}

module.exports = { upload, remove };