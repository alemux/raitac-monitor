const axios = require('axios');
const config = require('../config/config');
const logger = require('../utils/logger');
const db = require('../config/database');

class DeviceService {
  constructor() {
    this.serviceUrl = config.devicesService.url;
    this.token = config.devicesService.token;
  }

  /**
   * Carica l'elenco dei dispositivi dal webservice esterno
   */
  async loadDevicesFromService() {
    try {
      const fullUrl = `${this.serviceUrl}?token=${this.token}`;
      logger.info('Caricamento dispositivi dal webservice esterno', { url: this.serviceUrl });
      
      const response = await axios.get(fullUrl, {
        timeout: config.devicesService.timeout,
        validateStatus: function (status) {
          return status >= 200 && status < 300;
        }
      });

      const responseData = response.data;
      
      // Verifica formato risposta
      if (!responseData || responseData.status !== 200 || !Array.isArray(responseData.data)) {
        throw new Error('Formato risposta webservice non valido');
      }

      const devices = responseData.data;
      logger.info(`Caricati ${devices.length} dispositivi dal webservice`);
      
      // Aggiorna il database locale con i nuovi dispositivi
      await this.syncDevicesToDatabase(devices);
      
      return devices;
    } catch (error) {
      logger.error('Errore nel caricamento dispositivi dal webservice:', {
        error: error.message,
        url: this.serviceUrl,
        status: error.response?.status,
        statusText: error.response?.statusText
      });
      throw error;
    }
  }

  /**
   * Sincronizza i dispositivi dal webservice al database locale
   */
  async syncDevicesToDatabase(devices) {
    try {
      const existingDevices = await db.getDevices();
      const existingDeviceMap = new Map(existingDevices.map(d => [d.ip, d]));

      for (const deviceData of devices) {
        const normalizedDevice = this.validateDeviceData(deviceData);
        
        if (existingDeviceMap.has(normalizedDevice.ip)) {
          // Aggiorna dispositivo esistente se necessario
          const existing = existingDeviceMap.get(normalizedDevice.ip);
          if (existing.name !== normalizedDevice.name || existing.type !== normalizedDevice.type || 
              existing.endpoint !== normalizedDevice.endpoint || existing.ftp_port !== normalizedDevice.ftp_port ||
              existing.ftp_username !== normalizedDevice.ftp_username || existing.ftp_password !== normalizedDevice.ftp_password) {
            // Aggiorna dispositivo esistente
            await db.updateDevice(existing.id, normalizedDevice);
            logger.info(`Dispositivo esistente aggiornato: ${normalizedDevice.name} (${normalizedDevice.ip})`);
          }
        } else {
          // Inserisci nuovo dispositivo
          await db.insertDevice(normalizedDevice);
          logger.info(`Nuovo dispositivo aggiunto: ${normalizedDevice.name} (${normalizedDevice.ip})`);
        }
      }
    } catch (error) {
      logger.error('Errore nella sincronizzazione dispositivi:', error);
      throw error;
    }
  }

  /**
   * Valida e normalizza i dati del dispositivo secondo il formato Raitac
   */
  validateDeviceData(deviceData) {
    const { 
      idtool, 
      label, 
      tipo, 
      ftp, 
      ftp_url, 
      ftp_port, 
      ftp_username, 
      ftp_password, 
      amada, 
      amada_url, 
      stato 
    } = deviceData;

    // Validazione campi obbligatori
    if (!label || !ftp_url) {
      throw new Error(`Dispositivo non valido: label o ftp_url mancanti - ${JSON.stringify(deviceData)}`);
    }

    // Validazione IP
    if (!this.isValidIP(ftp_url)) {
      throw new Error(`IP non valido: ${ftp_url}`);
    }

    // Determina tipo di dispositivo e endpoint
    let deviceType, endpoint, ftpPort, ftpUsername, ftpPwd;
    
    if (ftp === 1) {
      // Dispositivo FTP
      deviceType = 'ftp';
      endpoint = null;
      ftpPort = parseInt(ftp_port) || 21;
      ftpUsername = ftp_username || '';
      ftpPwd = ftp_password || '';
    } else {
      // Dispositivo OPCUA (tipo=1 significa OPCUA)
      deviceType = 'opcua';
      endpoint = `opc.tcp://${ftp_url}:${config.opcua.port}`;
      ftpPort = 21; // Default
      ftpUsername = null;
      ftpPwd = null;
    }

    return {
      idtool: idtool,
      name: label.toString().trim(),
      ip: ftp_url.toString().trim(),
      type: deviceType,
      endpoint: endpoint,
      ftp_port: ftpPort,
      ftp_username: ftpUsername,
      ftp_password: ftpPwd,
      amada: amada,
      amada_url: amada_url,
      stato_originale: stato
    };
  }

  /**
   * Valida formato IP
   */
  isValidIP(ip) {
    const ipRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    return ipRegex.test(ip);
  }

  /**
   * Ottiene tutti i dispositivi dal database locale
   */
  async getDevices() {
    try {
      return await db.getDevices();
    } catch (error) {
      logger.error('Errore nel recupero dispositivi dal database:', error);
      throw error;
    }
  }

  /**
   * Ottiene un dispositivo per ID
   */
  async getDeviceById(id) {
    try {
      return await db.getDeviceById(id);
    } catch (error) {
      logger.error(`Errore nel recupero dispositivo ${id}:`, error);
      throw error;
    }
  }
}

module.exports = new DeviceService();
