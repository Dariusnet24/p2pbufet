// backend/routes/case.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter, assertCaseAccess } = require('../middlewares/caseAccess');
const { loginLimiter } = require('../middlewares/rateLimiter');
const upload = require('../middlewares/upload'); // 🔥 Importamos multer
const ctrl = require('../controllers/case.controller');

// ============================================================
// 🌐 RUTA PÚBLICA — INTAKE DE EMERGENCIA (SOS)
// ============================================================
router.post(
  '/public-intake',
  loginLimiter,
  upload.single('evidence_image'), // 🔥 Acepta 1 imagen (JPG/PNG)
  ctrl.publicIntake
);

// ============================================================
// RUTAS AUTENTICADAS
// ============================================================
router.get('/', auth, scopeFilter('cases'), ctrl.listMine);
router.post('/', auth, requireRole('client'), ctrl.createValidators, ctrl.create);
router.get('/:id', auth, assertCaseAccess, ctrl.detail);
router.post('/:id/updates', auth, assertCaseAccess, ctrl.addUpdate);

// Solo admin
router.post('/:id/assign', auth, requireRole('admin'), assertCaseAccess, ctrl.assignLawyer);
router.delete('/:id/assign/:lawyerId', auth, requireRole('admin'), assertCaseAccess, ctrl.revokeLawyer);
router.patch('/:id/status', auth, requireRole('admin'), assertCaseAccess, ctrl.updateStatus);

module.exports = router;
