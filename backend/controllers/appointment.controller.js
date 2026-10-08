// backend/controllers/appointment.controller.js
const { body, validationResult } = require('express-validator');
const apptSvc = require('../services/appointment.service');
const caseSvc = require('../services/case.service');

async function list(req, res, next) {
  try {
    const data = await caseSvc.listAppointments(req.scope);
    res.json({ success: true, appointments: data });
  } catch (err) { next(err); }
}

const createValidators = [
  body('appointment_type').isIn([
    'ZOOM', 'PRESENCIAL_CICPC_FISCALIA',
    'PRESENCIAL_BANCO', 'PRESENCIAL_SEDE'
  ]),
  body('title').isString().isLength({ min: 4, max: 200 }),
  body('scheduled_at').isISO8601(),
  body('duration_min').optional().isInt({ min: 15, max: 480 }),
  body('agency_name').if(body('appointment_type').matches(/^PRESENCIAL/))
    .isString().isLength({ min: 3, max: 200 }),
  body('client_id').optional().isInt()
];

async function create(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const b = req.body;
    const result = await apptSvc.createAppointment({
      caseId: b.case_id || null,
      clientId: req.user.role === 'client' ? req.user.id : b.client_id,
      lawyerId: b.lawyer_id || null,
      appointmentType: b.appointment_type,
      title: b.title,
      scheduledAt: b.scheduled_at,
      durationMin: b.duration_min || 60,
      agencyName: b.agency_name,
      agencyAddress: b.agency_address,
      agencyCity: b.agency_city,
      notes: b.notes
    });

    res.status(201).json({ success: true, appointment: result });
  } catch (err) { next(err); }
}

async function cancel(req, res, next) {
  try {
    const result = await apptSvc.cancelAppointment(
      Number(req.params.id), req.user
    );
    res.json(result);
  } catch (err) { next(err); }
}

module.exports = { list, create, cancel, createValidators };