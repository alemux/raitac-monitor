const TelegramBot = require('node-telegram-bot-api');
const config = require('../config/config');
const logger = require('../utils/logger');
const db = require('../config/database');

class TelegramBotService {
  constructor() {
    this.bot = null;
    this.chatId = config.telegram.chatId;
    this.isPolling = false;
  }

  /**
   * Inizializza il bot Telegram con polling
   */
  initialize() {
    if (!config.telegram.botToken) {
      logger.warn('Token Telegram non configurato - bot interattivo disabilitato');
      return false;
    }

    try {
      this.bot = new TelegramBot(config.telegram.botToken, { polling: true });
      this.isPolling = true;
      
      this.setupCommands();
      logger.info('Bot Telegram inizializzato con comandi interattivi');
      
      return true;
    } catch (error) {
      logger.error('Errore inizializzazione bot Telegram:', error);
      return false;
    }
  }

  /**
   * Configura i comandi del bot
   */
  setupCommands() {
    // Comando /start
    this.bot.onText(/\/start/, (msg) => {
      const chatId = msg.chat.id;
      const welcomeMessage = `
🤖 *Raitac Monitor Bot*

Benvenuto! Questo bot ti permette di controllare il sistema di monitoraggio.

📋 *Comandi disponibili:*
/help - Mostra questo menu
/status - Stato generale sistema
/devices - Lista dispositivi
/check (ID) - Controllo manuale dispositivo
/reload - Ricarica dispositivi dal webservice
/report - Invia report giornaliero
/test - Test connessione email
/logs (ID) - Log recenti dispositivo

Esempio: \`/check 1\` per controllare il dispositivo con ID 1
      `;
      
      this.bot.sendMessage(chatId, welcomeMessage, { parse_mode: 'Markdown' });
    });

    // Comando /help
    this.bot.onText(/\/help/, (msg) => {
      const chatId = msg.chat.id;
      const helpMessage = `
🔧 *Comandi del Bot Raitac Monitor*

/status - Stato generale del sistema
/devices - Lista tutti i dispositivi monitorati
/check <ID> - Forza controllo dispositivo (es: /check 1)
/reload - Ricarica lista dispositivi dal webservice
/report - Invia report giornaliero via email
/test - Test invio email
/logs <ID> - Mostra log recenti dispositivo (es: /logs 1)

*Note:*
- Sostituisci <ID> con l'ID numerico del dispositivo
- Usa il comando /devices per vedere gli ID disponibili
      `;
      
      this.bot.sendMessage(chatId, helpMessage, { parse_mode: 'Markdown' });
    });

    // Comando /status - Stato generale
    this.bot.onText(/\/status/, async (msg) => {
      const chatId = msg.chat.id;
      
      try {
        const deviceService = require('./deviceService');
        const devices = await deviceService.getDevices();
        const onlineDevices = devices.filter(d => d.status === 'online').length;
        const offlineDevices = devices.filter(d => d.status === 'offline').length;
        const unknownDevices = devices.filter(d => d.status === 'unknown').length;
        
        const uptime = Math.round(process.uptime() / 60); // minuti
        
        const statusMessage = `
📊 *STATO SISTEMA*

🤖 Bot: ✅ Attivo
🖥️ Server: ✅ Online (${uptime} min)
📱 Totale dispositivi: ${devices.length}
🟢 Online: ${onlineDevices}
🔴 Offline: ${offlineDevices}
🟡 Sconosciuto: ${unknownDevices}
📈 Uptime: ${onlineDevices > 0 ? Math.round((onlineDevices / devices.length) * 100) : 0}%

Ultimo check: ${new Date().toLocaleString('it-IT')}
        `;
        
        this.bot.sendMessage(chatId, statusMessage, { parse_mode: 'Markdown' });
        
      } catch (error) {
        logger.error('Errore comando /status:', error);
        this.bot.sendMessage(chatId, '❌ Errore nel recupero stato sistema');
      }
    });

    // Comando /devices - Lista dispositivi
    this.bot.onText(/\/devices/, async (msg) => {
      const chatId = msg.chat.id;
      
      try {
        const deviceService = require('./deviceService');
        const devices = await deviceService.getDevices();
        
        if (devices.length === 0) {
          this.bot.sendMessage(chatId, '📋 Nessun dispositivo configurato');
          return;
        }

        let message = '📋 *DISPOSITIVI MONITORATI*\n\n';
        
        devices.forEach(device => {
          const statusIcon = device.status === 'online' ? '🟢' : 
                           device.status === 'offline' ? '🔴' : '🟡';
          
          const typeIcon = device.type === 'ftp' ? '📁' : 
                          device.type === 'opcua' ? '🔗' : '🏓';
          
          const lastCheck = device.last_check ? 
            new Date(device.last_check).toLocaleString('it-IT') : 
            'Mai eseguito';
          
          message += `${statusIcon} *${device.name}*\n`;
          message += `   ID: ${device.id} | ${typeIcon} ${device.type.toUpperCase()}\n`;
          message += `   IP: \`${device.ip}\`\n`;
          message += `   Ultimo check: ${lastCheck}\n\n`;
        });
        
        message += `💡 Usa \`/check <ID>\` per controllare un dispositivo`;
        
        // Telegram ha limite di 4096 caratteri per messaggio
        if (message.length > 4000) {
          const chunks = this.splitMessage(message, 4000);
          for (const chunk of chunks) {
            await this.bot.sendMessage(chatId, chunk, { parse_mode: 'Markdown' });
          }
        } else {
          this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
        }
        
      } catch (error) {
        logger.error('Errore comando /devices:', error);
        this.bot.sendMessage(chatId, '❌ Errore nel recupero dispositivi');
      }
    });

    // Comando /check - Controllo manuale dispositivo
    this.bot.onText(/\/check\s+(\d+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const deviceId = parseInt(match[1]);
      
      try {
        const deviceService = require('./deviceService');
        const monitoringService = require('./monitoringService');
        
        const device = await deviceService.getDeviceById(deviceId);
        
        if (!device) {
          this.bot.sendMessage(chatId, `❌ Dispositivo con ID ${deviceId} non trovato`);
          return;
        }

        // Invia messaggio di inizio controllo
        const startingMessage = `🔍 Controllo manuale avviato per *${device.name}*...\nIP: \`${device.ip}\``;
        await this.bot.sendMessage(chatId, startingMessage, { parse_mode: 'Markdown' });
        
        // Esegui controllo
        await monitoringService.checkDeviceManual(deviceId);
        
        // Recupera stato aggiornato
        const updatedDevice = await deviceService.getDeviceById(deviceId);
        const statusIcon = updatedDevice.status === 'online' ? '✅' : '❌';
        
        const resultMessage = `${statusIcon} Controllo completato per *${updatedDevice.name}*\nStatus: ${updatedDevice.status.toUpperCase()}\nUltimo check: ${new Date().toLocaleString('it-IT')}`;
        
        this.bot.sendMessage(chatId, resultMessage, { parse_mode: 'Markdown' });
        
      } catch (error) {
        logger.error(`Errore controllo manuale dispositivo ${deviceId}:`, error);
        this.bot.sendMessage(chatId, `❌ Errore nel controllo dispositivo ${deviceId}`);
      }
    });

    // Comando /reload - Ricarica dispositivi
    this.bot.onText(/\/reload/, async (msg) => {
      const chatId = msg.chat.id;
      
      try {
        await this.bot.sendMessage(chatId, '🔄 Ricaricamento dispositivi dal webservice...');
        
        const deviceService = require('./deviceService');
        const devices = await deviceService.loadDevicesFromService();
        
        const message = `✅ Dispositivi ricaricati!\n📊 Totale: ${devices.length} dispositivi aggiornati`;
        this.bot.sendMessage(chatId, message);
        
      } catch (error) {
        logger.error('Errore comando /reload:', error);
        this.bot.sendMessage(chatId, `❌ Errore nel ricaricamento dispositivi: ${error.message}`);
      }
    });

    // Comando /report - Invia report giornaliero
    this.bot.onText(/\/report/, async (msg) => {
      const chatId = msg.chat.id;
      
      try {
        await this.bot.sendMessage(chatId, '📧 Invio report giornaliero...');
        
        const notificationService = require('./notificationService');
        const success = await notificationService.sendDailyReport();
        
        if (success) {
          this.bot.sendMessage(chatId, '✅ Report giornaliero inviato via email');
        } else {
          this.bot.sendMessage(chatId, '❌ Errore nell\'invio del report');
        }
        
      } catch (error) {
        logger.error('Errore comando /report:', error);
        this.bot.sendMessage(chatId, `❌ Errore nell'invio report: ${error.message}`);
      }
    });

    // Comando /test - Test email
    this.bot.onText(/\/test/, async (msg) => {
      const chatId = msg.chat.id;
      
      try {
        await this.bot.sendMessage(chatId, '🧪 Test configurazione email...');
        
        const notificationService = require('./notificationService');
        const success = await notificationService.testEmail();
        
        if (success) {
          this.bot.sendMessage(chatId, '✅ Test email completato con successo');
        } else {
          this.bot.sendMessage(chatId, '❌ Test email fallito - verifica configurazione SMTP');
        }
        
      } catch (error) {
        logger.error('Errore comando /test:', error);
        this.bot.sendMessage(chatId, `❌ Errore nel test email: ${error.message}`);
      }
    });

    // Comando /logs - Log dispositivo
    this.bot.onText(/\/logs\s+(\d+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const deviceId = parseInt(match[1]);
      
      try {
        const deviceService = require('./deviceService');
        const device = await deviceService.getDeviceById(deviceId);
        
        if (!device) {
          this.bot.sendMessage(chatId, `❌ Dispositivo con ID ${deviceId} non trovato`);
          return;
        }

        const logs = await db.getMonitoringLogs(deviceId, 10, 1); // Ultimi 10 log dell'ultimo giorno
        
        if (logs.length === 0) {
          this.bot.sendMessage(chatId, `📋 Nessun log trovato per *${device.name}*`);
          return;
        }

        let message = `📋 *LOG RECENTI - ${device.name}*\n\n`;
        
        logs.slice(0, 5).forEach(log => { // Mostra solo ultimi 5 per evitare messaggi troppo lunghi
          const statusIcon = log.status === 'success' ? '✅' : 
                           log.status === 'failed' ? '❌' : '⚠️';
          const time = new Date(log.checked_at).toLocaleString('it-IT');
          
          message += `${statusIcon} *${log.check_type.toUpperCase()}*\n`;
          message += `   Time: ${time}\n`;
          message += `   Response: ${log.response_time}ms\n`;
          if (log.error_message) {
            message += `   Error: ${log.error_message.substring(0, 50)}...\n`;
          }
          message += '\n';
        });
        
        this.bot.sendMessage(chatId, message, { parse_mode: 'Markdown' });
        
      } catch (error) {
        logger.error(`Errore comando /logs ${deviceId}:`, error);
        this.bot.sendMessage(chatId, `❌ Errore nel recupero log dispositivo ${deviceId}`);
      }
    });

    // Gestione messaggi non riconosciuti
    this.bot.on('message', (msg) => {
      const chatId = msg.chat.id;
      const text = msg.text;
      
      // Ignora comandi già gestiti
      if (!text || text.startsWith('/')) {
        return;
      }
      
      // Messaggio di aiuto per comandi non riconosciuti
      this.bot.sendMessage(chatId, 
        '🤖 Comando non riconosciuto. Usa /help per vedere i comandi disponibili.'
      );
    });

    // Gestione errori
    this.bot.on('polling_error', (error) => {
      logger.error('Errore polling Telegram:', error);
    });

    this.bot.on('error', (error) => {
      logger.error('Errore bot Telegram:', error);
    });
  }

  /**
   * Splitta un messaggio lungo in più parti
   */
  splitMessage(text, maxLength = 4000) {
    const chunks = [];
    let currentChunk = '';
    
    const lines = text.split('\n');
    
    for (const line of lines) {
      if (currentChunk.length + line.length + 1 > maxLength) {
        if (currentChunk) {
          chunks.push(currentChunk);
          currentChunk = line;
        }
      } else {
        currentChunk += (currentChunk ? '\n' : '') + line;
      }
    }
    
    if (currentChunk) {
      chunks.push(currentChunk);
    }
    
    return chunks;
  }

  /**
   * Invia messaggio generico (per notifiche)
   */
  async sendMessage(chatId, message, options = {}) {
    if (!this.bot) {
      logger.warn('Bot Telegram non inizializzato');
      return false;
    }

    try {
      await this.bot.sendMessage(chatId, message, options);
      return true;
    } catch (error) {
      logger.error('Errore invio messaggio Telegram:', error);
      return false;
    }
  }

  /**
   * Ferma il polling del bot
   */
  stopPolling() {
    if (this.bot && this.isPolling) {
      this.bot.stopPolling();
      this.isPolling = false;
      logger.info('Bot Telegram polling fermato');
    }
  }

  /**
   * Riavvia il polling del bot
   */
  restartPolling() {
    if (this.bot && !this.isPolling) {
      this.bot.startPolling();
      this.isPolling = true;
      logger.info('Bot Telegram polling riavviato');
    }
  }
}

module.exports = new TelegramBotService();
