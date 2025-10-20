#!/usr/bin/env node

// Test script per verificare il bot Telegram

require('dotenv').config();
const config = require('./src/config/config');

console.log('🤖 Test Bot Telegram Raitac Monitor');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

// Verifica configurazione
if (!config.telegram.botToken) {
  console.log('❌ TELEGRAM_BOT_TOKEN non configurato');
  console.log('📝 Aggiungi nel file .env:');
  console.log('TELEGRAM_BOT_TOKEN=your_bot_token_here');
  process.exit(1);
}

if (!config.telegram.chatId) {
  console.log('❌ TELEGRAM_CHAT_ID non configurato');
  console.log('📝 Aggiungi nel file .env:');
  console.log('TELEGRAM_CHAT_ID=your_chat_id_here');
  console.log('');
  console.log('💡 Usa uno di questi script per ottenere la Chat ID:');
  console.log('   node get-telegram-chat-id.js');
  console.log('   node simple-chat-id.js');
  process.exit(1);
}

console.log('✅ Configurazione trovata!');
console.log(`🤖 Bot Token: ${config.telegram.botToken.substring(0, 20)}...`);
console.log(`💬 Chat ID: ${config.telegram.chatId}`);
console.log('');

// Test inizializzazione bot service
console.log('🧪 Test inizializzazione bot service...');

try {
  const telegramBotService = require('./src/services/telegramBotService');
  
  const initialized = telegramBotService.initialize();
  
  if (initialized) {
    console.log('✅ Bot Telegram inizializzato con successo!');
    console.log('');
    console.log('🎮 Comandi disponibili:');
    console.log('   /start - Messaggio di benvenuto');
    console.log('   /help - Lista comandi');
    console.log('   /status - Stato sistema');
    console.log('   /devices - Lista dispositivi');
    console.log('   /check <ID> - Controllo manuale');
    console.log('');
    console.log('💡 Vai su Telegram e testa i comandi!');
    console.log('⏹️  Premi Ctrl+C per fermare il test');
    
    // Mantieni il processo attivo per testare i comandi
    process.on('SIGINT', () => {
      console.log('\n🛑 Fermata test bot...');
      telegramBotService.stopPolling();
      process.exit(0);
    });
    
  } else {
    console.log('❌ Errore nell\'inizializzazione del bot');
    process.exit(1);
  }
  
} catch (error) {
  console.error('❌ Errore:', error.message);
  process.exit(1);
}
