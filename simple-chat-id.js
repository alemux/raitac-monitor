#!/usr/bin/env node

// Metodo semplice per ottenere Chat ID usando le API di Telegram
// Funziona anche senza avviare polling del bot

require('dotenv').config();
const axios = require('axios');

async function getUpdates() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    console.log('❌ TELEGRAM_BOT_TOKEN non configurato nel file .env');
    console.log('📝 Aggiungi: TELEGRAM_BOT_TOKEN=your_bot_token_here');
    return;
  }

  console.log('🔍 Metodo alternativo per ottenere Chat ID');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');

  try {
    // Prima verifichiamo che il bot sia configurato correttamente
    console.log('🤖 Verifico configurazione bot...');
    const botResponse = await axios.get(`https://api.telegram.org/bot${botToken}/getMe`);
    
    if (botResponse.data.ok) {
      const bot = botResponse.data.result;
      console.log(`✅ Bot: ${bot.first_name} (@${bot.username})`);
      console.log('');
    } else {
      console.log('❌ Token del bot non valido');
      return;
    }

    console.log('📱 ISTRUZIONI SEMPLIFICATE:');
    console.log('1. Apri Telegram e vai al tuo bot');
    console.log('2. Scrivi "/start" o qualsiasi messaggio');
    console.log('3. Premi INVIO qui sotto per controllare gli aggiornamenti');
    console.log('4. Ripeti finché non vedi il tuo Chat ID');
    console.log('');

    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    const checkUpdates = async () => {
      try {
        const updatesResponse = await axios.get(`https://api.telegram.org/bot${botToken}/getUpdates`);
        const updates = updatesResponse.data.result;

        if (updates.length === 0) {
          console.log('⏳ Nessun messaggio trovato. Invia un messaggio al bot e premi INVIO...');
        } else {
          console.log('');
          console.log('🎉 MESSAGGI TROVATI!');
          console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

          // Mostra solo l'ultimo messaggio per ogni chat unica
          const uniqueChats = new Map();
          
          updates.forEach(update => {
            if (update.message && update.message.chat) {
              const chat = update.message.chat;
              const chatId = chat.id;
              
              if (!uniqueChats.has(chatId)) {
                uniqueChats.set(chatId, {
                  id: chatId,
                  type: chat.type,
                  title: chat.title || chat.first_name || chat.username || 'Chat privata',
                  user: update.message.from.first_name || update.message.from.username || 'Utente',
                  lastMessage: update.message.text || '[Messaggio non testuale]'
                });
              }
            }
          });

          uniqueChats.forEach(chat => {
            console.log(`👤 Utente: ${chat.user}`);
            console.log(`💬 Chat: ${chat.title}`);
            console.log(`🏷️  Tipo: ${chat.type}`);
            console.log(`🆔 CHAT ID: ${chat.id}`);
            console.log(`💭 Ultimo messaggio: ${chat.lastMessage}`);
            console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
          });

          console.log('');
          console.log('📋 AGGIUNGI QUESTA RIGA AL TUO FILE .env:');
          if (uniqueChats.size === 1) {
            const chatId = Array.from(uniqueChats.keys())[0];
            console.log(`TELEGRAM_CHAT_ID=${chatId}`);
          } else {
            console.log('# Scegli uno dei Chat ID sopra');
            uniqueChats.forEach(chat => {
              console.log(`TELEGRAM_CHAT_ID=${chat.id}  # ${chat.title}`);
            });
          }
          console.log('');
          console.log('✅ Chat ID trovato! Puoi chiudere questo script.');
          rl.close();
          process.exit(0);
        }
      } catch (error) {
        console.log('❌ Errore nel recupero aggiornamenti:', error.message);
      }

      rl.question('Premi INVIO per controllare di nuovo (Ctrl+C per uscire): ', checkUpdates);
    };

    await checkUpdates();

  } catch (error) {
    console.error('❌ Errore:', error.message);
    if (error.response && error.response.status === 401) {
      console.log('💡 Token del bot non valido. Verifica il TELEGRAM_BOT_TOKEN');
    }
  }
}

getUpdates();
