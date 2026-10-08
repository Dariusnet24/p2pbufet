// backend/routes/case.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter, assertCaseAccess } = require('../middlewares/caseAccess');
const { loginLimiter } = require('../middlewares/rateLimiter');
const ctrl = require('../controllers/case.controller');

// Ruta pública SOS
router.post('/public-intake', loginLimiter, ctrl.publicIntake);

// Listar casos (scope por rol)
router.get('/', auth, scopeFilter('cases'), ctrl.listMine);

// Crear caso (solo cliente)
router.post('/', auth, requireRole('client'), ctrl.createValidators, ctrl.create);

// Detalle de un caso
router.get('/:id', auth, assertCaseAccess, ctrl.detail);

// Agregar update al caso
router.post('/:id/updates', auth, assertCaseAccess, ctrl.addUpdate);

// Solo admin: asignar abogado
router.post('/:id/assign',
  auth, requireRole('admin'), assertCaseAccess, ctrl.assignLawyer);

// Solo admin: revocar abogado
router.delete('/:id/assign/:lawyerId',
  auth, requireRole('admin'), assertCaseAccess, ctrl.revokeLawyer);

// Solo admin: cambiar estado
router.patch('/:id/status',
  auth, requireRole('admin'), assertCaseAccess, ctrl.updateStatus);

module.exports = router;
