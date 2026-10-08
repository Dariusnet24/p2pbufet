// backend/services/case.service.js
const { pool } = require('../config/db');

async function generateCaseCode() {
  const year = new Date().getFullYear();
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS c FROM cases WHERE YEAR(created_at) = ?`,
    [year]
  );
  const n = (rows[0].c + 1).toString().padStart(4, '0');
  return `CRIP-${year}-${n}`;
}

async function createCase({
  clientId, title, description, caseType, priority = 'medium'
}) {
  const caseCode = await generateCaseCode();
  const [r] = await pool.execute(
    `INSERT INTO cases
      (case_code, client_id, title, description, case_type, priority, status)
     VALUES (?,?,?,?,?,?, 'PENDIENTE_ASIGNACION')`,
    [caseCode, clientId, title, description || null, caseType, priority]
  );
  return { id: r.insertId, case_code: caseCode };
}

/**
 * Listado con scope. El scope viene del middleware caseAccess.
 */
async function listCases(scope) {
  const sql = `
    SELECT c.id, c.case_code, c.title, c.case_type, c.priority, c.status,
           c.opened_at, c.updated_at,
           cl.full_name AS client_name, cl.email AS client_email,
           (SELECT COUNT(*) FROM case_lawyer_access cla
             WHERE cla.case_id = c.id AND cla.is_active = 1) AS lawyers_count
      FROM cases c
      JOIN users cl ON cl.id = c.client_id
     WHERE ${scope.clause}
     ORDER BY 
       FIELD(c.status,'PENDIENTE_ASIGNACION','EN_REVISION','ASIGNADO',
             'EN_PROGRESO','ESPERANDO_CLIENTE','CONCLUIDO','ARCHIVADO'),
       FIELD(c.priority,'critical','high','medium','low'),
       c.updated_at DESC`;
  const [rows] = await pool.execute(sql, scope.params);
  return rows;
}

async function listAppointments(scope) {
  const sql = `
    SELECT a.*, c.case_code, c.title AS case_title,
           cl.full_name AS client_name, lw.full_name AS lawyer_name
      FROM appointments a
      LEFT JOIN cases c ON c.id = a.case_id
      JOIN users cl ON cl.id = a.client_id
      LEFT JOIN users lw ON lw.id = a.lawyer_id
     WHERE ${scope.clause}
     ORDER BY a.scheduled_at ASC`;
  const [rows] = await pool.execute(sql, scope.params);
  return rows;
}

async function addCaseUpdate({ caseId, authorId, updateType, content, isInternal }) {
  const [r] = await pool.execute(
    `INSERT INTO case_updates
      (case_id, author_id, update_type, content, is_internal)
     VALUES (?,?,?,?,?)`,
    [caseId, authorId, updateType || 'NOTA', content, isInternal ? 1 : 0]
  );
  return { id: r.insertId };
}

/**
 * Asigna un abogado a un caso (solo admin).
 */
async function assignLawyer({ caseId, lawyerId, grantedBy, isLead = false }) {
  // Validar que el usuario sea abogado
  const [lawyer] = await pool.execute(
    `SELECT id, role FROM users WHERE id = ? AND role = 'lawyer' AND is_active = 1`,
    [lawyerId]
  );
  if (!lawyer.length) {
    throw Object.assign(new Error('El usuario no es un abogado activo'),
      { status: 400 });
  }

  // Insertar o reactivar asignación
  await pool.execute(
    `INSERT INTO case_lawyer_access
      (case_id, lawyer_id, granted_by, is_lead, is_active)
     VALUES (?,?,?,?,1)
     ON DUPLICATE KEY UPDATE
       is_active = 1,
       revoked_at = NULL,
       granted_by = VALUES(granted_by),
       granted_at = NOW()`,
    [caseId, lawyerId, grantedBy, isLead ? 1 : 0]
  );

  // Actualizar estado del caso si estaba PENDIENTE_ASIGNACION o EN_REVISION
  await pool.execute(
    `UPDATE cases SET status = 'ASIGNADO' 
      WHERE id = ? AND status IN ('PENDIENTE_ASIGNACION','EN_REVISION')`,
    [caseId]
  );

  // Registrar en bitácora
  await addCaseUpdate({
    caseId,
    authorId: grantedBy,
    updateType: 'ASIGNACION',
    content: `Abogado asignado (ID: ${lawyerId})${isLead ? ' como principal' : ''}`,
    isInternal: true
  });

  return { assigned: true };
}

/**
 * Revoca acceso de un abogado a un caso.
 */
async function revokeLawyer({ caseId, lawyerId, revokedBy }) {
  await pool.execute(
    `UPDATE case_lawyer_access
        SET is_active = 0, revoked_at = NOW()
      WHERE case_id = ? AND lawyer_id = ? AND is_active = 1`,
    [caseId, lawyerId]
  );

  await addCaseUpdate({
    caseId,
    authorId: revokedBy,
    updateType: 'ASIGNACION',
    content: `Acceso revocado al abogado (ID: ${lawyerId})`,
    isInternal: true
  });

  return { revoked: true };
}

/**
 * Lista los abogados asignados a un caso.
 */
async function listAssignedLawyers(caseId) {
  const [rows] = await pool.execute(
    `SELECT cla.id, cla.lawyer_id, cla.is_lead, cla.granted_at,
            u.full_name, u.email
       FROM case_lawyer_access cla
       JOIN users u ON u.id = cla.lawyer_id
      WHERE cla.case_id = ? AND cla.is_active = 1
      ORDER BY cla.is_lead DESC, cla.granted_at ASC`,
    [caseId]
  );
  return rows;
}

async function updateCaseStatus({ caseId, newStatus, adminId }) {
  const VALID = [
    'PENDIENTE_ASIGNACION', 'EN_REVISION', 'ASIGNADO',
    'EN_PROGRESO', 'ESPERANDO_CLIENTE', 'CONCLUIDO', 'ARCHIVADO'
  ];
  if (!VALID.includes(newStatus)) {
    throw Object.assign(new Error('Estado inválido'), { status: 400 });
  }

  const closed = ['CONCLUIDO', 'ARCHIVADO'].includes(newStatus);

  await pool.execute(
    `UPDATE cases 
        SET status = ?, closed_at = ${closed ? 'NOW()' : 'NULL'}
      WHERE id = ?`,
    [newStatus, caseId]
  );

  await addCaseUpdate({
    caseId,
    authorId: adminId,
    updateType: 'CAMBIO_ESTATUS',
    content: `Estado cambiado a ${newStatus}`,
    isInternal: false
  });

  return { updated: true, status: newStatus };
}

module.exports = {
  createCase, listCases, listAppointments,
  addCaseUpdate, generateCaseCode,
  assignLawyer, revokeLawyer, listAssignedLawyers,
  updateCaseStatus
};
