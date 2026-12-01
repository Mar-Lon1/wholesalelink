const express = require('express');
const { getNotifications, markRead, markAllRead } = require('./notifications.controller');
const { authenticate } = require('../../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', getNotifications);
router.patch('/read-all', markAllRead);
router.patch('/:id/read', markRead);

module.exports = router;
