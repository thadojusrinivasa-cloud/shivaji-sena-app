const { default: makeWASocket, useMultiFileAuthState, fetchLatestWaWebVersion, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const fs = require('fs');
const csv = require('csv-parser');
const multer = require('multer');
const QRCode = require('qrcode');

const app = express();
const port = process.env.PORT || 3000;

const upload = multer({ dest: 'uploads/' });

let currentQR = null;
let isConnected = false;
let globalSock = null;

// 🎨 యాప్ లాంటి UI డిజైన్ (Mobile Friendly)
app.get('/', (req, res) => {
    let html = `
    <!DOCTYPE html>
    <html lang="te">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <title>Shivaji Sena Team Work</title>
        <style>
            * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
            body { margin: 0; padding: 0; background-color: #f0f2f5; color: #333; }
            .header { background-color: #FF9933; color: white; padding: 15px; text-align: center; font-size: 20px; font-weight: bold; box-shadow: 0 2px 5px rgba(0,0,0,0.2); position: sticky; top: 0; z-index: 100; }
            .container { padding: 15px; max-width: 500px; margin: auto; }
            .card { background: white; padding: 20px; border-radius: 15px; box-shadow: 0 4px 10px rgba(0,0,0,0.05); margin-bottom: 20px; }
            .status-connected { color: #28a745; font-weight: bold; text-align: center; margin-bottom: 15px; font-size: 18px; }
            .form-group { margin-bottom: 15px; }
            label { display: block; margin-bottom: 8px; font-weight: 600; color: #555; }
            input[type="text"], input[type="file"] { width: 100%; padding: 12px; border: 1px solid #ddd; border-radius: 8px; font-size: 16px; background: #f9f9f9; }
            .btn { width: 100%; background-color: #FF9933; color: white; padding: 15px; border: none; border-radius: 8px; font-size: 18px; font-weight: bold; cursor: pointer; transition: 0.3s; }
            .btn:active { background-color: #e68a2e; }
            .qr-box { text-align: center; }
            .qr-box img { width: 250px; height: 250px; border-radius: 10px; border: 2px solid #FF9933; }
            .info-text { font-size: 14px; color: #666; text-align: center; margin-top: 10px; }
        </style>
    </head>
    <body>
        <div class="header">🚩 రాష్ట్రీయ శివాజీ సేన</div>
        <div class="container">
    `;
    
    if (!isConnected) {
        if (currentQR) {
            html += `
            <div class="card qr-box">
                <h2>📱 WhatsApp Connect</h2>
                <p>Open WhatsApp > Linked Devices > Link a Device</p>
                <img src="${currentQR}" alt="QR Code" />
                <p class="info-text">QR కోడ్ స్కాన్ చేయండి</p>
            </div>`;
        } else {
            html += `
            <div class="card qr-box">
                <h2>⏳ Connecting...</h2>
                <p>Please wait while we generate the QR code.</p>
                <meta http-equiv="refresh" content="3">
            </div>`;
        }
    } else {
        // కనెక్ట్ అయ్యాక కనిపించే మొబైల్ యాప్ డాష్‌బోర్డ్
        html += `
            <div class="card">
                <div class="status-connected">✅ WhatsApp Connected</div>
                <form action="/upload" method="POST" enctype="multipart/form-data">
                    <div class="form-group">
                        <label>1. గ్రూప్ పేరు ఇవ్వండి:</label>
                        <input type="text" name="groupName" placeholder="ఉదా: శివాజీ సేన 1" required />
                    </div>
                    
                    <div class="form-group">
                        <label>2. ఫైల్ అప్‌లోడ్ చేయండి (CSV / VCF):</label>
                        <input type="file" name="file" accept=".csv, .vcf" required />
                    </div>

                    <button type="submit" class="btn">🚀 గ్రూప్ క్రియేట్ చేయి</button>
                </form>
                <p class="info-text">ఫైల్ అప్‌లోడ్ చేసిన వెంటనే, బ్యాక్‌గ్రౌండ్ లో నంబర్లు యాడ్ అవుతాయి.</p>
            </div>
        `;
    }
    
    html += `
        </div>
    </body>
    </html>`;
    res.send(html);
});

// ఫైల్ అప్‌లోడ్ మరియు ప్రాసెసింగ్ రూట్
app.post('/upload', upload.single('file'), async (req, res) => {
    if (!req.file) {
        return res.send('<h2>❌ No file uploaded.</h2><a href="/">Go Back</a>');
    }

    const customGroupName = req.body.groupName || "RS Sena - Bulk Add";

    res.send(`
        <div style="font-family: sans-serif; text-align: center; padding: 50px;">
            <h2 style="color: #FF9933;">⏳ ప్రాసెస్ అవుతోంది...</h2>
            <p>Group: <b>${customGroupName}</b></p>
            <p>దయచేసి ఈ విండోని క్లోజ్ చేయండి. మీ వాట్సాప్ లో గ్రూప్ క్రియేట్ అవుతుంది.</p>
            <a href="/" style="color: #FF9933; font-weight: bold;">వెనుకకు వెళ్ళండి</a>
        </div>
    `);
    
    // బ్యాక్‌గ్రౌండ్ లో గ్రూప్ క్రియేషన్ మొదలుపెట్టడం
    await processContactsAndCreateGroup(globalSock, req.file.path, req.file.originalname, customGroupName);
});

app.listen(port, '0.0.0.0', () => {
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

    globalSock = sock;

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            currentQR = await QRCode.toDataURL(qr);
            console.log('\n✅ QR Code Generated!\n');
        }

        if (connection === 'open') {
            isConnected = true;
            currentQR = null;
            console.log('\n✅ WhatsApp Connected Successfully!\n');
        }

        if (connection === 'close') {
            isConnected = false;
            currentQR = null;
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            if (statusCode !== DisconnectReason.loggedOut) {
                console.log("Connection closed. Reconnecting...");
                startWhatsApp(); 
            }
        }
    });

    sock.ev.on('creds.update', saveCreds);
}

// CSV / VCF ఫైల్స్ చదివి గ్రూప్ క్రియేట్ చేసే ఫంక్షన్
async function processContactsAndCreateGroup(sock, filePath, originalName, groupName) {
    let phoneNumbers = [];

    if (originalName.endsWith('.csv')) {
        await new Promise((resolve) => {
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('data', (row) => { 
                    let phone = row.Phone || row['Phone Number'] || row.Mobile || row.mobile || row.phone; 
                    if (phone) phoneNumbers.push(phone.trim()); 
                })
                .on('end', resolve);
        });
    } else if (originalName.endsWith('.vcf')) {
        const vcardData = fs.readFileSync(filePath, 'utf8');
        const cards = vcardData.split('END:VCARD');
        cards.forEach(card => {
            const telMatch = card.match(/TEL.*?:(.*?)(?:\r?\n|$)/);
            if (telMatch && telMatch[1]) {
                let number = telMatch[1].replace(/[^0-9]/g, '');
                if (number.length > 10) phoneNumbers.push(number);
            }
        });
    }

    phoneNumbers = [...new Set(phoneNumbers)];
    const formattedNumbers = phoneNumbers.map(num => {
        let cleanNum = num.replace(/\D/g, '');
        if (cleanNum.length === 10) cleanNum = '91' + cleanNum;
        return cleanNum + '@s.whatsapp.net';
    });

    if (formattedNumbers.length === 0) {
        console.log("❌ No valid numbers found in file.");
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        return;
    }

    try {
        console.log(`⏳ Creating Group "${groupName}" with ${formattedNumbers.length} numbers...`);
        
        const group = await sock.groupCreate(groupName, [formattedNumbers[0]]);
        console.log(`✅ Group Created: ${group.subject}`);
        
        for (let i = 1; i < formattedNumbers.length; i++) {
            console.log(`⏳ Adding: ${formattedNumbers[i]}`);
            try {
                await sock.groupParticipantsUpdate(group.id, [formattedNumbers[i]], 'add');
                console.log(`✅ Added successfully.`);
            } catch (err) {
                console.log(`❌ Failed to add (Privacy/Error): ${formattedNumbers[i]}`);
            }
            
            const waitTime = Math.floor(Math.random() * (45000 - 15000 + 1) + 15000);
            console.log(`⏳ Waiting ${Math.round(waitTime/1000)}s...`);
            await new Promise(r => setTimeout(r, waitTime)); 
        }
        console.log("🎉 All tasks completed!");
    } catch (err) { 
        console.log("❌ Error in group creation:", err.message); 
    }
    
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

startWhatsApp();