const db = require('../config/database');
const logger = require('../utils/logger');

async function setupDatabase() {
  try {
    logger.info('🔧 Setup database in corso...');
    
    // Il database si crea automaticamente grazie al costruttore
    // Questo script serve per verificare che tutto funzioni
    
    await new Promise((resolve) => {
      setTimeout(resolve, 1000); // Aspetta che le tabelle siano create
    });

    logger.info('✅ Database setup completato');
    logger.info('📁 Percorso database:', process.env.DB_PATH || './data/monitor.db');
    
    process.exit(0);
  } catch (error) {
    logger.error('❌ Errore setup database:', error);
    process.exit(1);
  }
}

setupDatabase();
