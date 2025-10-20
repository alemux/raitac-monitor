const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const path = require('path');

const config = require('./config/config');
const logger = require('./utils/logger');
const db = require('./config/database');

// Services
const deviceService = require('./services/deviceService');
const monitoringService = require('./services/monitoringService');
const telegramBotService = require('./services/telegramBotService');

// Routes
const apiRoutes = require('./routes/api');
const webRoutes = require('./routes/web');

class RaitacMonitorApp {
  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  setupMiddleware() {
    // Sicurezza e performance
    this.app.use(helmet({
      contentSecurityPolicy: false, // Disabilitato per sviluppo locale
      crossOriginEmbedderPolicy: false
    }));
    
    this.app.use(compression());
    this.app.use(cors({
      origin: `http://${config.web.host}:${config.web.port}`,
      credentials: true
    }));

    // Parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));

    // Logging requests
    this.app.use((req, res, next) => {
      logger.info(`${req.method} ${req.url}`, {
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      next();
    });
  }

  setupRoutes() {
    // API Routes
    this.app.use('/api', apiRoutes);
    
    // Web Routes
    this.app.use('/', webRoutes);

    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: '1.0.0'
      });
    });
  }

  setupErrorHandling() {
    // 404 handler
    this.app.use((req, res) => {
      res.status(404).json({
        success: false,
        error: 'Endpoint non trovato'
      });
    });

    // Global error handler
    this.app.use((error, req, res, next) => {
      logger.error('Errore server:', {
        error: error.message,
        stack: error.stack,
        url: req.url,
        method: req.method
      });

      res.status(500).json({
        success: false,
        error: process.env.NODE_ENV === 'production' ? 'Errore interno del server' : error.message
      });
    });

    // Graceful shutdown
    process.on('SIGINT', () => {
      logger.info('Ricevuto SIGINT, chiusura graceful...');
      this.shutdown();
    });

    process.on('SIGTERM', () => {
      logger.info('Ricevuto SIGTERM, chiusura graceful...');
      this.shutdown();
    });

    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      this.shutdown(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });
  }

  async initialize() {
    try {
      logger.info('🚀 Avvio Raitac Monitor...');
      
      // Carica dispositivi iniziali dal webservice
      try {
        logger.info('Caricamento dispositivi iniziali...');
        await deviceService.loadDevicesFromService();
        logger.info('Dispositivi caricati con successo');
      } catch (error) {
        logger.warn('Errore nel caricamento iniziale dispositivi, continuo con quelli salvati:', error.message);
      }

      // Avvia monitoraggio
      monitoringService.startMonitoring();
      logger.info('Monitoraggio avviato');

      // Inizializza bot Telegram interattivo
      const botStarted = telegramBotService.initialize();
      if (botStarted) {
        logger.info('🤖 Bot Telegram interattivo avviato');
      } else {
        logger.warn('⚠️ Bot Telegram interattivo non disponibile');
      }

      return true;
    } catch (error) {
      logger.error('Errore durante l\'inizializzazione:', error);
      return false;
    }
  }

  start() {
    const server = this.app.listen(config.web.port, config.web.host, () => {
      logger.info(`🌐 Server avviato su http://${config.web.host}:${config.web.port}`);
      logger.info('📱 Dashboard disponibile su /');
      logger.info('🔧 API disponibili su /api/*');
    });

    // Store server reference per shutdown
    this.server = server;

    return server;
  }

  async shutdown(exitCode = 0) {
    logger.info('🛑 Avvio procedura di shutdown...');

    // Ferma il server
    if (this.server) {
      this.server.close(() => {
        logger.info('Server HTTP chiuso');
      });
    }

    // Ferma il monitoraggio
    monitoringService.stopMonitoring();
    logger.info('Monitoraggio fermato');

    // Ferma il bot Telegram
    telegramBotService.stopPolling();
    logger.info('Bot Telegram fermato');

    // Chiudi database
    db.close();
    logger.info('Database chiuso');

    logger.info('✅ Shutdown completato');
    process.exit(exitCode);
  }
}

// Avvio applicazione
async function main() {
  const app = new RaitacMonitorApp();
  
  // Inizializza servizi
  const initialized = await app.initialize();
  if (!initialized) {
    logger.error('❌ Inizializzazione fallita, esco...');
    process.exit(1);
  }

  // Avvia server
  app.start();
}

// Avvia solo se chiamato direttamente
if (require.main === module) {
  main().catch(error => {
    logger.error('❌ Errore fatale durante l\'avvio:', error);
    process.exit(1);
  });
}

module.exports = RaitacMonitorApp;
