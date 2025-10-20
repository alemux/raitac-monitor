const express = require('express');
const router = express.Router();
const deviceService = require('../services/deviceService');
const monitoringService = require('../services/monitoringService');
const notificationService = require('../services/notificationService');
const db = require('../config/database');
const logger = require('../utils/logger');

/**
 * GET /api/devices - Lista tutti i dispositivi
 */
router.get('/devices', async (req, res) => {
  try {
    const devices = await deviceService.getDevices();
    res.json({ success: true, data: devices });
  } catch (error) {
    logger.error('Errore API devices:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/devices/:id - Dettaglio dispositivo
 */
router.get('/devices/:id', async (req, res) => {
  try {
    const device = await deviceService.getDeviceById(req.params.id);
    if (!device) {
      return res.status(404).json({ success: false, error: 'Dispositivo non trovato' });
    }
    res.json({ success: true, data: device });
  } catch (error) {
    logger.error(`Errore API device ${req.params.id}:`, error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/devices/reload - Ricarica dispositivi dal webservice
 */
router.post('/devices/reload', async (req, res) => {
  try {
    const devices = await deviceService.loadDevicesFromService();
    res.json({ success: true, data: devices, message: `${devices.length} dispositivi caricati` });
  } catch (error) {
    logger.error('Errore reload devices:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/devices/:id/check - Controllo manuale dispositivo
 */
router.post('/devices/:id/check', async (req, res) => {
  try {
    await monitoringService.checkDeviceManual(req.params.id);
    res.json({ success: true, message: 'Controllo eseguito' });
  } catch (error) {
    logger.error(`Errore controllo manuale ${req.params.id}:`, error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/logs/:deviceId - Log di monitoraggio per dispositivo
 */
router.get('/logs/:deviceId', async (req, res) => {
  try {
    const { limit = 100, days = 7 } = req.query;
    const logs = await db.getMonitoringLogs(req.params.deviceId, parseInt(limit), parseInt(days));
    res.json({ success: true, data: logs });
  } catch (error) {
    logger.error(`Errore API logs ${req.params.deviceId}:`, error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/logs - Tutti i log recenti
 */
router.get('/logs', async (req, res) => {
  try {
    const { limit = 1000, days = 7 } = req.query;
    const logs = await db.getRecentMonitoringLogs(parseInt(limit), parseInt(days));
    res.json({ success: true, data: logs });
  } catch (error) {
    logger.error('Errore API logs:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/stats/:deviceId - Statistiche dispositivo
 */
router.get('/stats/:deviceId', async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const stats = await db.getDeviceStatistics(req.params.deviceId, parseInt(days));
    res.json({ success: true, data: stats });
  } catch (error) {
    logger.error(`Errore API stats ${req.params.deviceId}:`, error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/dashboard - Dati per dashboard
 */
router.get('/dashboard', async (req, res) => {
  try {
    const devices = await deviceService.getDevices();
    const recentLogs = await db.getRecentMonitoringLogs(50, 1); // Ultimo giorno, 50 log
    
    const stats = {
      totalDevices: devices.length,
      onlineDevices: devices.filter(d => d.status === 'online').length,
      offlineDevices: devices.filter(d => d.status === 'offline').length,
      unknownDevices: devices.filter(d => d.status === 'unknown').length
    };

    stats.uptimePercentage = stats.totalDevices > 0 
      ? ((stats.onlineDevices / stats.totalDevices) * 100).toFixed(1) 
      : 0;

    res.json({
      success: true,
      data: {
        stats,
        devices: devices.map(device => ({
          id: device.id,
          name: device.name,
          ip: device.ip,
          type: device.type,
          status: device.status,
          last_check: device.last_check
        })),
        recentLogs
      }
    });
  } catch (error) {
    logger.error('Errore API dashboard:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/test/telegram - Test notifica Telegram
 */
router.post('/test/telegram', async (req, res) => {
  try {
    const success = await notificationService.testTelegram();
    res.json({ 
      success, 
      message: success ? 'Test Telegram inviato' : 'Errore configurazione Telegram' 
    });
  } catch (error) {
    logger.error('Errore test Telegram:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/test/email - Test notifica Email
 */
router.post('/test/email', async (req, res) => {
  try {
    const success = await notificationService.testEmail();
    res.json({ 
      success, 
      message: success ? 'Test Email inviato' : 'Errore configurazione Email' 
    });
  } catch (error) {
    logger.error('Errore test Email:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/report/daily - Invio report giornaliero manuale
 */
router.post('/report/daily', async (req, res) => {
  try {
    const success = await notificationService.sendDailyReport();
    res.json({ 
      success, 
      message: success ? 'Report giornaliero inviato' : 'Errore invio report' 
    });
  } catch (error) {
    logger.error('Errore invio report giornaliero:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
