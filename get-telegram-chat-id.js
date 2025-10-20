#!/usr/bin/env node

// Script per recuperare la Chat ID di Telegram
// Assicurati di avere configurato TELEGRAM_BOT_TOKEN nel file .env

require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

async function getTelegramChatId() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    console.log('❌ TELEGRAM_BOT_TOKEN non configurato nel file .env');
    console.log('📝 Aggiungi la seguente riga nel tuo file .env:');
    console.log('TELEGRAM_BOT_TOKEN=your_bot_token_here');
    return;
  }

  console.log('🤖 Connessione al bot Telegram...');
  
  try {
    const bot = new TelegramBot(botToken, { polling: true });
    
    console.log('✅ Bot configurato correttamente!');
    console.log('');
    console.log('📱 ISTRUZIONI:');
    console.log('1. Apri Telegram e cerca il nome del tuo bot');
    console.log('2. Avvia una conversazione scrivendo "/start"');
    console.log('3. Scrivi un qualsiasi messaggio (es: "ciao")');
    console.log('4. Lo script mostrerà la Chat ID');
    console.log('');
    console.log('⏳ In attesa di messaggi... (premi Ctrl+C per uscire)');

    bot.on('message', (msg) => {
      const chatId = msg.chat.id;
      const chatType = msg.chat.type;
      const userName = msg.from.first_name || msg.from.username || 'Utente';
      const chatTitle = msg.chat.title || msg.chat.first_name || 'Chat privata';

      console.log('');
      console.log('🎉 MESSAGGIO RICEVUTO!');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log(`👤 Utente: ${userName}`);
      console.log(`💬 Chat: ${chatTitle}`);
      console.log(`🏷️  Tipo: ${chatType}`);
      console.log(`🆔 Chat ID: ${chatId}`);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('');
      console.log('📋 AGGIUNGI QUESTA RIGA AL TUO FILE .env:');
      console.log(`TELEGRAM_CHAT_ID=${chatId}`);
      console.log('');
      console.log('✅ Chat ID trovato! Ora puoi fermare lo script (Ctrl+C)');
    });

    bot.on('polling_error', (error) => {
      console.error('❌ Errore polling:', error.message);
      if (error.response && error.response.statusCode === 401) {
        console.log('💡 Verifica che il TELEGRAM_BOT_TOKEN sia corretto');
      }
    });

    // Gestione chiusura graceful
    process.on('SIGINT', () => {
      console.log('\n👋 Chiusura script...');
      bot.stopPolling();
      process.exit(0);
    });

  } catch (error) {
    console.error('❌ Errore:', error.message);
    if (error.message.includes('401')) {
      console.log('💡 Token del bot non valido. Verifica il TELEGRAM_BOT_TOKEN');
    }
  }
}

// Funzione alternativa per ottenere le info del bot
async function getBotInfo() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    console.log('❌ TELEGRAM_BOT_TOKEN non configurato');
    return;
  }

  try {
    console.log('🤖 Recupero informazioni del bot...');
    
    const response = await axios.get(`https://api.telegram.org/bot${botToken}/getMe`);
    const botInfo = response.data;
    
    if (botInfo.ok) {
      console.log('✅ Bot configurato correttamente!');
      console.log(`🤖 Nome: ${botInfo.result.first_name}`);
      console.log(`👤 Username: @${botInfo.result.username}`);
      console.log(`🆔 ID Bot: ${botInfo.result.id}`);
      console.log('');
      console.log('💬 Ora puoi impostare TELEGRAM_CHAT_ID usando lo script principale');
    } else {
      console.log('❌ Errore nel recupero info bot:', botInfo.description);
    }
  } catch (error) {
    console.error('❌ Errore:', error.message);
  }
}

// Mostra le opzioni
const args = process.argv.slice(2);

if (args.includes('--bot-info') || args.includes('-i')) {
  getBotInfo();
} else {
  console.log('🔍 Script per recuperare Chat ID Telegram');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  getBotInfo().then(() => {
    console.log('');
    console.log('🚀 Avvio monitoraggio messaggi...');
    getTelegramChatId();
  });
}

