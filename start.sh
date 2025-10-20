#!/bin/bash

# Script di avvio per Raitac Monitor

echo "🚀 Avvio Raitac Monitor..."

# Verifica che Node.js sia installato
if ! command -v node &> /dev/null; then
    echo "❌ Node.js non trovato. Installa Node.js >= 16.0.0"
    exit 1
fi

# Verifica che npm sia installato
if ! command -v npm &> /dev/null; then
    echo "❌ npm non trovato. Installa npm"
    exit 1
fi

# Verifica versione Node.js
NODE_VERSION=$(node -v | cut -d'.' -f1 | cut -d'v' -f2)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js versione >= 16.0.0 richiesta. Versione attuale: $(node -v)"
    exit 1
fi

# Verifica che .env esista
if [ ! -f .env ]; then
    echo "⚠️  File .env non trovato"
    if [ -f .env_test ]; then
        echo "📋 Copiando .env_test in .env..."
        cp .env_test .env
        echo "✏️  Configura il file .env con i tuoi valori prima di riavviare"
        exit 1
    else
        echo "❌ File .env_test non trovato"
        exit 1
    fi
fi

# Installa dipendenze se necessario
if [ ! -d "node_modules" ]; then
    echo "📦 Installazione dipendenze..."
    npm install
fi

# Crea directory necessarie
mkdir -p data logs

# Setup database se necessario
echo "🗄️  Setup database..."
npm run setup

# Avvia l'applicazione
echo "🌟 Avvio applicazione..."
npm start
