// backend/controllers/case.controller.js
const { body, param, validationResult } = require('express-validator');
const caseSvc = require('../services/case.service');
const { pool } = require('../config/db');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const logger = require('../utils/logger');

// ============================================================
// LISTAR CASOS DEL USUARIO AUTENTICADO (con scope filter)
// ============================================================
async function listMine(req, res, next) {
  try {
    const data = await caseSvc.listCases(req.scope);
    res.json({ success: true, cases: data });
  } catch (err) {
    next(err);
  }
}

// ============================================================
// DETALLE DE UN CASO (con updates y documentos)
// ============================================================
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
    if (!rows.length) {
      return res.status(404).json({ error: 'No encontrado' });
    }

    // Updates: el cliente NO ve los internos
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
  } catch (err) {
    next(err);
  }
}

// ============================================================
// VALIDADORES PARA CREAR CASO
// ============================================================
const createValidators = [
  body('title').isString().isLength({ min: 4, max: 200 }),
  body('description').optional().isString().isLength({ max: 5000 }),
  body('case_type').isIn([
    'CITACION_CICPC',
    'CITACION_FISCALIA',
    'BLOQUEO_BANCARIO',
    'P2P_OTC_DISPUTA',
    'BLINDAJE_CONTRACTUAL',
    'ASESORIA_EXPRESS',
    'OTRO'
  ]),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical'])
];

// ============================================================
// CREAR CASO (usuario autenticado)
// ============================================================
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
  } catch (err) {
    next(err);
  }
}

// ============================================================
// AGREGAR UPDATE / ACTUACIÓN AL CASO
// ============================================================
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
  } catch (err) {
    next(err);
  }
}

// ============================================================
// 🌐 INTAKE PÚBLICO (SOS) — SIN AUTENTICACIÓN
// Formulario de emergencia del landing
// ============================================================
async function publicIntake(req, res, next) {
  try {
    const {
      guest_name,
      guest_email,
      guest_phone,
      case_type,
      description,
      source
    } = req.body;

    // ----- Validación básica -----
    if (!guest_name || !guest_email || !description) {
      return res.status(400).json({
        error: 'Nombre, email y descripción son requeridos'
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(guest_email)) {
      return res.status(400).json({ error: 'Email inválido' });
    }

    if (description.length < 10) {
      return res.status(400).json({
        error: 'La descripción debe tener al menos 10 caracteres'
      });
    }

    // Validar tipo de caso contra valores permitidos
    const ALLOWED_TYPES = [
      'CITACION_CICPC',
      'CITACION_FISCALIA',
      'BLOQUEO_BANCARIO',
      'P2P_OTC_DISPUTA',
      'BLINDAJE_CONTRACTUAL',
      'ASESORIA_EXPRESS',
      'OTRO'
    ];
    const finalType = ALLOWED_TYPES.includes(case_type) ? case_type : 'OTRO';

    // ----- Buscar o crear cliente -----
    const [existing] = await pool.execute(
      `SELECT id, is_active FROM users WHERE email = ? LIMIT 1`,
      [guest_email]
    );

    let clientId;

    if (existing.length) {
      clientId = existing[0].id;

      // Actualizar teléfono si no lo tenía
      if (guest_phone) {
        await pool.execute(
          `UPDATE users SET phone = COALESCE(phone, ?) WHERE id = ?`,
          [guest_phone, clientId]
        );
      }
    } else {
      // Crear usuario "cliente" inactivo (se activa tras verificación)
      const tempPass = crypto.randomBytes(16).toString('hex');
      const hash = await bcrypt.hash(tempPass, 10);

      const [newUser] = await pool.execute(
        `INSERT INTO users
          (email, password_hash, full_name, phone, role, is_active)
         VALUES (?,?,?,?, 'client', 0)`,
        [guest_email, hash, guest_name, guest_phone || null]
      );
      clientId = newUser.insertId;
    }

    // ----- Generar código de caso -----
    const year = new Date().getFullYear();
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS c FROM cases WHERE YEAR(created_at) = ?`,
      [year]
    );
    const caseCode = `CRIP-${year}-${(countRows[0].c + 1)
      .toString()
      .padStart(4, '0')}`;

    // ----- Crear caso con prioridad crítica -----
    const fullDescription = [
      description,
      '',
      '---',
      `Origen: ${source || 'landing_sos'}`,
      `Teléfono: ${guest_phone || 'no proporcionado'}`,
      `Email: ${guest_email}`,
      `Reportado: ${new Date().toISOString()}`
    ].join('\n');

    const [caseResult] = await pool.execute(
      `INSERT INTO cases
        (case_code, client_id, title, description, case_type, priority, status)
       VALUES (?,?,?,?,?,?, 'EN_REVISION')`,
      [
        caseCode,
        clientId,
        `🚨 REPORTE URGENTE: ${finalType}`,
        fullDescription,
        finalType,
        'critical'
      ]
    );

    // ----- Registrar actuación inicial -----
    await pool.execute(
      `INSERT INTO case_updates
        (case_id, author_id, update_type, content, is_internal)
       VALUES (?,?,?,?,1)`,
      [
        caseResult.insertId,
        clientId,
        'NOTA',
        `Caso ingresado vía formulario público. Pendiente contacto inicial.`,
        1
      ]
    );

    // ----- Log de auditoría -----
    logger.warn(
      {
        caseId: caseResult.insertId,
        caseCode,
        guestEmail: guest_email,
        caseType: finalType,
        ip: req.ip
      },
      '🚨 Nuevo caso público reportado (SOS landing)'
    );

    // ----- Respuesta -----
    res.status(201).json({
      success: true,
      case_id: caseResult.insertId,
      case_code: caseCode,
      message:
        'Caso reportado. Un abogado te contactará en menos de 2 horas.'
    });
  } catch (err) {
    logger.error({ err: err.message }, 'publicIntake error');
    next(err);
  }
}

// ============================================================
// EXPORTS
// ============================================================
module.exports = {
  listMine,
  detail,
  create,
  addUpdate,
  publicIntake,
  createValidators
};
