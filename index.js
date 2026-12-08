const { default: makeWASocket, useMultiFileAuthState, fetchLatestWaWebVersion, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const fs = require('fs');
const csv = require('csv-parser');
const multer = require('multer');
const QRCode = require('qrcode');

const app = express();
app.use(express.json()); // Contact Picker JSON డేటా కోసం
const port = process.env.PORT || 3000;
const upload = multer({ dest: 'uploads/' });

let currentQR = null;
let isConnected = false;
let globalSock = null;

// 🎨 యాప్ లాంటి Mobile UI
app.get('/', (req, res) => {
    let html = `
    <!DOCTYPE html>
    <html lang="te">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <title>Shivaji Sena App</title>
        <style>
            * { box-sizing: border-box; font-family: sans-serif; margin: 0; padding: 0; }
            body { background-color: #f0f2f5; color: #333; padding-bottom: 60px; }
            .header { background-color: #FF9933; color: white; padding: 15px; text-align: center; font-size: 20px; font-weight: bold; position: sticky; top: 0; z-index: 100; }
            .container { padding: 15px; max-width: 500px; margin: auto; }
            .card { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); margin-bottom: 15px; }
            .btn { width: 100%; background-color: #FF9933; color: white; padding: 12px; border: none; border-radius: 8px; font-size: 16px; font-weight: bold; cursor: pointer; margin-top: 10px; transition: 0.3s; }
            .btn:active { background-color: #e68a2e; }
            .btn-green { background-color: #28a745; }
            .btn-blue { background-color: #007bff; }
            .form-group { margin-bottom: 15px; }
            input[type="text"], input[type="file"] { width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 8px; margin-top: 5px; background: #f9f9f9; }
            .bottom-nav { position: fixed; bottom: 0; width: 100%; background: white; display: flex; justify-content: space-around; padding: 10px 0; box-shadow: 0 -2px 10px rgba(0,0,0,0.1); z-index: 100; }
            .nav-item { text-align: center; font-size: 12px; color: #777; cursor: pointer; padding: 5px 20px; }
            .nav-item.active { color: #FF9933; font-weight: bold; }
            .group-item { border-bottom: 1px solid #eee; padding: 10px 0; display: flex; justify-content: space-between; align-items: center; }
            .group-item button { background: #28a745; color: white; border: none; padding: 5px 10px; border-radius: 5px; font-size: 12px; cursor: pointer; }
            .contact-row { display: flex; align-items: center; padding: 10px; border-bottom: 1px solid #eee; }
            .contact-row input { width: 20px; height: 20px; margin-right: 15px; }
            .contact-details { flex-grow: 1; }
            .contact-name { font-weight: bold; font-size: 15px; }
            .contact-phone { color: #666; font-size: 13px; }
            .action-buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 15px; }
            .action-buttons .btn { margin-top: 0; font-size: 14px; padding: 10px; }
            .qr-box img { width: 250px; height: 250px; border-radius: 10px; border: 2px solid #FF9933; margin-top: 10px; }
        </style>
    </head>
    <body>
        <div class="header">🚩 రాష్ట్రీయ శివాజీ సేన</div>
        <div class="container" id="main-content">
    `;
    
    if (!isConnected) {
        if (currentQR) {
            html += `<div class="card qr-box" style="text-align:center;">
                <h3>📱 Scan QR Code</h3>
                <img src="${currentQR}" />
                <p style="margin-top:10px; color:#666;">Open WhatsApp > Linked Devices</p>
            </div>`;
        } else {
            html += `<div class="card" style="text-align:center;"><h3>⏳ Connecting...</h3><meta http-equiv="refresh" content="3"></div>`;
        }
    } else {
        html += `
            <div id="tab-create" class="tab-content">
                <div class="card">
                    <h3>New Group</h3>
                    <div class="form-group">
                        <label>Group Name:</label>
                        <input type="text" id="groupNameInput" placeholder="e.g. Sena 1" required />
                    </div>
                    
                    <button class="btn btn-blue" onclick="pickContacts()">📱 Select from Phone Contacts</button>
                    <p style="text-align:center; margin: 10px 0; color:#999; font-size:14px;">- OR Upload File -</p>

                    <form action="/upload" method="POST" enctype="multipart/form-data">
                        <div class="form-group">
                            <input type="text" name="groupName" id="hiddenGroupName" style="display:none;" />
                            <input type="file" name="file" accept=".csv, .vcf" required />
                        </div>
                        <button type="submit" class="btn">Upload & Create</button>
                    </form>
                </div>
            </div>

            <div id="tab-extract" class="tab-content" style="display:none;">
                <div class="card" id="group-list-card">
                    <h3>Select Group to Extract</h3>
                    <div id="groups-list">Loading groups...</div>
                </div>
                <div class="card" id="contact-list-card" style="display:none;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <h3 id="selected-group-name">Contacts</h3>
                        <button onclick="goBackToGroups()" style="background:none; border:none; color:#007bff; font-weight:bold;">⬅ Back</button>
                    </div>
                    
                    <div style="margin-bottom: 10px; padding: 10px; background:#f0f2f5; border-radius:5px;">
                        <label><input type="checkbox" id="selectAll" onchange="toggleAll()"> Select All Contacts</label>
                    </div>

                    <div id="contacts-list" style="max-height: 300px; overflow-y: auto; border: 1px solid #eee; border-radius: 5px;"></div>

                    <div class="action-buttons">
                        <button class="btn btn-blue" onclick="downloadFile('csv')">Save as CSV</button>
                        <button class="btn btn-green" onclick="downloadFile('vcf')">Save as VCF</button>
                        <button class="btn" onclick="downloadFile('serial_vcf')" style="grid-column: span 2;">Save to Phone (With Serial No)</button>
                        <button class="btn" onclick="shareViaWhatsApp()" style="grid-column: span 2; background:#25D366;">Share via WhatsApp</button>
                    </div>
                </div>
            </div>
        `;
    }
    
    html += `</div>`;
    
    if (isConnected) {
        html += `
        <div class="bottom-nav">
            <div class="nav-item active" onclick="switchTab('create', this)">➕ Create</div>
            <div class="nav-item" onclick="switchTab('extract', this)">📤 Extract</div>
        </div>

        <script>
            let currentContacts = [];
            let currentGroupName = "";

            function switchTab(tab, element) {
                document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
                document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
                document.getElementById('tab-' + tab).style.display = 'block';
                element.classList.add('active');
                if(tab === 'extract') loadGroups();
            }

            // 📱 ఫోన్ బుక్ నుండి కాంటాక్ట్స్ తీసుకోవడం (Smart Deduplication)
            async function pickContacts() {
                if (!navigator.contacts) {
                    alert("మీ బ్రౌజర్ ఈ ఫీచర్ సపోర్ట్ చేయదు. దయచేసి Android Google Chrome వాడండి.");
                    return;
                }
                try {
                    const props = ['name', 'tel'];
                    const opts = { multiple: true };
                    const contacts = await navigator.contacts.select(props, opts);
                    
                    if(contacts.length > 0) {
                        let uniqueNumbers = new Set(); // డూప్లికేట్స్ తీసేయడానికి
                        
                        contacts.forEach(c => {
                            if(c.tel && c.tel.length > 0) {
                                let rawNum = c.tel[0].replace(/\\D/g, ''); 
                                if(rawNum.length === 10) rawNum = '91' + rawNum; 
                                if(rawNum.length > 10) uniqueNumbers.add(rawNum); 
                            }
                        });
                        
                        let numbersArray = Array.from(uniqueNumbers);
                        if(numbersArray.length === 0) return alert("No valid numbers found.");
                        
                        let gName = prompt("Enter Group Name:", document.getElementById('groupNameInput').value || "RS Sena Group");
                        if(!gName) return;
                        
                        document.getElementById('main-content').innerHTML = '<div class="card"><h2 style="text-align:center; color:#FF9933;">⏳ Creating Group...</h2><p style="text-align:center;">Please check your WhatsApp.</p></div>';
                        
                        await fetch('/api/create-direct', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ numbers: numbersArray, groupName: gName })
                        });
                    }
                } catch (ex) {
                    console.error(ex);
                }
            }

            async function loadGroups() {
                document.getElementById('group-list-card').style.display = 'block';
                document.getElementById('contact-list-card').style.display = 'none';
                const res = await fetch('/api/groups');
                const groups = await res.json();
                const list = document.getElementById('groups-list');
                list.innerHTML = '';
                if(groups.length === 0) list.innerHTML = '<p>No groups found.</p>';
                groups.forEach(g => {
                    list.innerHTML += \`<div class="group-item">
                        <span style="font-size:14px; font-weight:bold;">\${g.subject} <span style="font-weight:normal; color:#666;">(\${g.size})</span></span>
                        <button onclick="extractGroup('\${g.id}', '\${g.subject}')">Extract</button>
                    </div>\`;
                });
            }

            async function extractGroup(id, name) {
                currentGroupName = name;
                document.getElementById('groups-list').innerHTML = '<p>⏳ Extracting contacts...</p>';
                const res = await fetch('/api/extract/' + id);
                currentContacts = await res.json();
                
                document.getElementById('selected-group-name').innerText = name;
                document.getElementById('group-list-card').style.display = 'none';
                document.getElementById('contact-list-card').style.display = 'block';
                
                const clist = document.getElementById('contacts-list');
                clist.innerHTML = '';
                currentContacts.forEach((c, i) => {
                    clist.innerHTML += \`<div class="contact-row">
                        <input type="checkbox" class="contact-checkbox" data-index="\${i}" checked>
                        <div class="contact-details">
                            <div class="contact-name">\${c.name}</div>
                            <div class="contact-phone">+\${c.phone}</div>
                        </div>
                    </div>\`;
                });
            }

            function goBackToGroups() {
                document.getElementById('contact-list-card').style.display = 'none';
                document.getElementById('group-list-card').style.display = 'block';
            }

            function toggleAll() {
                const isChecked = document.getElementById('selectAll').checked;
                document.querySelectorAll('.contact-checkbox').forEach(cb => cb.checked = isChecked);
            }

            function getSelectedContacts() {
                const checkboxes = document.querySelectorAll('.contact-checkbox:checked');
                return Array.from(checkboxes).map(cb => currentContacts[cb.dataset.index]);
            }

            function downloadFile(type) {
                const selected = getSelectedContacts();
                if(selected.length === 0) return alert('Please select at least one contact.');

                let content = "";
                let filename = currentGroupName + "_contacts";

                if (type === 'csv') {
                    content = "Name,Phone\\n" + selected.map(c => \`"\${c.name}","+\${c.phone}"\`).join("\\n");
                    filename += ".csv";
                } else if (type === 'vcf') {
                    content = selected.map(c => \`BEGIN:VCARD\\nVERSION:3.0\\nFN:\${c.name}\\nTEL;TYPE=CELL:+\${c.phone}\\nEND:VCARD\`).join("\\n");
                    filename += ".vcf";
                } else if (type === 'serial_vcf') {
                    content = selected.map((c, i) => {
                        let serial = (i + 1).toString().padStart(2, '0');
                        return \`BEGIN:VCARD\\nVERSION:3.0\\nFN:\${serial} - \${c.name}\\nTEL;TYPE=CELL:+\${c.phone}\\nEND:VCARD\`;
                    }).join("\\n");
                    filename += "_Serial.vcf";
                }

                const blob = new Blob([content], { type: 'text/plain' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                a.click();
            }

            function shareViaWhatsApp() {
                const selected = getSelectedContacts();
                if(selected.length === 0) return alert('Select contacts first.');
                let text = "*Group:* " + currentGroupName + "\\n\\n";
                selected.forEach((c, i) => {
                    text += \`\${i+1}. \${c.name} - +\${c.phone}\\n\`;
                });
                window.open(\`https://api.whatsapp.com/send?text=\${encodeURIComponent(text)}\`, '_blank');
            }
        </script>
        `;
    }

    html += `</body></html>`;
    res.send(html);
});

// 📥 ఫైల్ అప్‌లోడ్ (Create Group)
app.post('/upload', upload.single('file'), async (req, res) => {
    if (!req.file) return res.send('<h2>❌ No file uploaded.</h2><a href="/">Go Back</a>');
    const customGroupName = req.body.groupName || "RS Sena Group";
    res.send(`<div style="text-align:center; padding:50px; font-family:sans-serif;"><h2>⏳ Creating Group: ${customGroupName}...</h2><p>Close this window and check WhatsApp.</p><a href="/">Back to App</a></div>`);
    processContactsAndCreateGroup(globalSock, req.file.path, req.file.originalname, customGroupName);
});

// 📥 ఫోన్ బుక్ నుండి సెలెక్ట్ చేసిన నంబర్లతో గ్రూప్ క్రియేట్ చేయడం
app.post('/api/create-direct', async (req, res) => {
    const { numbers, groupName } = req.body;
    if (!numbers || numbers.length === 0) return res.status(400).send("No numbers");
    processDirectNumbers(globalSock, numbers, groupName);
    res.send("Processing");
});

// 📤 గ్రూప్ లిస్ట్
app.get('/api/groups', async (req, res) => {
    if (!globalSock) return res.json([]);
    try {
        const groups = await globalSock.groupFetchAllParticipating();
        const groupList = Object.values(groups).map(g => ({ id: g.id, subject: g.subject, size: g.participants.length }));
        res.json(groupList);
    } catch (err) { res.json([]); }
});

// 📤 ఎక్స్‌ట్రాక్ట్ చేసిన డేటా (JSON)
app.get('/api/extract/:groupId', async (req, res) => {
    try {
        const groups = await globalSock.groupFetchAllParticipating();
        const group = groups[req.params.groupId];
        if (!group) return res.json([]);

        const contacts = group.participants.map((p, index) => {
            let phone = p.id.split('@')[0];
            let name = p.name || p.notify || `Extracted_${index + 1}`;
            return { name: name, phone: phone };
        });
        res.json(contacts);
    } catch (err) { res.json([]); }
});

app.listen(port, '0.0.0.0', () => console.log(`✅ Server running on port ${port}`));

// వాట్సాప్ కనెక్షన్ లాజిక్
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

// --- డైరెక్ట్ నంబర్లతో యాడింగ్ లాజిక్ (Smart Deduplication) ---
async function processDirectNumbers(sock, numbers, groupName) {
    let formattedNumbers = numbers.map(num => {
        let cleanNum = num.toString().replace(/\D/g, ''); 
        if (cleanNum.length === 10) cleanNum = '91' + cleanNum; 
        if(cleanNum.length > 11 && cleanNum.startsWith('0')) cleanNum = '91' + cleanNum.substring(1); 
        return cleanNum + '@s.whatsapp.net';
    });
    
    // ⚠️ ఇక్కడ అసలైన మ్యాజిక్: Set ఉపయోగించి డూప్లికేట్ నంబర్లను తీసేయడం
    formattedNumbers = [...new Set(formattedNumbers)]; 
    console.log(`Unique numbers from Phone Book: ${formattedNumbers.length}`);
    await addMembersToGroup(sock, groupName, formattedNumbers);
}

// --- బల్క్ యాడింగ్ లాజిక్ (ఫైల్ ద్వారా) ---
async function processContactsAndCreateGroup(sock, filePath, originalName, groupName) {
    let phoneNumbers = [];
    if (originalName.endsWith('.csv')) {
        await new Promise((resolve) => {
            fs.createReadStream(filePath).pipe(csv()).on('data', (row) => {
                let phone = row.Phone || row['Phone Number'] || row.Mobile || row.phone;
                if (phone) phoneNumbers.push(phone.trim());
            }).on('end', resolve);
        });
    } else if (originalName.endsWith('.vcf')) {
        const vcardData = fs.readFileSync(filePath, 'utf8');
        vcardData.split('END:VCARD').forEach(card => {
            const telMatch = card.match(/TEL.*?:(.*?)(?:\r?\n|$)/);
            if (telMatch && telMatch[1]) {
                let number = telMatch[1].replace(/[^0-9]/g, '');
                if (number.length > 10) phoneNumbers.push(number);
            }
        });
    }

    const formattedNumbers = phoneNumbers.map(num => {
        let cleanNum = num.replace(/\D/g, '');
        if (cleanNum.length === 10) cleanNum = '91' + cleanNum;
        return cleanNum + '@s.whatsapp.net';
    });

    // ⚠️ ఫైల్ లో డూప్లికేట్స్ ఉన్నా తీసేయడం
    const uniqueFormattedNumbers = [...new Set(formattedNumbers)];

    if (uniqueFormattedNumbers.length === 0) { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); return; }
    await addMembersToGroup(sock, groupName, uniqueFormattedNumbers);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

// --- కామన్ గ్రూప్ క్రియేషన్ & మెంబర్స్ యాడ్ లాజిక్ ---
async function addMembersToGroup(sock, groupName, formattedNumbers) {
    try {
        const group = await sock.groupCreate(groupName, [formattedNumbers[0]]);
        console.log(`✅ Group Created: ${group.subject}`);
        for (let i = 1; i < formattedNumbers.length; i++) {
            try { 
                await sock.groupParticipantsUpdate(group.id, [formattedNumbers[i]], 'add'); 
                console.log(`✅ Added: ${formattedNumbers[i]}`);
            } catch (e) {
                console.log(`❌ Failed (Privacy): ${formattedNumbers[i]}`);
            }
            const waitTime = Math.floor(Math.random() * (45000 - 15000 + 1) + 15000);
            await new Promise(r => setTimeout(r, waitTime)); 
        }
        console.log("🎉 Group Task Done!");
    } catch (err) { console.log("❌ Error:", err.message); }
}

startWhatsApp();