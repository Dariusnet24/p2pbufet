// backend/routes/admin.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { requireRole, require2FAIfSensitive } = require('../middlewares/rbac');
const ctrl = require('../controllers/admin.controller');

router.use(auth, requireRole('admin'), require2FAIfSensitive);

router.get('/metrics', ctrl.metrics);

router.get('/users', ctrl.listUsers);
router.post('/users', ctrl.createUserValidators, ctrl.createUser);
router.patch('/users/:id/toggle', ctrl.toggleUserActive);

router.post('/cases/assign', ctrl.assignCase);

router.get('/settings', ctrl.listSettings);
router.get('/settings/:key', ctrl.getSetting);
router.put('/settings/:key', ctrl.upsertSetting);

router.get('/audit-log', ctrl.listAuditLog);
router.post('/backup', ctrl.triggerBackup);

module.exports = router;