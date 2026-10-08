// backend/controllers/user.controller.js
const userSvc = require('../services/user.service');
const upload = require('../middlewares/upload');
const logger = require('../utils/logger');

async function getMyProfile(req, res, next) {
  try {
    const profile = await userSvc.getProfile(req.user.id);
    res.json({ success: true, user: profile });
  } catch (err) { next(err); }
}

async function updateMyProfile(req, res, next) {
  try {
    const updated = await userSvc.updateProfile(req.user.id, req.body);
    res.json({ success: true, user: updated });
  } catch (err) { next(err); }
}

async function uploadMyAvatar(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se recibió archivo' });
    }
    const result = await userSvc.updateAvatar(
      req.user.id,
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname
    );
    res.json({ success: true, ...result });
  } catch (err) {
    logger.error({ err: err.message }, 'avatar.upload');
    next(err);
  }
}

async function deleteMyAvatar(req, res, next) {
  try {
    const result = await userSvc.deleteAvatar(req.user.id);
    res.json(result);
  } catch (err) { next(err); }
}

async function changeMyPassword(req, res, next) {
  try {
    const result = await userSvc.changePassword(req.user.id, req.body);
    res.json(result);
  } catch (err) { next(err); }
}

module.exports = {
  getMyProfile, updateMyProfile,
  uploadMyAvatar, deleteMyAvatar, changeMyPassword
};
