// backend/routes/case.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole } = require('../middlewares/rbac');
const { scopeFilter, assertCaseAccess } = require('../middlewares/caseAccess');
const ctrl = require('../controllers/case.controller');

router.get('/', auth, scopeFilter('cases'), ctrl.listMine);
router.post('/', auth, ctrl.createValidators, ctrl.create);
router.get('/:id', auth, assertCaseAccess, ctrl.detail);
router.post('/:id/updates', auth, assertCaseAccess, ctrl.addUpdate);

// Solo lawyer/admin pueden crear casos para otros
router.post(
  '/admin/assign',
  auth,
  requireRole('admin'),
  (req, res, next) => { next(); }
);

module.exports = router;