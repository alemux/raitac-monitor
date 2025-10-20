const TelegramBot = require('node-telegram-bot-api');
const nodemailer = require('nodemailer');
const cron = require('node-cron');
const config = require('../config/config');
const logger = require('../utils/logger');
const db = require('../config/database');
const moment = require('moment');
// telegramBotService verrà richiesto dinamicamente per evitare dipendenza circolare

class NotificationService {
  constructor() {
    this.telegramBot = null;
    this.emailTransporter = null;
    this.setupServices();
    this.setupDailyReport();
  }

  /**
   * Configura i servizi di notifica
   */
  setupServices() {
    // Configurazione Telegram
    if (config.telegram.botToken) {
      this.telegramBot = new TelegramBot(config.telegram.botToken, { polling: false });
      logger.info('Telegram bot configurato');
    } else {
      logger.warn('Token Telegram non configurato');
    }

    // Configurazione Email
    if (config.email.smtp.user && config.email.smtp.pass) {
      this.emailTransporter = nodemailer.createTransporter(config.email.smtp);
      logger.info('SMTP transporter configurato');
    } else {
      logger.warn('Configurazione SMTP non completa');
    }
  }

  /**
   * Configura il report giornaliero automatico
   */
  setupDailyReport() {
    // Converte il tempo di invio in formato cron
    const [hour, minute] = config.monitoring.emailReportTime.split(':');
    
    // Invia report ogni mattina
    cron.schedule(`${minute} ${hour} * * *`, async () => {
      logger.info('Invio report giornaliero automatico');
      try {
        await this.sendDailyReport();
      } catch (error) {
        logger.error('Errore nell\'invio del report giornaliero:', error);
      }
    }, {
      scheduled: true,
      timezone: "Europe/Rome"
    });

    logger.info(`Report giornaliero pianificato alle ${config.monitoring.emailReportTime}`);
  }

  /**
   * Invia alert immediato via Telegram
   */
  async sendTelegramAlert(device, message) {
    if (!config.telegram.chatId) {
      logger.warn('Chat ID Telegram non configurato');
      return false;
    }

    try {
      // Usa il nuovo bot service per inviare il messaggio (richiesto dinamicamente)
      const telegramBotService = require('./telegramBotService');
      const success = await telegramBotService.sendMessage(config.telegram.chatId, message, {
        parse_mode: 'Markdown',
        disable_web_page_preview: true
      });

      if (success) {
        // Registra notifica nel database
        await db.insertNotification({
          device_id: device.id,
          type: 'telegram',
          message: message.substring(0, 500) // Tronca per limiti DB
        });

        logger.info(`Alert Telegram inviato per dispositivo ${device.name}`);
        return true;
      } else {
        throw new Error('Invio messaggio fallito');
      }
    } catch (error) {
      logger.error(`Errore invio Telegram per ${device.name}:`, error);
      
      // Registra fallimento
      try {
        await db.insertNotification({
          device_id: device.id,
          type: 'telegram',
          message: message.substring(0, 500),
          status: 'failed'
        });
      } catch (dbError) {
        logger.error('Errore registrazione fallimento nel database:', dbError);
      }
      
      return false;
    }
  }

  /**
   * Invia email
   */
  async sendEmail(subject, htmlContent, textContent) {
    if (!this.emailTransporter) {
      logger.warn('SMTP non configurato');
      return false;
    }

    try {
      const mailOptions = {
        from: config.email.from,
        to: config.email.to,
        subject: subject,
        text: textContent,
        html: htmlContent
      };

      await this.emailTransporter.sendMail(mailOptions);
      logger.info(`Email inviata: ${subject}`);
      return true;
    } catch (error) {
      logger.error('Errore invio email:', error);
      return false;
    }
  }

  /**
   * Invia report giornaliero via email
   */
  async sendDailyReport() {
    try {
      const deviceService = require('./deviceService');
      const devices = await deviceService.getDevices();
      
      // Genera report
      const report = await this.generateDailyReport(devices);
      
      // Invia email
      const success = await this.sendEmail(
        `🔄 Report Monitoraggio Raitac - ${moment().format('DD/MM/YYYY')}`,
        report.html,
        report.text
      );

      // Registra notifica
      if (success) {
        await db.insertNotification({
          device_id: null, // Report generale
          type: 'daily_report',
          message: `Report giornaliero inviato - ${devices.length} dispositivi monitorati`
        });
      }

      return success;
    } catch (error) {
      logger.error('Errore nella generazione del report giornaliero:', error);
      return false;
    }
  }

  /**
   * Genera il contenuto del report giornaliero
   */
  async generateDailyReport(devices) {
    const now = moment();
    const yesterday = moment().subtract(1, 'day');
    
    // Statistiche generali
    let onlineCount = 0;
    let offlineCount = 0;
    const deviceStats = [];

    for (const device of devices) {
      const stats = await db.getDeviceStatistics(device.id, 24); // Ultime 24 ore
      const recentLogs = await db.getMonitoringLogs(device.id, 5, 1); // Ultimo giorno, 5 log

      const isOnline = device.status === 'online';
      if (isOnline) onlineCount++;
      else offlineCount++;

      deviceStats.push({
        ...device,
        stats,
        recentLogs,
        isOnline
      });
    }

    // HTML Report
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <title>Report Monitoraggio Raitac</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { background: #2c3e50; color: white; padding: 20px; border-radius: 5px; }
          .summary { background: #ecf0f1; padding: 15px; margin: 20px 0; border-radius: 5px; }
          .device { background: white; border: 1px solid #bdc3c7; margin: 10px 0; padding: 15px; border-radius: 5px; }
          .status-online { color: #27ae60; font-weight: bold; }
          .status-offline { color: #e74c3c; font-weight: bold; }
          .log-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          .log-table th, .log-table td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          .log-table th { background-color: #f2f2f2; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>🔄 Report Monitoraggio Raitac</h1>
          <p>${now.format('dddd, DD MMMM YYYY - HH:mm')}</p>
        </div>

        <div class="summary">
          <h2>📊 Riepilogo Generale</h2>
          <p><strong>Dispositivi Online:</strong> <span class="status-online">${onlineCount}</span></p>
          <p><strong>Dispositivi Offline:</strong> <span class="status-offline">${offlineCount}</span></p>
          <p><strong>Totale Dispositivi:</strong> ${devices.length}</p>
          <p><strong>Percentuale Uptime:</strong> ${((onlineCount / devices.length) * 100).toFixed(1)}%</p>
        </div>

        <h2>📱 Dettaglio Dispositivi</h2>
        ${deviceStats.map(device => `
          <div class="device">
            <h3>${device.name} <span class="${device.isOnline ? 'status-online' : 'status-offline'}">(${device.status.toUpperCase()})</span></h3>
            <p><strong>IP:</strong> ${device.ip} | <strong>Tipo:</strong> ${device.type.toUpperCase()}</p>
            ${device.stats ? `
              <p><strong>Controlli ultime 24h:</strong> ${device.stats.total_checks} | 
                 <strong>Successo:</strong> ${device.stats.successful_checks} | 
                 <strong>Tempo medio:</strong> ${device.stats.avg_response_time ? Math.round(device.stats.avg_response_time) + 'ms' : 'N/A'}</p>
            ` : ''}
            
            ${device.recentLogs && device.recentLogs.length > 0 ? `
              <h4>Ultimi controlli:</h4>
              <table class="log-table">
                <tr>
                  <th>Tipo</th>
                  <th>Stato</th>
                  <th>Tempo</th>
                  <th>Data</th>
                </tr>
                ${device.recentLogs.map(log => `
                  <tr>
                    <td>${log.check_type.toUpperCase()}</td>
                    <td class="${log.status === 'success' ? 'status-online' : 'status-offline'}">${log.status.toUpperCase()}</td>
                    <td>${log.response_time}ms</td>
                    <td>${moment(log.checked_at).format('DD/MM HH:mm:ss')}</td>
                  </tr>
                `).join('')}
              </table>
            ` : '<p>Nessun log disponibile per le ultime 24 ore</p>'}
          </div>
        `).join('')}

        <hr>
        <p><small>Report generato automaticamente da Raitac Monitor - ${now.format('DD/MM/YYYY HH:mm')}</small></p>
      </body>
      </html>
    `;

    // Text version
    const text = `
REPORT MONITORAGGIO RAITAC - ${now.format('DD/MM/YYYY HH:mm')}

RIEPILOGO GENERALE:
- Dispositivi Online: ${onlineCount}
- Dispositivi Offline: ${offlineCount}
- Totale Dispositivi: ${devices.length}
- Percentuale Uptime: ${((onlineCount / devices.length) * 100).toFixed(1)}%

DETTAGLIO DISPOSITIVI:
${deviceStats.map(device => `
${device.name} (${device.status.toUpperCase()})
- IP: ${device.ip}
- Tipo: ${device.type.toUpperCase()}
${device.stats ? `- Controlli 24h: ${device.stats.total_checks} (Successo: ${device.stats.successful_checks})` : ''}
`).join('')}

Report generato automaticamente da Raitac Monitor
    `;

    return { html, text };
  }

  /**
   * Testa la configurazione Telegram
   */
  async testTelegram() {
    if (!config.telegram.chatId) {
      return false;
    }

    try {
      const telegramBotService = require('./telegramBotService');
      const success = await telegramBotService.sendMessage(
        config.telegram.chatId, 
        '🧪 Test configurazione Telegram - Raitac Monitor funzionante!'
      );
      return success;
    } catch (error) {
      logger.error('Test Telegram fallito:', error);
      return false;
    }
  }

  /**
   * Testa la configurazione Email
   */
  async testEmail() {
    return await this.sendEmail(
      '🧪 Test Email - Raitac Monitor',
      '<h1>Test Email Raitac Monitor</h1><p>Configurazione email funzionante!</p>',
      'Test Email Raitac Monitor - Configurazione email funzionante!'
    );
  }
}

module.exports = new NotificationService();
