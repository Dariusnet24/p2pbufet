// backend/routes/appointment.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter } = require('../middlewares/caseAccess');
const ctrl = require('../controllers/appointment.controller');

// 1. Listar citas (usando la función listMine del controlador)
router.get('/', auth, scopeFilter('appointments'), ctrl.listMine);

// 2. Crear cita de Zoom desde este endpoint genérico 
// (Nota: el flujo principal lo hace desde /api/cases/:id/zoom-appointments)
router.post(
  '/', 
  auth, 
  requireRole('lawyer', 'admin'), 
  ctrl.createZoomAppointment
);

// 3. (Opcional) Cancelar cita - Si tienes la función en el controlador
// router.delete('/:id', auth, ctrl.cancel);

module.exports = router;
