// backend/routes/appointment.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter } = require('../middlewares/caseAccess');
const ctrl = require('../controllers/appointment.controller');

router.get('/', auth, scopeFilter('appointments'), ctrl.list);
router.post('/', auth, requireRole('lawyer', 'admin'),
  ctrl.createValidators, ctrl.create);
router.delete('/:id', auth, ctrl.cancel);

module.exports = router;
