// backend/controllers/case.controller.js
const { body, param, validationResult } = require('express-validator');
const caseSvc = require('../services/case.service');
const { pool } = require('../config/db');

async function listMine(req, res, next) {
  try {
    const data = await caseSvc.listCases(req.scope);
    res.json({ success: true, cases: data });
  } catch (err) { next(err); }
}

async function detail(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT c.*, cl.full_name AS client_name, lw.full_name AS lawyer_name
         FROM cases c
         JOIN users cl ON cl.id = c.client_id
         LEFT JOIN users lw ON lw.id = c.lawyer_id
        WHERE c.id = ? LIMIT 1`,
      [req.case.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });

    // Updates: cliente NO ve los internos
    const showInternal = ['lawyer', 'admin'].includes(req.user.role);
    const [updates] = await pool.execute(
      `SELECT * FROM case_updates
        WHERE case_id = ?
          ${showInternal ? '' : 'AND is_internal = 0'}
        ORDER BY created_at DESC`,
      [req.case.id]
    );

    // Documentos visibles al cliente
    const showDocs = ['lawyer', 'admin'].includes(req.user.role)
      ? ''
      : 'AND d.is_visible_to_client = 1';
    const [docs] = await pool.execute(
      `SELECT d.id, d.doc_type, d.original_name, d.mime_type, d.imgbb_url,
              d.imgbb_display_url, d.imgbb_thumb_url, d.created_at
         FROM documents d
        WHERE d.case_id = ? ${showDocs}
        ORDER BY d.created_at DESC`,
      [req.case.id]
    );

    res.json({
      success: true,
      case: rows[0],
      updates,
      documents: docs
    });
  } catch (err) { next(err); }
}

const createValidators = [
  body('title').isString().isLength({ min: 4, max: 200 }),
  body('description').optional().isString().isLength({ max: 5000 }),
  body('case_type').isIn([
    'CITACION_CICPC', 'CITACION_FISCALIA', 'BLOQUEO_BANCARIO',
    'P2P_OTC_DISPUTA', 'BLINDAJE_CONTRACTUAL', 'ASESORIA_EXPRESS', 'OTRO'
  ]),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical'])
];

async function create(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const result = await caseSvc.createCase({
      clientId: req.user.role === 'client' ? req.user.id : req.body.client_id,
      title: req.body.title,
      description: req.body.description,
      caseType: req.body.case_type,
      priority: req.body.priority || 'medium',
      lawyerId: req.body.lawyer_id || null
    });

    res.status(201).json({ success: true, case: result });
  } catch (err) { next(err); }
}

async function addUpdate(req, res, next) {
  try {
    const { update_type, content, is_internal } = req.body;
    if (!content || content.length < 2) {
      return res.status(400).json({ error: 'Contenido requerido' });
    }
    const result = await caseSvc.addCaseUpdate({
      caseId: req.case.id,
      authorId: req.user.id,
      updateType: update_type,
      content,
      isInternal: req.user.role === 'client' ? false : !!is_internal
    });
    res.status(201).json({ success: true, update: result });
  } catch (err) { next(err); }
}

module.exports = {
  listMine, detail, create, addUpdate, createValidators
};