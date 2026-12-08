const { default: makeWASocket, useMultiFileAuthState, fetchLatestWaWebVersion, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const QRCode = require('qrcode');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json()); 
const port = process.env.PORT || 3000;

let currentQR = null;
let isConnected = false;
let globalSock = null;

app.get('/', (req, res) => {
    let html = `<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Backend</title></head><body style="text-align:center; font-family:sans-serif; padding:50px;">`;
    if (isConnected) html += `<h1 style="color:#28a745;">✅ WhatsApp Connected!</h1>`;
    else if (currentQR) html += `<h1>📱 Scan QR Code</h1><img src="${currentQR}" style="width:300px; height:300px;" />`;
    else html += `<h1>⏳ Connecting...</h1><meta http-equiv="refresh" content="3">`;
    html += `</body></html>`;
    res.send(html);
});

app.get('/api/ping', (req, res) => res.send("Awake"));

// 📩 Bulk Send Route
app.post('/api/send-bulk', async (req, res) => {
    const { numbers, message } = req.body;
    if (!numbers || !message) return res.status(400).send("Missing data");
    res.send("Processing");
    processBulkMessages(globalSock, numbers, message);
});

// 👥 Create Group Route
app.post('/api/create-direct', async (req, res) => {
    const { numbers, groupName } = req.body;
    if (!numbers || numbers.length === 0) return res.status(400).send("No numbers");
    res.send("Processing");
    processDirectNumbers(globalSock, numbers, groupName);
});

// 📤 Get Groups
app.get('/api/groups', async (req, res) => {
    if (!globalSock) return res.json([]);
    try {
        const groups = await globalSock.groupFetchAllParticipating();
        const groupList = Object.values(groups).map(g => ({ id: g.id, subject: g.subject, size: g.participants.length }));
        res.json(groupList);
    } catch (err) { res.json([]); }
});

// 📤 Extract Group
app.get('/api/extract/:groupId', async (req, res) => {
    try {
        const groups = await globalSock.groupFetchAllParticipating();
        const group = groups[req.params.groupId];
        if (!group || !group.participants) return res.json([]);
        const contacts = group.participants.map((p, index) => {
            let phone = p.id.split('@')[0];
            let name = p.name || p.notify || `Member_${index + 1}`;
            return { name: name, phone: phone };
        });
        res.json(contacts);
    } catch (err) { res.json([]); }
});

app.listen(port, '0.0.0.0', () => console.log(`✅ Server on port ${port}`));

// WhatsApp Connection
async function startWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    const { version } = await fetchLatestWaWebVersion({});
    const sock = makeWASocket({ version, auth: state, printQRInTerminal: false, logger: pino({ level: 'silent' }) });
    globalSock = sock;
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) currentQR = await QRCode.toDataURL(qr);
        if (connection === 'open') { isConnected = true; currentQR = null; console.log('Connected!'); }
        if (connection === 'close') {
            isConnected = false;
            if (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) startWhatsApp();
        }
    });
    sock.ev.on('creds.update', saveCreds);
}

// Group Creation Logic
async function processDirectNumbers(sock, numbers, groupName) {
    let formattedNumbers = numbers.map(num => {
        let cleanNum = num.toString().replace(/\D/g, ''); 
        if (cleanNum.length === 10) cleanNum = '91' + cleanNum; 
        return cleanNum + '@s.whatsapp.net';
    });
    formattedNumbers = [...new Set(formattedNumbers)]; 
    try {
        const group = await sock.groupCreate(groupName, [formattedNumbers[0]]);
        console.log(`✅ Group Created: ${group.subject}`);
        for (let i = 1; i < formattedNumbers.length; i++) {
            try { await sock.groupParticipantsUpdate(group.id, [formattedNumbers[i]], 'add'); } catch (e) {}
            await new Promise(r => setTimeout(r, Math.floor(Math.random() * 15000) + 15000));
        }
        console.log("🎉 Done!");
    } catch (err) { console.log("❌ Error:", err.message); }
}

// Bulk Messaging Logic
async function processBulkMessages(sock, numbers, message) {
    console.log(`⏳ Starting bulk send to ${numbers.length} numbers...`);
    for (let i = 0; i < numbers.length; i++) {
        let jid = numbers[i] + '@s.whatsapp.net';
        try {
            await sock.sendMessage(jid, { text: message });
            console.log(`✅ Sent to ${numbers[i]} (${i+1}/${numbers.length})`);
        } catch (err) { console.log(`❌ Failed: ${numbers[i]}`); }
        if (i < numbers.length - 1) {
            const waitTime = Math.floor(Math.random() * (30000 - 15000 + 1) + 15000);
            console.log(`⏳ Waiting ${Math.round(waitTime/1000)}s...`);
            await new Promise(r => setTimeout(r, waitTime));
        }
    }
    console.log("🎉 Bulk messaging completed!");
}

startWhatsApp();