// backend/middlewares/caseAccess.js
const { pool } = require('../config/db');

const TABLES = {
  cases:        { client: 'client_id', lawyer: 'lawyer_id' },
  appointments: { client: 'client_id', lawyer: 'lawyer_id' }
};

function scopeFilter(tableName) {
  return (req, _res, next) => {
    const map = TABLES[tableName];
    if (!map) {
      return next(Object.assign(new Error('scopeFilter: tabla no soportada'),
        { status: 500 }));
    }

    if (req.user.role === 'admin') {
      req.scope = { clause: '1=1', params: [] };
      return next();
    }

    req.scope = {
      clause: `(${map.client} = ? OR ${map.lawyer} = ?)`,
      params: [req.user.id, req.user.id]
    };
    next();
  };
}

async function assertCaseAccess(req, res, next) {
  try {
    const caseId = Number(req.params.id);
    if (!Number.isInteger(caseId)) {
      return res.status(400).json({ error: 'ID inválido' });
    }

    const [rows] = await pool.execute(
      `SELECT id, client_id, lawyer_id
         FROM cases
        WHERE id = ?
          AND (client_id = ? OR lawyer_id = ? OR ? = 'admin')
        LIMIT 1`,
      [caseId, req.user.id, req.user.id, req.user.role]
    );

    if (!rows.length) {
      // 404 en lugar de 403: no revelar existencia
      return res.status(404).json({ error: 'Expediente no encontrado' });
    }
    req.case = rows[0];
    next();
  } catch (err) { next(err); }
}

module.exports = { scopeFilter, assertCaseAccess };