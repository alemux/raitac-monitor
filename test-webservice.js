#!/usr/bin/env node

// Test script per verificare il caricamento dal webservice Raitac

require('dotenv').config();
const axios = require('axios');

async function testWebservice() {
  const url = process.env.DEVICES_SERVICE_URL || 'https://raitac.magazzino.ws.madeincanavese.it/istech/list';
  const token = process.env.DEVICES_SERVICE_TOKEN || 'euyrto98wh65flie6htlsie6le65elsoi4seit6ve5si6sieou5b6eisu6b5veiu45skeurtv6rslku6bsluktvb';
  
  try {
    console.log('🔍 Test connessione webservice Raitac...');
    console.log(`📡 URL: ${url}`);
    
    const fullUrl = `${url}?token=${token}`;
    const response = await axios.get(fullUrl, { timeout: 10000 });
    
    console.log('✅ Risposta ricevuta:');
    console.log(JSON.stringify(response.data, null, 2));
    
    if (response.data && response.data.status === 200 && Array.isArray(response.data.data)) {
      console.log(`\n📊 Riepilogo:`);
      console.log(`- Totale dispositivi: ${response.data.data.length}`);
      
      const ftpDevices = response.data.data.filter(d => d.ftp === 1);
      const opcuaDevices = response.data.data.filter(d => d.ftp === 0);
      
      console.log(`- Dispositivi FTP: ${ftpDevices.length}`);
      console.log(`- Dispositivi OPCUA: ${opcuaDevices.length}`);
      
      console.log(`\n📋 Lista dispositivi:`);
      response.data.data.forEach((device, index) => {
        const type = device.ftp === 1 ? 'FTP' : 'OPCUA';
        console.log(`${index + 1}. ${device.label} (${device.ftp_url}) - ${type}`);
      });
      
    } else {
      console.log('❌ Formato risposta non corretto');
    }
    
  } catch (error) {
    console.error('❌ Errore nel test webservice:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testWebservice();
