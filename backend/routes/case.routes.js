// backend/routes/case.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter, assertCaseAccess } = require('../middlewares/caseAccess');
const { loginLimiter } = require('../middlewares/rateLimiter');
const ctrl = require('../controllers/case.controller');

// ============================================================
// 🌐 RUTA PÚBLICA — INTAKE DE EMERGENCIA (SOS)
// No requiere autenticación. Rate limited por IP.
// ============================================================
router.post(
  '/public-intake',
  loginLimiter,           // 10 solicitudes / 15 min por IP
  ctrl.publicIntake
);

// ============================================================
// RUTAS AUTENTICADAS
// ============================================================

// Listar casos del usuario (scope: client ve los suyos, lawyer los suyos, admin todos)
router.get(
  '/',
  auth,
  scopeFilter('cases'),
  ctrl.listMine
);

// Crear caso (cualquier usuario autenticado; cliente solo para sí mismo)
router.post(
  '/',
  auth,
  ctrl.createValidators,
  ctrl.create
);

// Detalle de un caso específico (con validación de acceso)
router.get(
  '/:id',
  auth,
  assertCaseAccess,
  ctrl.detail
);

// Agregar actuación / update al caso
router.post(
  '/:id/updates',
  auth,
  assertCaseAccess,
  ctrl.addUpdate
);

// ============================================================
// RUTAS SOLO ADMIN
// ============================================================

// Asignar abogado a un caso
router.post(
  '/admin/assign',
  auth,
  requireRole('admin'),
  (req, res, next) => {
    // Manejado por admin.controller en /admin/cases/assign
    // Este endpoint queda como placeholder por si se necesita
    next();
  }
);

module.exports = router;
