const express = require('express');
const router = express.Router();
const path = require('path');

// Serve file statici
router.use('/css', express.static(path.join(__dirname, '../public/css')));
router.use('/js', express.static(path.join(__dirname, '../public/js')));
router.use('/images', express.static(path.join(__dirname, '../public/images')));

// Route principali
router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../views/index.html'));
});

router.get('/devices', (req, res) => {
  res.sendFile(path.join(__dirname, '../views/devices.html'));
});

router.get('/logs', (req, res) => {
  res.sendFile(path.join(__dirname, '../views/logs.html'));
});

router.get('/settings', (req, res) => {
  res.sendFile(path.join(__dirname, '../views/settings.html'));
});

module.exports = router;
