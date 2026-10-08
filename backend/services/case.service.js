// backend/services/case.service.js
const { pool } = require('../config/db');
const { nanoid } = require('nanoid');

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
  clientId, title, description, caseType, priority = 'medium', lawyerId = null
}) {
  const caseCode = await generateCaseCode();
  const [r] = await pool.execute(
    `INSERT INTO cases
      (case_code, client_id, lawyer_id, title, description, case_type, priority)
     VALUES (?,?,?,?,?,?,?)`,
    [caseCode, clientId, lawyerId, title, description || null, caseType, priority]
  );
  return { id: r.insertId, case_code: caseCode };
}

async function listCases(scope) {
  const sql = `
    SELECT c.id, c.case_code, c.title, c.case_type, c.priority, c.status,
           c.opened_at, c.updated_at,
           cl.full_name AS client_name, lw.full_name AS lawyer_name
      FROM cases c
      JOIN users cl ON cl.id = c.client_id
      LEFT JOIN users lw ON lw.id = c.lawyer_id
     WHERE ${scope.clause}
     ORDER BY FIELD(c.priority,'critical','high','medium','low'), c.updated_at DESC`;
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

module.exports = {
  createCase, listCases, listAppointments, addCaseUpdate, generateCaseCode
};