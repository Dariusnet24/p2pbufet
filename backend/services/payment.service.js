// backend/services/payment.service.js
const { pool } = require('../config/db');
const { getSetting } = require('./settings.service');
const logger = require('../utils/logger');

/**
 * Crea una orden de pago pendiente.
 * El cliente luego reporta el pago (referencia, captura, etc.).
 */
async function createPaymentOrder({
  userId, caseId = null, concept, amountUsd, method
}) {
  const VALID_METHODS = ['PAGO_MOVIL', 'TRANSFERENCIA', 'BINANCE_PAY'];
  if (!VALID_METHODS.includes(method)) {
    throw Object.assign(new Error('Método no soportado'), { status: 400 });
  }

  // Obtener datos de cobro configurados por el admin
  const settings = await getPaymentSettings();
  const methodCfg = settings[method];

  if (!methodCfg || !methodCfg.enabled) {
    throw Object.assign(new Error(`Método ${method} deshabilitado`),
      { status: 400 });
  }

  // Tasa de cambio (configurable por admin)
  const rate = Number(settings.exchange_rate_bs_per_usd || 0);
  const amountBs = method === 'PAGO_MOVIL'
    ? +(amountUsd * rate).toFixed(2)
    : null;

  const [r] = await pool.execute(
    `INSERT INTO payment_orders
      (user_id, case_id, concept, method, amount_usd, amount_bs,
       rate_used, status, payment_instructions, expires_at)
     VALUES (?,?,?,?,?,?,?,?,?, DATE_ADD(NOW(), INTERVAL 24 HOUR))`,
    [
      userId, caseId, concept, method, amountUsd,
      amountBs, rate || null, 'PENDIENTE',
      JSON.stringify(methodCfg.instructions || {})
    ]
  );

  return {
    id: r.insertId,
    method,
    amount_usd: amountUsd,
    amount_bs: amountBs,
    rate_used: rate,
    instructions: methodCfg.instructions,
    expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString()
  };
}

/**
 * El cliente reporta el pago con su referencia/comprobante.
 */
async function reportPayment(orderId, userId, {
  reference, paidAt, proofDocumentId, binancePayId
}) {
  const [rows] = await pool.execute(
    `SELECT * FROM payment_orders
      WHERE id = ? AND user_id = ? LIMIT 1`,
    [orderId, userId]
  );
  if (!rows.length) {
    throw Object.assign(new Error('Orden no encontrada'), { status: 404 });
  }
  const order = rows[0];
  if (order.status !== 'PENDIENTE') {
    throw Object.assign(new Error('Orden ya procesada'), { status: 400 });
  }

  await pool.execute(
    `UPDATE payment_orders
        SET status = 'REPORTADO',
            reference = ?,
            paid_at = ?,
            proof_document_id = ?,
            binance_pay_id = ?,
            reported_at = NOW()
      WHERE id = ?`,
    [reference || null, paidAt || null, proofDocumentId || null,
     binancePayId || null, orderId]
  );

  return { reported: true, order_id: orderId };
}

/**
 * Admin aprueba o rechaza un pago reportado.
 */
async function reviewPayment(orderId, adminId, { approve, note }) {
  const [rows] = await pool.execute(
    `SELECT * FROM payment_orders WHERE id = ?`, [orderId]
  );
  if (!rows.length) throw Object.assign(new Error('No encontrada'),
    { status: 404 });
  const order = rows[0];

  const newStatus = approve ? 'APROBADO' : 'RECHAZADO';
  await pool.execute(
    `UPDATE payment_orders
        SET status = ?, reviewed_by = ?, reviewed_at = NOW(),
            review_note = ?
      WHERE id = ?`,
    [newStatus, adminId, note || null, orderId]
  );

  // Si la orden estaba vinculada a un caso, marcar como pagado
  if (approve && order.case_id) {
    await pool.execute(
      `INSERT INTO case_updates
        (case_id, author_id, update_type, content, is_internal)
       VALUES (?,?,?,?,0)`,
      [order.case_id, adminId, 'NOTA',
       `Pago aprobado: ${order.concept} · $${order.amount_usd} vía ${order.method}`]
    );
  }

  logger.info({ orderId, adminId, approved: approve }, 'Payment reviewed');
  return { order_id: orderId, status: newStatus };
}

async function listMyOrders(userId) {
  const [rows] = await pool.execute(
    `SELECT * FROM payment_orders WHERE user_id = ?
      ORDER BY created_at DESC LIMIT 100`,
    [userId]
  );
  return rows;
}

async function listAllOrders({ status, method, limit = 200 }) {
  const where = [];
  const params = [];
  if (status) { where.push('status = ?'); params.push(status); }
  if (method) { where.push('method = ?'); params.push(method); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await pool.execute(
    `SELECT po.*, u.email, u.full_name
       FROM payment_orders po
       JOIN users u ON u.id = po.user_id
       ${clause}
       ORDER BY po.created_at DESC
       LIMIT ${Number(limit)}`,
    params
  );
  return rows;
}

async function getPaymentSettings() {
  const s = await getSetting('payments');
  if (!s) throw Object.assign(new Error('Configuración de pagos no definida'),
    { status: 500 });
  return s;
}

module.exports = {
  createPaymentOrder, reportPayment, reviewPayment,
  listMyOrders, listAllOrders, getPaymentSettings
};