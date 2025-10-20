require('dotenv').config();

const config = {
  // Database
  db: {
    path: process.env.DB_PATH || './data/monitor.db'
  },

  // Webservice esterno
  devicesService: {
    url: process.env.DEVICES_SERVICE_URL || 'https://raitac.magazzino.ws.madeincanavese.it/istech/list',
    token: process.env.DEVICES_SERVICE_TOKEN,
    timeout: 30000
  },

  // Telegram
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN,
    chatId: process.env.TELEGRAM_CHAT_ID
  },

  // Email SMTP
  email: {
    smtp: {
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT) || 587,
      secure: false, // true per 465, false per altre porte
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    },
    from: process.env.EMAIL_FROM,
    to: process.env.CONTACT_RECIPIENT
  },

  // Configurazione monitoraggio
  monitoring: {
    pingTimeout: parseInt(process.env.PING_TIMEOUT) || 5000,
    opcuaTimeout: parseInt(process.env.OPCUA_TIMEOUT) || 10000,
    ftpTimeout: parseInt(process.env.FTP_TIMEOUT) || 10000,
    checkInterval: parseInt(process.env.CHECK_INTERVAL) || 1800000, // 30 minuti
    emailReportTime: process.env.EMAIL_REPORT_TIME || '09:00',
    maxRetries: parseInt(process.env.MAX_RETRIES) || 3,
    retryDelay: parseInt(process.env.RETRY_DELAY) || 2000
  },

  // Configurazione OPCUA
  opcua: {
    port: parseInt(process.env.OPCUA_PORT) || 4840,
    defaultEndpoint: 'opc.tcp://'
  },

  // Server web
  web: {
    port: parseInt(process.env.WEB_PORT) || 3000,
    host: process.env.WEB_HOST || 'localhost'
  },

  // Sicurezza
  security: {
    jwtSecret: process.env.JWT_SECRET || 'default-secret-change-in-production',
    sessionSecret: process.env.SESSION_SECRET || 'default-session-secret-change-in-production'
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info'
  }
};

// Validazione configurazione critica
const requiredEnvVars = [
  'DEVICES_SERVICE_URL',
  'DEVICES_SERVICE_TOKEN',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'SMTP_USER',
  'SMTP_PASS',
  'EMAIL_FROM',
  'CONTACT_RECIPIENT'
];

const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
if (missingVars.length > 0) {
  console.warn('⚠️  Variabili ambiente mancanti:', missingVars.join(', '));
  console.warn('Usare .env_test come template per il file .env');
}

module.exports = config;
