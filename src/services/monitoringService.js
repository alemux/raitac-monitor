const ping = require('ping');
const { OPCUAClient } = require('node-opcua');
const Client = require('ftp');
const config = require('../config/config');
const logger = require('../utils/logger');
const db = require('../config/database');

class MonitoringService {
  constructor() {
    this.isRunning = false;
    this.checkInterval = null;
    this.activeChecks = new Map(); // Per evitare controlli multipli simultanei
  }

  /**
   * Avvia il monitoraggio periodico
   */
  startMonitoring() {
    if (this.isRunning) {
      logger.warn('Monitoraggio già in esecuzione');
      return;
    }

    logger.info(`Avvio monitoraggio con intervallo ${config.monitoring.checkInterval}ms`);
    this.isRunning = true;

    // Esegui prima verifica immediata
    this.performMonitoringCycle();

    // Pianifica verifiche periodiche
    this.checkInterval = setInterval(() => {
      this.performMonitoringCycle();
    }, config.monitoring.checkInterval);
  }

  /**
   * Ferma il monitoraggio
   */
  stopMonitoring() {
    if (!this.isRunning) {
      logger.warn('Monitoraggio non in esecuzione');
      return;
    }

    logger.info('Arresto monitoraggio');
    this.isRunning = false;

    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  /**
   * Esegue un ciclo completo di monitoraggio
   */
  async performMonitoringCycle() {
    try {
      const deviceService = require('./deviceService');
      const devices = await deviceService.getDevices();
      
      logger.debug(`Inizio ciclo monitoraggio per ${devices.length} dispositivi`);

      // Esegui controlli in parallelo ma con limite
      const checkPromises = devices.map(device => this.checkDevice(device));
      await Promise.allSettled(checkPromises);

      logger.debug('Ciclo monitoraggio completato');
    } catch (error) {
      logger.error('Errore nel ciclo di monitoraggio:', error);
    }
  }

  /**
   * Controlla un singolo dispositivo
   */
  async checkDevice(device) {
    const checkKey = `device_${device.id}`;
    
    // Evita controlli multipli simultanei per lo stesso dispositivo
    if (this.activeChecks.has(checkKey)) {
      logger.debug(`Controllo già in corso per dispositivo ${device.name}`);
      return;
    }

    this.activeChecks.set(checkKey, true);

    try {
      logger.debug(`Controllo dispositivo: ${device.name} (${device.ip})`);
      
      const results = {};

      // Controllo ping (sempre fatto)
      results.ping = await this.checkPing(device);

      // Controlli specifici per tipo
      if (device.type === 'opcua') {
        results.opcua = await this.checkOpcua(device);
      } else if (device.type === 'ftp') {
        results.ftp = await this.checkFtp(device);
      }

      // Determina stato finale del dispositivo
      const overallStatus = this.determineOverallStatus(results);
      
      // Ottieni lo stato precedente per le notifiche incrementali
      const previousDevice = await db.getDeviceById(device.id);
      const previousStatus = previousDevice ? previousDevice.status : 'unknown';
      const lastNotifiedStatus = previousDevice ? previousDevice.last_notified_status : null;

      // Aggiorna database
      const statusChanged = previousStatus !== overallStatus;
      const shouldNotify = this.shouldSendNotification(previousStatus, overallStatus, lastNotifiedStatus);

      if (shouldNotify) {
        // Aggiorna stato e marca come notificato
        await db.updateDeviceStatusWithNotification(device.id, overallStatus, overallStatus);
        
      // Invia notifica
      await this.handleDeviceAlert(device, results, statusChanged ? 'status_change' : 'first_check');
        
        logger.info(`Notifica inviata per ${device.name}: ${previousStatus} → ${overallStatus}`);
      } else {
        // Aggiorna solo stato senza notifica
        await db.updateDeviceStatus(device.id, overallStatus);
      }

    } catch (error) {
      logger.error(`Errore nel controllo dispositivo ${device.name}:`, error);
      await this.logCheckResult(device.id, 'ping', 'error', 0, error.message);
    } finally {
      this.activeChecks.delete(checkKey);
    }
  }

  /**
   * Controllo ping
   */
  async checkPing(device) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      
      ping.promise.probe(device.ip, {
        timeout: config.monitoring.pingTimeout / 1000,
        min_reply: 1
      }).then((result) => {
        const duration = Date.now() - startTime;
        
        if (result.alive) {
          logger.debug(`Ping OK per ${device.name}: ${result.time}ms`);
          this.logCheckResult(device.id, 'ping', 'success', duration);
          resolve({ status: 'success', responseTime: result.time || duration });
        } else {
          logger.warn(`Ping FALLITO per ${device.name}`);
          this.logCheckResult(device.id, 'ping', 'failed', duration, 'Device non raggiungibile');
          resolve({ status: 'failed', responseTime: duration });
        }
      }).catch((error) => {
        const duration = Date.now() - startTime;
        logger.error(`Errore ping ${device.name}:`, error);
        this.logCheckResult(device.id, 'ping', 'error', duration, error.message);
        resolve({ status: 'error', responseTime: duration });
      });
    });
  }

  /**
   * Controllo OPCUA
   */
  async checkOpcua(device) {
    return new Promise(async (resolve) => {
      const startTime = Date.now();
      const client = OPCUAClient.create({});

      try {
        await client.connect(device.endpoint);
        
        const session = await client.createSession();
        
        const responseTime = Date.now() - startTime;
        
        await session.close();
        
        logger.debug(`OPCUA OK per ${device.name}: ${responseTime}ms`);
        this.logCheckResult(device.id, 'opcua', 'success', responseTime);
        resolve({ status: 'success', responseTime });

      } catch (error) {
        const duration = Date.now() - startTime;
        logger.warn(`OPCUA FALLITO per ${device.name}:`, error.message);
        this.logCheckResult(device.id, 'opcua', 'failed', duration, error.message);
        resolve({ status: 'failed', responseTime: duration });
      } finally {
        try {
          await client.disconnect();
        } catch (disconnectError) {
          // Ignora errori di disconnessione
        }
      }
    });
  }

  /**
   * Controllo FTP
   */
  async checkFtp(device) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const client = new Client();

      const timeout = setTimeout(() => {
        client.destroy();
        const duration = Date.now() - startTime;
        logger.warn(`FTP TIMEOUT per ${device.name}`);
        this.logCheckResult(device.id, 'ftp', 'failed', duration, 'Connection timeout');
        resolve({ status: 'failed', responseTime: duration });
      }, config.monitoring.ftpTimeout);

      client.on('ready', () => {
        clearTimeout(timeout);
        const duration = Date.now() - startTime;
        
        logger.debug(`FTP OK per ${device.name}: ${duration}ms`);
        this.logCheckResult(device.id, 'ftp', 'success', duration);
        
        client.end();
        resolve({ status: 'success', responseTime: duration });
      });

      client.on('error', (error) => {
        clearTimeout(timeout);
        const duration = Date.now() - startTime;
        
        logger.warn(`FTP FALLITO per ${device.name}:`, error.message);
        this.logCheckResult(device.id, 'ftp', 'failed', duration, error.message);
        
        resolve({ status: 'failed', responseTime: duration });
      });

      // Connessione FTP con credenziali
      const connectOptions = {
        host: device.ip,
        port: device.ftp_port || 21,
        timeout: config.monitoring.ftpTimeout
      };

      // Aggiungi credenziali se disponibili
      if (device.ftp_username && device.ftp_password) {
        connectOptions.user = device.ftp_username;
        connectOptions.password = device.ftp_password;
      }

      client.connect(connectOptions);
    });
  }

  /**
   * Determina lo stato complessivo del dispositivo
   */
  determineOverallStatus(results) {
    // Se ping fallisce, dispositivo offline
    if (results.ping && results.ping.status !== 'success') {
      return 'offline';
    }

    // Controlla servizi specifici
    const serviceChecks = Object.values(results).filter(result => 
      result !== results.ping
    );

    if (serviceChecks.length === 0) {
      // Solo ping richiesto e OK
      return 'online';
    }

    // Se almeno un servizio fallisce, dispositivo problematico
    const failedServices = serviceChecks.filter(check => 
      check.status !== 'success'
    );

    return failedServices.length > 0 ? 'offline' : 'online';
  }

  /**
   * Aggiorna lo stato del dispositivo nel database
   */
  async updateDeviceStatus(deviceId, status, results) {
    try {
      await db.updateDeviceStatus(deviceId, status);
      logger.debug(`Stato aggiornato per dispositivo ${deviceId}: ${status}`);
    } catch (error) {
      logger.error(`Errore aggiornamento stato dispositivo ${deviceId}:`, error);
    }
  }

  /**
   * Registra il risultato di un controllo
   */
  async logCheckResult(deviceId, checkType, status, responseTime, errorMessage = null) {
    try {
      await db.insertMonitoringLog({
        device_id: deviceId,
        check_type: checkType,
        status,
        response_time: responseTime,
        error_message: errorMessage
      });
    } catch (error) {
      logger.error(`Errore registrazione log controllo:`, error);
    }
  }

  /**
   * Determina se inviare una notifica basandosi sui criteri incrementali
   */
  shouldSendNotification(previousStatus, currentStatus, lastNotifiedStatus) {
    // Se è il primo controllo (previousStatus è 'unknown' e lastNotifiedStatus è null)
    if (previousStatus === 'unknown' && lastNotifiedStatus === null) {
      return true; // Notifica sempre al primo controllo
    }

    // Se lo stato è cambiato e diverso dall'ultimo stato notificato
    if (previousStatus !== currentStatus && currentStatus !== lastNotifiedStatus) {
      return true; // Stato cambiato e non ancora notificato
    }

    // Non notificare se lo stato è lo stesso dell'ultima notifica
    // o se lo stato non è cambiato
    return false;
  }

  /**
   * Gestisce gli alert per dispositivi con problemi
   */
  async handleDeviceAlert(device, results, notificationType = 'status_change') {
    try {
      const notificationService = require('./notificationService');
      
      // Crea messaggio di alert
      const alertMessage = this.createAlertMessage(device, results, notificationType);
      
      // Invia notifica Telegram immediata
      await notificationService.sendTelegramAlert(device, alertMessage);
      
      logger.info(`Alert inviato per dispositivo ${device.name}: ${alertMessage}`);
    } catch (error) {
      logger.error(`Errore nell'invio alert per ${device.name}:`, error);
    }
  }

  /**
   * Crea messaggio di alert
   */
  createAlertMessage(device, results, notificationType = 'status_change') {
    // Determina se è stato riconnesso o disconnesso
    const currentStatus = this.determineOverallStatus(results);
    let statusIcon, statusText;
    
    if (currentStatus === 'online') {
      statusIcon = '✅';
      statusText = 'ONLINE';
    } else {
      statusIcon = '❌';
      statusText = 'OFFLINE';
    }

    let message = `🚨 ALERT DISPOSITIVO ${statusIcon}\n`;
    message += `📱 ${device.name} - ${statusText}\n`;
    message += `🌐 IP: ${device.ip}\n`;
    message += `⏰ ${new Date().toLocaleString('it-IT')}\n\n`;

    message += `📊 STATO CONTROLLI:\n`;
    
    if (results.ping) {
      const pingStatus = results.ping.status === 'success' ? '✅' : '❌';
      message += `${pingStatus} Ping: ${results.ping.status}\n`;
    }

    if (results.opcua) {
      const opcuaStatus = results.opcua.status === 'success' ? '✅' : '❌';
      message += `${opcuaStatus} OPCUA: ${results.opcua.status}\n`;
    }

    if (results.ftp) {
      const ftpStatus = results.ftp.status === 'success' ? '✅' : '❌';
      message += `${ftpStatus} FTP: ${results.ftp.status}\n`;
    }

    return message;
  }

  /**
   * Esegue un controllo manuale per un dispositivo
   */
  async checkDeviceManual(deviceId) {
    try {
      const deviceService = require('./deviceService');
      const device = await deviceService.getDeviceById(deviceId);
      
      if (!device) {
        throw new Error(`Dispositivo ${deviceId} non trovato`);
      }

      await this.checkDevice(device);
      return true;
    } catch (error) {
      logger.error(`Errore controllo manuale dispositivo ${deviceId}:`, error);
      throw error;
    }
  }
}

module.exports = new MonitoringService();
