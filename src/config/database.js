const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

class Database {
  constructor() {
    this.db = null;
    this.dbPath = process.env.DB_PATH || './data/monitor.db';
    this.init();
  }

  init() {
    // Crea directory data se non esiste
    const dataDir = path.dirname(this.dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    this.db = new sqlite3.Database(this.dbPath, (err) => {
      if (err) {
        console.error('Errore connessione database:', err.message);
      } else {
        console.log('Connesso al database SQLite');
        this.createTables();
      }
    });
  }

  createTables() {
    // Assicuriamoci che le tabelle siano create in sequenza
    this.db.serialize(() => {
      // Tabella dispositivi
      this.db.run(`
        CREATE TABLE IF NOT EXISTS devices (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          idtool INTEGER,
          name TEXT NOT NULL,
          ip TEXT NOT NULL,
          type TEXT NOT NULL CHECK(type IN ('opcua', 'ftp', 'ping_only')),
          endpoint TEXT,
          ftp_port INTEGER DEFAULT 21,
          ftp_username TEXT,
          ftp_password TEXT,
          status TEXT DEFAULT 'unknown' CHECK(status IN ('online', 'offline', 'unknown')),
          last_notified_status TEXT DEFAULT NULL,
          last_check DATETIME,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Tabella log monitoraggio
      this.db.run(`
        CREATE TABLE IF NOT EXISTS monitoring_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          device_id INTEGER,
          check_type TEXT NOT NULL CHECK(check_type IN ('ping', 'opcua', 'ftp')),
          status TEXT NOT NULL CHECK(status IN ('success', 'failed', 'error')),
          response_time INTEGER,
          error_message TEXT,
          checked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (device_id) REFERENCES devices (id)
        )
      `);

      // Tabella notifiche inviate
      this.db.run(`
        CREATE TABLE IF NOT EXISTS notifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          device_id INTEGER,
          type TEXT NOT NULL CHECK(type IN ('telegram', 'email', 'daily_report')),
          message TEXT NOT NULL,
          sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          status TEXT DEFAULT 'sent' CHECK(status IN ('sent', 'failed')),
          FOREIGN KEY (device_id) REFERENCES devices (id)
        )
      `);

      // Indici per performance
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_monitoring_logs_device_id ON monitoring_logs(device_id)`);
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_monitoring_logs_checked_at ON monitoring_logs(checked_at)`);
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_notifications_sent_at ON notifications(sent_at)`);

      // Migrazione database dopo aver creato le tabelle
      this.migrateDatabase();
    });
  }

  migrateDatabase() {
    // Verifica se le tabelle esistono prima di fare migrazioni
    this.db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='devices'", [], (err, row) => {
      if (err || !row) {
        console.warn('Tabella devices non trovata, migrazione saltata');
        return;
      }

      // Aggiungi colonne mancanti per dispositivi se non esistono
      const migrations = [
        'ALTER TABLE devices ADD COLUMN idtool INTEGER',
        'ALTER TABLE devices ADD COLUMN ftp_username TEXT', 
        'ALTER TABLE devices ADD COLUMN ftp_password TEXT',
        'ALTER TABLE devices ADD COLUMN last_notified_status TEXT DEFAULT NULL'
      ];

      migrations.forEach(sql => {
        this.db.run(sql, (err) => {
          // Ignora errori se la colonna esiste già
          if (err && !err.message.includes('duplicate column name')) {
            console.warn('Migration warning:', err.message);
          }
        });
      });
    });
  }

  // Metodi per operazioni CRUD
  getDevices() {
    return new Promise((resolve, reject) => {
      this.db.all("SELECT * FROM devices ORDER BY created_at DESC", [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  getDeviceById(id) {
    return new Promise((resolve, reject) => {
      this.db.get("SELECT * FROM devices WHERE id = ?", [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  insertDevice(device) {
    return new Promise((resolve, reject) => {
      const { idtool, name, ip, type, endpoint, ftp_port, ftp_username, ftp_password } = device;
      this.db.run(
        `INSERT INTO devices (idtool, name, ip, type, endpoint, ftp_port, ftp_username, ftp_password) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [idtool, name, ip, type, endpoint, ftp_port || 21, ftp_username, ftp_password],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  updateDevice(id, device) {
    return new Promise((resolve, reject) => {
      const { idtool, name, ip, type, endpoint, ftp_port, ftp_username, ftp_password } = device;
      this.db.run(
        `UPDATE devices SET 
         idtool = ?, name = ?, ip = ?, type = ?, endpoint = ?, 
         ftp_port = ?, ftp_username = ?, ftp_password = ?, 
         updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [idtool, name, ip, type, endpoint, ftp_port || 21, ftp_username, ftp_password, id],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }

  updateDeviceStatus(id, status, lastNotifiedStatus = null) {
    return new Promise((resolve, reject) => {
      this.db.run(
        "UPDATE devices SET status = ?, last_check = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [status, id],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }

  updateDeviceStatusWithNotification(id, status, lastNotifiedStatus) {
    return new Promise((resolve, reject) => {
      this.db.run(
        "UPDATE devices SET status = ?, last_notified_status = ?, last_check = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [status, lastNotifiedStatus, id],
        function(err) {
          if (err) reject(err);
          else resolve(this.changes);
        }
      );
    });
  }

  insertMonitoringLog(log) {
    return new Promise((resolve, reject) => {
      const { device_id, check_type, status, response_time, error_message } = log;
      this.db.run(
        `INSERT INTO monitoring_logs (device_id, check_type, status, response_time, error_message) 
         VALUES (?, ?, ?, ?, ?)`,
        [device_id, check_type, status, response_time, error_message],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  insertNotification(notification) {
    return new Promise((resolve, reject) => {
      const { device_id, type, message, status } = notification;
      this.db.run(
        `INSERT INTO notifications (device_id, type, message, status) VALUES (?, ?, ?, ?)`,
        [device_id, type, message, status || 'sent'],
        function(err) {
          if (err) reject(err);
          else resolve(this.lastID);
        }
      );
    });
  }

  getMonitoringLogs(deviceId, limit = 100, days = 90) {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT * FROM monitoring_logs 
         WHERE device_id = ? AND checked_at >= datetime('now', '-${days} days')
         ORDER BY checked_at DESC LIMIT ?`,
        [deviceId, limit],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  getRecentMonitoringLogs(limit = 1000, days = 90) {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT ml.*, d.name as device_name, d.ip as device_ip
         FROM monitoring_logs ml
         JOIN devices d ON ml.device_id = d.id
         WHERE ml.checked_at >= datetime('now', '-${days} days')
         ORDER BY ml.checked_at DESC LIMIT ?`,
        [limit],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  getDeviceStatistics(deviceId, days = 7) {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT 
           COUNT(*) as total_checks,
           SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful_checks,
           AVG(CASE WHEN status = 'success' THEN response_time ELSE NULL END) as avg_response_time,
           MAX(checked_at) as last_check
         FROM monitoring_logs 
         WHERE device_id = ? AND checked_at >= datetime('now', '-${days} days')`,
        [deviceId],
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
  }

  close() {
    if (this.db) {
      this.db.close((err) => {
        if (err) {
          console.error('Errore chiusura database:', err.message);
        } else {
          console.log('Database chiuso');
        }
      });
    }
  }
}

module.exports = new Database();
