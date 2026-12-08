const { default: makeWASocket, useMultiFileAuthState, fetchLatestWaWebVersion, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const fs = require('fs');
const csv = require('csv-parser');
const QRCode = require('qrcode'); // QR ఇమేజ్ కోసం

const app = express();
const port = process.env.PORT || 3000;

let currentQR = null;
let isConnected = false;

// వెబ్ పేజీ డిజైన్
app.get('/', (req, res) => {
    let html = `<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Shivaji Sena Backend</title>
    <style>body { font-family: sans-serif; text-align: center; padding: 50px; background-color: #f4f4f9; } 
    h1 { color: #FF9933; } .box { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.1); display: inline-block; }</style></head><body>`;
    
    if (isConnected) {
        html += `<div class="box"><h1>✅ WhatsApp Connected!</h1><p>Server is running smoothly in the background.</p></div>`;
    } else if (currentQR) {
        // QR ఇమేజ్ ని నేరుగా చూపించడం
        html += `<div class="box"><h1>📱 Scan QR Code</h1><p>Open WhatsApp > Linked Devices > Link a Device</p>
                 <img src="${currentQR}" style="width:300px; height:300px;" alt="QR Code" /></div>`;
    } else {
        // QR వచ్చే వరకు వెయిట్ చేయమని చెప్పడం
        html += `<div class="box"><h1>⏳ Connecting...</h1><p>Please wait while we generate the QR code.</p>
                 <p><small>Refresh this page in 5 seconds if it doesn't load.</small></p>
                 <meta http-equiv="refresh" content="5"></div>`;
    }
    
    html += `</body></html>`;
    res.send(html);
});

// వెబ్ సర్వర్ స్టార్ట్ చేయడం
app.listen(port, () => {
    console.log(`✅ Server running on port ${port}`);
});

async function startWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestWaWebVersion({});

    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' })
    });

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            // QR కోడ్ ని Base64 ఇమేజ్ గా మార్చడం
            currentQR = await QRCode.toDataURL(qr);
            console.log('\n✅ QR Code Generated! Refresh your browser.\n');
        }

        if (connection === 'open') {
            isConnected = true;
            currentQR = null;
            console.log('\n✅ WhatsApp Connected Successfully!\n');
            
            // గ్రూప్ క్రియేషన్ ప్రాసెస్ మొదలుపెట్టడం (కొంచెం సేపు ఆగి)
            setTimeout(async () => {
                await processContactsAndCreateGroup(sock);
            }, 5000);
        }

        if (connection === 'close') {
            isConnected = false;
            currentQR = null;
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            if (statusCode !== DisconnectReason.loggedOut) {
                console.log("Connection closed, reconnecting...");
                startWhatsApp(); 
            }
        }
    });

    sock.ev.on('creds.update', saveCreds);
}

async function processContactsAndCreateGroup(sock) {
    let phoneNumbers = [];
    const fileName = 'contacts.csv';

    if (!fs.existsSync(fileName)) {
        console.log("❌ contacts.csv not found.");
        return;
    }

    await new Promise((resolve) => {
        fs.createReadStream(fileName)
            .pipe(csv())
            .on('data', (row) => { if (row.Phone) phoneNumbers.push(row.Phone.trim()); })
            .on('end', resolve);
    });

    const formattedNumbers = phoneNumbers.map(num => {
        let cleanNum = num.replace(/\D/g, '');
        if (cleanNum.length === 10) cleanNum = '91' + cleanNum;
        return cleanNum + '@s.whatsapp.net';
    });

    if (formattedNumbers.length === 0) return;

    try {
        console.log("⏳ Creating Group...");
        const group = await sock.groupCreate("RS Sena - Bulk Add", [formattedNumbers[0]]);
        console.log(`✅ Group Created: ${group.subject}`);
        
        for (let i = 1; i < formattedNumbers.length; i++) {
            console.log(`⏳ Adding: ${formattedNumbers[i]}`);
            await sock.groupParticipantsUpdate(group.id, [formattedNumbers[i]], 'add');
            console.log(`✅ Added successfully. Waiting 20 seconds...`);
            await new Promise(r => setTimeout(r, 20000)); // 20 సెకన్ల గ్యాప్
        }
        console.log("🎉 All tasks completed!");
    } catch (err) { console.log("❌ Error:", err); }
}

startWhatsApp();