// backend/routes/auth.routes.js
const router = require('express').Router();
const { auth } = require('../middlewares/auth');
const { loginLimiter } = require('../middlewares/rateLimiter');
const ctrl = require('../controllers/auth.controller');

router.post('/login', loginLimiter, ctrl.loginValidators, ctrl.login);
router.get('/me', auth, ctrl.me);
router.post('/2fa/setup', auth, ctrl.setupTOTPHandler);
router.post('/2fa/enable', auth, ctrl.enableTOTPHandler);

module.exports = router;