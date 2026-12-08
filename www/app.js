document.addEventListener('DOMContentLoaded', () => {
    const { Contacts } = Capacitor.Plugins;
    const BACKEND_URL = "https://shivaji-sena-app.onrender.com"; 

    let allContacts = [];
    let filteredContacts = [];
    let selectedContacts = new Set();
    let extractedContacts = [];
    let currentGroupName = "";

    window.showToast = function(message, type = 'info', duration = 3000) {
        const container = document.getElementById('toast-container') || createToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        let icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
        toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
        container.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, duration);
    };
    function createToastContainer() {
        const div = document.createElement('div'); div.id = 'toast-container'; document.body.appendChild(div); return div;
    }

    window.openAddMembers = () => document.getElementById('screen-add-members').style.display = 'flex';
    window.openExtractor = () => document.getElementById('screen-extractor').style.display = 'flex';
    window.openSendMessages = () => document.getElementById('screen-send-messages').style.display = 'flex';
    window.goBack = () => {
        document.getElementById('screen-add-members').style.display = 'none';
        document.getElementById('screen-extractor').style.display = 'none';
        document.getElementById('screen-send-messages').style.display = 'none';
        document.getElementById('contact-list-card').style.display = 'none';
        document.getElementById('contact-upload-card').style.display = 'block';
    };
    window.goBackToGroups = () => {
        document.getElementById('extract-contact-list-card').style.display = 'none';
        document.getElementById('extract-group-list-card').style.display = 'block';
    };

    // --- 👥 ADD MEMBERS ---
    const loadBtn = document.getElementById('loadContactsBtn');
    if (loadBtn) {
        loadBtn.addEventListener('click', async () => {
            try {
                loadBtn.innerHTML = '<span class="spinner"></span> Loading...';
                let permStatus = await Contacts.checkPermissions();
                if (permStatus.contacts !== 'granted') permStatus = await Contacts.requestPermissions();
                if (permStatus.contacts !== 'granted') {
                    showToast("Permission denied.", "error"); loadBtn.innerText = "📱 Load Phone Contacts"; return;
                }
                const result = await Contacts.getContacts({ projection: { name: true, phones: true } });
                if (!result.contacts || result.contacts.length === 0) {
                    showToast("No contacts found.", "error"); loadBtn.innerText = "📱 Load Phone Contacts"; return;
                }
                allContacts = processRawContacts(result.contacts);
                showContactsUI();
                showToast(`Loaded ${allContacts.length} contacts!`, "success");
            } catch (error) {
                showToast("System Error.", "error"); loadBtn.innerText = "📱 Load Phone Contacts";
            }
        });
    }

    window.handleFileUpload = function(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            const content = e.target.result;
            let parsed = [];
            if (file.name.endsWith('.csv')) {
                content.split('\n').forEach(line => {
                    const parts = line.split(',');
                    if(parts.length >= 2) {
                        let name = parts[0].replace(/"/g, '').trim();
                        let phone = parts[1].replace(/"/g, '').replace(/\D/g, '').trim();
                        if(phone.length >= 10) parsed.push({name: name || 'Unknown', phone: phone});
                    }
                });
            } else if (file.name.endsWith('.vcf')) {
                content.split('END:VCARD').forEach(card => {
                    const nameMatch = card.match(/FN:(.*?)(?:\r?\n|$)/);
                    const telMatch = card.match(/TEL.*?:(.*?)(?:\r?\n|$)/);
                    if(telMatch && telMatch[1]) {
                        let phone = telMatch[1].replace(/\D/g, '');
                        let name = nameMatch ? nameMatch[1].trim() : 'Unknown';
                        if(phone.length >= 10) parsed.push({name: name, phone: phone});
                    }
                });
            }
            if(parsed.length > 0) {
                allContacts = processRawContacts(parsed);
                showContactsUI();
                showToast(`Loaded ${allContacts.length} contacts from file!`, "success");
            } else showToast("No valid contacts found.", "error");
        };
        reader.readAsText(file);
    };

    function processRawContacts(raw) {
        let processed = raw.map(c => {
            let rawNum = (c.phones ? c.phones[0].number : c.phone) || "";
            rawNum = rawNum.replace(/\D/g, '');
            if (rawNum.length === 10) rawNum = '91' + rawNum;
            return { name: c.name || 'Unknown', phone: rawNum };
        }).filter(c => c.phone.length >= 10);
        const unique = [], seen = new Set();
        processed.forEach(c => { if (!seen.has(c.phone)) { seen.add(c.phone); unique.push(c); } });
        return unique;
    }

    function showContactsUI() {
        document.getElementById('contact-upload-card').style.display = 'none';
        document.getElementById('contact-list-card').style.display = 'block';
        filterContacts();
    }

    window.filterContacts = () => {
        const query = document.getElementById('searchInput').value.toLowerCase();
        filteredContacts = allContacts.filter(c => c.name.toLowerCase().includes(query) || c.phone.includes(query));
        const list = document.getElementById('contacts-list');
        list.innerHTML = '';
        filteredContacts.forEach((c) => {
            const isChecked = selectedContacts.has(c.phone) ? 'checked' : '';
            list.innerHTML += `<div class="contact-row">
                <input type="checkbox" class="contact-checkbox" ${isChecked} onchange="toggleContact('${c.phone}', this.checked)">
                <div class="contact-details">
                    <div class="contact-name">${c.name}</div>
                    <div class="contact-phone">+${c.phone}</div>
                </div>
            </div>`;
        });
        document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
    };

    window.toggleContact = (phone, isChecked) => {
        if (isChecked) selectedContacts.add(phone); else selectedContacts.delete(phone);
        document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
    };
    window.toggleAll = () => {
        const isChecked = document.getElementById('selectAll').checked;
        filteredContacts.forEach(c => { if (isChecked) selectedContacts.add(c.phone); else selectedContacts.delete(c.phone); });
        filterContacts();
    };

    window.createGroupFromSelected = () => {
        const groupName = document.getElementById('groupNameInput').value;
        if(!groupName) return showToast("Please enter Group Name.", "error");
        if(selectedContacts.size === 0) return showToast("Select at least one contact.", "error");
        const numbers = Array.from(selectedContacts);
        document.getElementById('contact-list-card').innerHTML = '<div style="text-align:center; padding:50px;"><div class="spinner" style="border-color:#FF9933; border-top-color:transparent; width:40px; height:40px; margin-bottom:20px;"></div><h3 style="color:#FF9933;">Creating Group...</h3></div>';
        fetch(`${BACKEND_URL}/api/ping`).catch(()=>{}).finally(() => {
            fetch(`${BACKEND_URL}/api/create-direct`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ numbers: numbers, groupName: groupName })
            }).then(res => {
                if(res.ok) { showToast("Group creation started!", "success"); setTimeout(() => { goBack(); }, 2000); }
                else showToast("Server error.", "error");
            }).catch(err => showToast("Network error.", "error"));
        });
    };

    // --- 📤 EXTRACTOR ---
    window.loadGroups = async () => {
        document.getElementById('groups-list').innerHTML = '<div style="text-align:center; padding:20px;"><div class="spinner" style="border-color:#007bff; border-top-color:transparent; width:30px; height:30px;"></div><p style="margin-top:10px;">Loading...</p></div>';
        try {
            const res = await fetch(`${BACKEND_URL}/api/groups`);
            const groups = await res.json();
            const list = document.getElementById('groups-list');
            list.innerHTML = '';
            if(groups.length === 0) list.innerHTML = '<p style="text-align:center; color:#777;">No groups found.</p>';
            groups.forEach(g => {
                list.innerHTML += `<div class="group-item" style="padding:15px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:center; background:white;">
                    <span style="font-size:15px; font-weight:bold; color:#333;">${g.subject} <br><small style="font-weight:normal; color:#777;">${g.size} members</small></span>
                    <button onclick="extractGroup('${g.id}', '${g.subject}')" style="background:#28a745; color:white; border:none; padding:10px 15px; border-radius:8px; font-weight:bold;">Extract</button>
                </div>`;
            });
        } catch (e) {
            document.getElementById('groups-list').innerHTML = '<p style="text-align:center; color:#dc3545;">Error. Server waking up.</p>';
        }
    };

    window.handleChatExport = function(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            const text = e.target.result;
            let foundNumbers = new Set();
            const phoneRegex = /(?:\+?91[\-\s]?)?[6-9]\d{9}/g;
            const matches = text.match(phoneRegex);
            if (!matches || matches.length === 0) return showToast("No numbers found.", "error");
            let parsed = [];
            matches.forEach(num => {
                let cleanNum = num.replace(/\D/g, '');
                if (cleanNum.length === 10) cleanNum = '91' + cleanNum;
                if (cleanNum.length === 12) {
                    foundNumbers.add(cleanNum);
                    parsed.push({ name: `Extracted_${parsed.length + 1}`, phone: cleanNum });
                }
            });
            if (parsed.length > 0) {
                const unique = [], seen = new Set();
                parsed.forEach(c => { if (!seen.has(c.phone)) { seen.add(c.phone); unique.push(c); } });
                extractedContacts = unique;
                document.getElementById('selected-group-name').innerText = "Imported from File";
                document.getElementById('extract-group-list-card').style.display = 'none';
                document.getElementById('extract-contact-list-card').style.display = 'block';
                const clist = document.getElementById('extract-contacts-list');
                clist.innerHTML = '';
                extractedContacts.forEach((c) => {
                    clist.innerHTML += `<div class="contact-row"><div class="contact-details"><div class="contact-name">${c.name}</div><div class="contact-phone">+${c.phone}</div></div></div>`;
                });
                showToast(`Extracted ${extractedContacts.length} numbers!`, "success");
            }
        };
        reader.readAsText(file);
    };

    window.extractGroup = async (id, name) => {
        currentGroupName = name;
        document.getElementById('groups-list').innerHTML = '<p style="text-align:center; padding:20px;">⏳ Extracting...</p>';
        try {
            const res = await fetch(`${BACKEND_URL}/api/extract/${id}`);
            let raw = await res.json();
            extractedContacts = processRawContacts(raw);
            document.getElementById('selected-group-name').innerText = name;
            document.getElementById('extract-group-list-card').style.display = 'none';
            document.getElementById('extract-contact-list-card').style.display = 'block';
            const clist = document.getElementById('extract-contacts-list');
            clist.innerHTML = '';
            extractedContacts.forEach((c) => {
                clist.innerHTML += `<div class="contact-row"><div class="contact-details"><div class="contact-name">${c.name}</div><div class="contact-phone">+${c.phone}</div></div></div>`;
            });
            showToast(`Extracted ${extractedContacts.length} contacts!`, "success");
        } catch (e) { showToast("Error extracting group.", "error"); }
    };

    window.downloadExtracted = (type) => {
        if(extractedContacts.length === 0) return;
        const label = document.getElementById('labelInput').value.trim();
        const labelPrefix = label ? `${label} - ` : '';
        let content = "", filename = currentGroupName + "_contacts";
        if (type === 'csv') {
            content = "Name,Phone\n" + extractedContacts.map(c => `"${labelPrefix}${c.name}","+${c.phone}"`).join("\n");
            filename += ".csv";
        } else if (type === 'vcf') {
            content = extractedContacts.map(c => `BEGIN:VCARD\nVERSION:3.0\nFN:${labelPrefix}${c.name}\nTEL;TYPE=CELL:+${c.phone}\nEND:VCARD`).join("\n");
            filename += ".vcf";
        } else if (type === 'serial_vcf') {
            content = extractedContacts.map((c, i) => {
                let serial = (i + 1).toString().padStart(2, '0');
                return `BEGIN:VCARD\nVERSION:3.0\nFN:${labelPrefix}${serial} - ${c.name}\nTEL;TYPE=CELL:+${c.phone}\nEND:VCARD`;
            }).join("\n");
            filename += "_Serial.vcf";
        }
        const blob = new Blob([content], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
        showToast("File Downloaded!", "success");
    };

    // --- 📩 BULK SEND MESSAGES ---
    window.startBulkSend = () => {
        const message = document.getElementById('bulkMessageInput').value.trim();
        const numbersText = document.getElementById('bulkNumbersInput').value.trim();
        if (!message) return showToast("Please enter a message.", "error");
        if (!numbersText) return showToast("Please enter numbers.", "error");
        let rawNumbers = numbersText.split(/[\n,]+/);
        let validNumbers = [];
        rawNumbers.forEach(num => {
            let cleanNum = num.replace(/\D/g, '');
            if (cleanNum.length === 10) cleanNum = '91' + cleanNum;
            if (cleanNum.length >= 11) validNumbers.push(cleanNum);
        });
        validNumbers = [...new Set(validNumbers)];
        if (validNumbers.length === 0) return showToast("No valid numbers.", "error");
        document.getElementById('screen-send-messages').innerHTML = `<div style="display:flex; flex-direction:column; justify-content:center; align-items:center; height:100vh; background:white;"><div class="spinner" style="border-color:#FF9933; border-top-color:transparent; width:50px; height:50px; margin-bottom:20px;"></div><h2 style="color:#FF9933;">Sending Messages...</h2><p style="color:#666; margin-top:10px;">Sending to ${validNumbers.length} contacts.</p><p style="color:#dc3545; font-size:12px; margin-top:20px;">Please do not close the app.</p></div>`;
        fetch(`${BACKEND_URL}/api/ping`).catch(()=>{}).finally(() => {
            fetch(`${BACKEND_URL}/api/send-bulk`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ numbers: validNumbers, message: message })
            }).then(res => {
                if(res.ok) { showToast(`Bulk sending started!`, "success"); setTimeout(() => { location.reload(); }, 3000); }
                else showToast("Server error.", "error");
            }).catch(err => showToast("Network error.", "error"));
        });
    };
});