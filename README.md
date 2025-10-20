# Raitac Monitor

Sistema di monitoraggio in tempo reale per dispositivi OPCUA, FTP e ping nella rete locale.

## 🚀 Caratteristiche

- **Monitoraggio Multi-Protocollo**: Supporta OPCUA, FTP e ping
- **Notifiche in Tempo Reale**: Alert via Telegram per anomalie
- **Report Giornalieri**: Email con riepilogo stato tutti i dispositivi
- **Interfaccia Web**: Dashboard moderna con Tabler CSS
- **Database Locale**: SQLite per persistenza dati e logs
- **Sicurezza**: Configurazione sicura via variabili ambiente

## 📋 Requisiti

- Node.js >= 16.0.0
- Accesso alla rete locale con dispositivi da monitorare
- Bot Telegram configurato
- Account email SMTP

## 🛠️ Installazione

1. **Clona il repository**
   ```bash
   git clone https://github.com/alemux/raitac-monitor.git
   cd raitac-monitor
   ```

2. **Installa le dipendenze**
   ```bash
   npm install
   ```

3. **Configura le variabili ambiente**
   ```bash
   cp .env_test .env
   # Modifica .env con i tuoi valori
   ```

4. **Recupera Chat ID Telegram** (se necessario)
   ```bash
   node get-telegram-chat-id.js
   # oppure metodo più semplice:
   node simple-chat-id.js
   ```

5. **Setup del database**
   ```bash
   npm run setup
   ```

6. **Avvia l'applicazione**
   ```bash
   npm start
   ```

   Per sviluppo:
   ```bash
   npm run dev
   ```

## ⚙️ Configurazione

### File .env

Copia `.env_test` in `.env` e configura:

```env
# Webservice dispositivi Raitac
DEVICES_SERVICE_URL=url_del_tuo_webservice
DEVICES_SERVICE_TOKEN=your_token_from_raitac

# Telegram
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id

# Email SMTP
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
EMAIL_FROM=your_email@gmail.com
CONTACT_RECIPIENT=monitor@yourdomain.com

# Monitoraggio (30 minuti = 1800000ms)
CHECK_INTERVAL=1800000
PING_TIMEOUT=5000
```

### Dispositivi

I dispositivi vengono caricati automaticamente dal webservice Raitac. Il formato JSON di risposta è:

```json
{
  "status": 200,
  "txt": "Elenco dispositivi",
  "data": [
    {
      "idtool": 3,
      "label": "Segatrice D5",
      "tipo": 1,
      "ftp": 1,
      "ftp_url": "XXXX",
      "ftp_port": "21",
      "ftp_username": "XXXX",
      "ftp_password": "XXXX",
      "amada": 0,
      "amada_url": null,
      "stato": 2
    }
  ]
}
```

**Logica di riconoscimento dispositivi:**
- Se `ftp = 1`: dispositivo FTP (usa credenziali ftp_username/ftp_password)
- Se `ftp = 0`: dispositivo OPCUA (endpoint: `opc.tcp://ftp_url:4840`)
- Tutti i dispositivi vengono sempre monitorati con ping

## 🤖 Configurazione Telegram

### 1. Creazione Bot
1. Apri Telegram e cerca `@BotFather`
2. Invia `/newbot` e segui le istruzioni
3. Salva il **token** del bot (es: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

### 2. Recupero Chat ID
Aggiungi il token nel file `.env`:
```env
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
```

Poi esegui uno dei comandi:
```bash
# Metodo automatico (monitora messaggi in tempo reale)
node get-telegram-chat-id.js

# Metodo semplice (controlla manualmente)
node simple-chat-id.js
```

**Istruzioni:**
1. Apri Telegram e cerca il nome del tuo bot
2. Invia `/start` o qualsiasi messaggio
3. Lo script mostrerà la Chat ID

Aggiungi la Chat ID nel file `.env`:
```env
TELEGRAM_CHAT_ID=123456789
```

## 🤖 Bot Telegram Interattivo

Una volta configurato il bot, avrai accesso completo alle funzionalità del sistema direttamente da Telegram!

### 🎮 Comandi Disponibili

| Comando | Descrizione | Esempio |
|---------|-------------|---------|
| `/start` | Messaggio di benvenuto e guida | `/start` |
| `/help` | Lista comandi disponibili | `/help` |
| `/status` | Stato generale del sistema | `/status` |
| `/devices` | Lista tutti i dispositivi | `/devices` |
| `/check <ID>` | Controllo manuale dispositivo | `/check 1` |
| `/reload` | Ricarica dispositivi dal webservice | `/reload` |
| `/report` | Invia report giornaliero via email | `/report` |
| `/test` | Test configurazione email | `/test` |
| `/logs <ID>` | Mostra log recenti dispositivo | `/logs 1` |

### 📱 Esempi di Utilizzo

**Controllo rapido stato:**
```
/status
```
Risposta: "🤖 Bot: ✅ Attivo, 📱 Totale dispositivi: 8, 🟢 Online: 7, 🔴 Offline: 1"

**Controllo manuale dispositivo:**
```
/devices
/check 3
```
Prima vedi la lista, poi forzi il controllo del dispositivo con ID 3.

**Monitoraggio log:**
```
/logs 5
```
Mostra gli ultimi 5 controlli del dispositivo con ID 5.

## 🌐 Interfaccia Web

Accesso all'interfaccia: `http://localhost:3000`

### Dashboard
- Panoramica stato dispositivi
- Statistiche in tempo reale
- Log monitoraggio recenti

### Dispositivi
- Lista completa dispositivi
- Controlli manuali
- Dettagli configurazione

### Log
- Storico controlli (ultimi 90 giorni)
- Filtri per dispositivo/tipo
- Export dati

### Impostazioni
- Test connessioni
- Configurazione notifiche
- Report manuali

## 📱 API REST

### Dispositivi
- `GET /api/devices` - Lista dispositivi
- `GET /api/devices/:id` - Dettaglio dispositivo
- `POST /api/devices/reload` - Ricarica da webservice
- `POST /api/devices/:id/check` - Controllo manuale

### Monitoraggio
- `GET /api/logs` - Log recenti
- `GET /api/logs/:deviceId` - Log dispositivo
- `GET /api/stats/:deviceId` - Statistiche dispositivo
- `GET /api/dashboard` - Dati dashboard

### Notifiche
- `POST /api/test/telegram` - Test Telegram
- `POST /api/test/email` - Test Email
- `POST /api/report/daily` - Report giornaliero

## 🔧 Sviluppo

### Struttura Progetto

```
src/
├── config/          # Configurazioni (database, app)
├── services/        # Servizi business logic
├── routes/          # Route API e web
├── views/           # Template HTML
├── public/          # Asset statici (CSS, JS)
├── utils/           # Utility (logger)
└── app.js           # Entry point
```

### Scripts

- `npm start` - Avvio produzione
- `npm run dev` - Avvio sviluppo con nodemon
- `npm run setup` - Setup database
- `npm test` - Esegui test

## 🛡️ Sicurezza

- Variabili ambiente per configurazioni sensibili
- Rate limiting su API
- Helmet per header sicurezza
- Validazione input requests
- Logging completo per audit

## 📊 Monitoraggio

### Tipi di Controllo

1. **Ping**: Verifica raggiungibilità rete
2. **OPCUA**: Connessione endpoint opc.tcp://
3. **FTP**: Connessione server FTP

### Notifiche Incrementali

- **Telegram**: Alert solo per cambiamenti di stato dei dispositivi
  - ✅ Notifica quando dispositivo torna ONLINE
  - ❌ Notifica quando dispositivo va OFFLINE
  - 🚫 NON ripete notifiche per lo stesso stato
- **Email**: Report giornaliero alle 9:00 con riepilogo completo

### Database

- SQLite locale per persistenza
- Log dettagliati ultimi 90 giorni
- Statistiche performance e uptime

## 🐛 Troubleshooting

### Problemi Comuni

1. **Errori di connessione dispositivi**
   - Verifica IP e porte
   - Controlla firewall locale
   - Testa connessioni manualmente

2. **Notifiche non funzionanti**
   - Configura bot Telegram
   - Verifica credenziali SMTP
   - Testa con endpoint `/api/test/*`

3. **Performance lenta**
   - Riduci `CHECK_INTERVAL`
   - Aumenta timeout connessioni
   - Monitora logs per errori

### Log

I log sono salvati in `logs/`:
- `combined.log` - Tutti i log
- `error.log` - Solo errori

## 📄 Licenza

MIT License - vedi file LICENSE per dettagli.

## 👥 Supporto

Per problemi o domande:
1. Controlla questa documentazione
2. Verifica i log dell'applicazione
3. Apri issue su GitHub
