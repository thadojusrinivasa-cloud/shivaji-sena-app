const { default: makeWASocket, useMultiFileAuthState, fetchLatestWaWebVersion, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const fs = require('fs');
const csv = require('csv-parser');
const multer = require('multer');
const QRCode = require('qrcode');

const app = express();
const port = process.env.PORT || 3000;

// ఫైల్ అప్‌లోడ్ సెటప్
const upload = multer({ dest: 'uploads/' });

let currentQR = null;
let isConnected = false;
let globalSock = null;

// HTML పేజీ డిజైన్ (UI)
app.get('/', (req, res) => {
    let html = `<html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Shivaji Sena Backend</title>
    <style>body { font-family: sans-serif; text-align: center; padding: 30px; background-color: #f4f4f9; } 
    h1 { color: #FF9933; } .box { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.1); display: inline-block; width: 90%; max-width: 400px; } 
    input[type="file"] { margin: 15px 0; } .btn { background-color: #FF9933; color: white; padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; font-size: 16px; }</style></head><body>`;
    
    if (!isConnected) {
        if (currentQR) {
            html += `<div class="box"><h1>📱 Scan QR Code</h1><p>Open WhatsApp > Linked Devices > Link a Device</p>
                     <img src="${currentQR}" style="width:250px; height:250px;" alt="QR Code" /></div>`;
        } else {
            html += `<div class="box"><h1>⏳ Connecting...</h1><p>Please wait while we generate the QR code.</p><meta http-equiv="refresh" content="3"></div>`;
        }
    } else {
        // కనెక్ట్ అయ్యాక కనిపించే స్క్రీన్
        html += `<div class="box"><h1>✅ WhatsApp Connected!</h1>
                 <p>Upload your CSV or VCF file to create a group and add members.</p>
                 <form action="/upload" method="POST" enctype="multipart/form-data">
                    <input type="file" name="file" accept=".csv, .vcf" required /><br>
                    <button type="submit" class="btn">Upload & Create Group</button>
                 </form></div>`;
    }
    
    html += `</body></html>`;
    res.send(html);
});

// ఫైల్ అప్‌లోడ్ మరియు ప్రాసెసింగ్ రూట్
app.post('/upload', upload.single('file'), async (req, res) => {
    if (!req.file) {
        return res.send('<h2>❌ No file uploaded.</h2><a href="/">Go Back</a>');
    }

    res.send('<h2>⏳ File uploaded successfully! Processing group creation...</h2><p>You can close this window. Check your WhatsApp.</p><a href="/">Go Back</a>');
    
    // బ్యాక్‌గ్రౌండ్ లో గ్రూప్ క్రియేషన్ మొదలుపెట్టడం
    await processContactsAndCreateGroup(globalSock, req.file.path, req.file.originalname);
});

// వెబ్ సర్వర్ స్టార్ట్ చేయడం (Render కోసం '0.0.0.0' తప్పనిసరి)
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
async function processContactsAndCreateGroup(sock, filePath, originalName) {
    let phoneNumbers = [];

    if (originalName.endsWith('.csv')) {
        await new Promise((resolve) => {
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('data', (row) => { 
                    // Phone, Phone Number, Mobile అని ఏ పేరుతో ఉన్నా తీసుకుంటుంది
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

    // డూప్లికేట్స్ తీసేయడం మరియు ఫార్మాట్ సరిచేయడం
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
        console.log(`⏳ Creating Group with ${formattedNumbers.length} numbers...`);
        const group = await sock.groupCreate("RS Sena - Bulk Add", [formattedNumbers[0]]);
        console.log(`✅ Group Created: ${group.subject}`);
        
        for (let i = 1; i < formattedNumbers.length; i++) {
            console.log(`⏳ Adding: ${formattedNumbers[i]}`);
            try {
                await sock.groupParticipantsUpdate(group.id, [formattedNumbers[i]], 'add');
                console.log(`✅ Added successfully.`);
            } catch (err) {
                // ఒకవేళ ప్రైవేసీ సెట్టింగ్స్ వల్ల యాడ్ అవ్వకపోయినా యాప్ ఆగిపోదు
                console.log(`❌ Failed to add (Privacy/Error): ${formattedNumbers[i]}`);
            }
            
            // యాంటీ-బాన్ కోసం 15-45 సెకన్ల ర్యాండమ్ డీలే
            const waitTime = Math.floor(Math.random() * (45000 - 15000 + 1) + 15000);
            console.log(`⏳ Waiting ${Math.round(waitTime/1000)}s...`);
            await new Promise(r => setTimeout(r, waitTime)); 
        }
        console.log("🎉 All tasks completed!");
    } catch (err) { 
        console.log("❌ Error in group creation:", err.message); 
    }
    
    // పని అయ్యాక అప్‌లోడ్ చేసిన టెంప్ ఫైల్ ని డిలీట్ చేయడం
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

startWhatsApp();