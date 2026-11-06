// backend/routes/case.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter, assertCaseAccess } = require('../middlewares/caseAccess');
const { loginLimiter } = require('../middlewares/rateLimiter');
const upload = require('../middlewares/upload');
const ctrl = require('../controllers/case.controller');
const appointmentCtrl = require('../controllers/appointment.controller'); // 🔥 Importamos el controlador

// ============================================================
// 🌐 RUTA PÚBLICA — INTAKE DE EMERGENCIA (SOS)
// ============================================================
router.post(
  '/public-intake',
  loginLimiter,
  upload.single('evidence_image'), // <-- Recibe la imagen
  ctrl.publicIntake
);

// ============================================================
// RUTAS AUTENTICADAS
// ============================================================
router.get('/', auth, scopeFilter('cases'), ctrl.listMine);
router.post('/', auth, requireRole('client'), ctrl.createValidators, ctrl.create);
router.get('/:id', auth, assertCaseAccess, ctrl.detail);
router.post('/:id/updates', auth, assertCaseAccess, ctrl.addUpdate);

// 🔥 NUEVA RUTA: Crear cita de Zoom para el caso
router.post(
  '/:id/zoom-appointments', 
  auth, 
  requireRole('lawyer', 'admin'), 
  assertCaseAccess, 
  appointmentCtrl.createZoomAppointment
);

// 🔥 NUEVA RUTA: Generar orden de pago para el caso
router.post(
  '/:id/invoices',
  auth,
  requireRole('lawyer', 'admin'),
  assertCaseAccess,
  async (req, res, next) => {
    try {
      const paySvc = require('../services/payment.service');
      const result = await paySvc.createLawyerInvoice({
        caseId: req.case.id,
        clientId: req.body.client_id,
        lawyerId: req.user.id,
        amountUsd: Number(req.body.amount_usd),
        concept: req.body.concept,
        method: req.body.method,
        notes: req.body.notes
      });
      res.status(201).json({ success: true, order: result });
    } catch (err) { next(err); }
  }
);

// Solo admin
router.post('/:id/assign', auth, requireRole('admin'), assertCaseAccess, ctrl.assignLawyer);
router.delete('/:id/assign/:lawyerId', auth, requireRole('admin'), assertCaseAccess, ctrl.revokeLawyer);
router.patch('/:id/status', auth, requireRole('admin'), assertCaseAccess, ctrl.updateStatus);

module.exports = router;
