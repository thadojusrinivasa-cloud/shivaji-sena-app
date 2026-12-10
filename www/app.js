document.addEventListener('DOMContentLoaded', () => {
    const { Contacts } = Capacitor.Plugins;
    const BACKEND_URL = "https://shivaji-sena-app.onrender.com"; 
    let allContacts = [], filteredContacts = [], selectedContacts = new Set(), extractedContacts = [], currentGroupName = "";

    window.showToast = (msg, type='info') => {
        let c = document.getElementById('toast-container') || (() => { const d = document.createElement('div'); d.id = 'toast-container'; document.body.appendChild(d); return d; })();
        let t = document.createElement('div'); t.className = `toast ${type}`;
        t.innerHTML = `<span>${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span> <span>${msg}</span>`;
        c.appendChild(t); setTimeout(() => t.classList.add('show'), 10);
        setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3000);
    };

    window.openAddMembers = () => document.getElementById('screen-add-members').style.display = 'flex';
    window.openExtractor = () => document.getElementById('screen-extractor').style.display = 'flex';
    window.openSendMessages = () => document.getElementById('screen-send-messages').style.display = 'flex';
    window.goBack = () => {
        document.getElementById('screen-add-members').style.display = 'none';
        document.getElementById('screen-extractor').style.display = 'none';
        document.getElementById('screen-send-messages').style.display = 'none';
    };

    document.getElementById('loadContactsBtn').addEventListener('click', async () => {
        try {
            let p = await Contacts.checkPermissions();
            if (p.contacts !== 'granted') p = await Contacts.requestPermissions();
            if (p.contacts !== 'granted') return showToast("Permission denied", "error");
            const res = await Contacts.getContacts({ projection: { name: true, phones: true } });
            allContacts = processRawContacts(res.contacts);
            document.getElementById('contact-upload-card').style.display = 'none';
            document.getElementById('contact-list-card').style.display = 'block';
            filterContacts();
            showToast(`Loaded ${allContacts.length} contacts`, "success");
        } catch (e) { showToast("Error: " + e.message, "error"); }
    });

    function processRawContacts(raw) {
        let p = raw.map(c => {
            let n = (c.phones ? c.phones[0].number : "") || "";
            n = n.replace(/\D/g, ''); if (n.length === 10) n = '91' + n;
            return { name: c.name || 'Unknown', phone: n };
        }).filter(c => c.phone.length >= 10);
        const u = [], s = new Set();
        p.forEach(c => { if (!s.has(c.phone)) { s.add(c.phone); u.push(c); } });
        return u;
    }

    window.filterContacts = () => {
        const q = document.getElementById('searchInput').value.toLowerCase();
        filteredContacts = allContacts.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q));
        document.getElementById('contacts-list').innerHTML = filteredContacts.map(c => `
            <div class="contact-row"><input type="checkbox" ${selectedContacts.has(c.phone) ? 'checked' : ''} onchange="toggleContact('${c.phone}', this.checked)"><div><div>${c.name}</div><small>+${c.phone}</small></div></div>
        `).join('');
        document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
    };
    window.toggleContact = (phone, isChecked) => { if (isChecked) selectedContacts.add(phone); else selectedContacts.delete(phone); document.getElementById('selected-count').innerText = selectedContacts.size + " Selected"; };
    window.toggleAll = () => { const isChecked = document.getElementById('selectAll').checked; filteredContacts.forEach(c => isChecked ? selectedContacts.add(c.phone) : selectedContacts.delete(c.phone)); filterContacts(); };
    window.createGroupFromSelected = () => {
        const name = document.getElementById('groupNameInput').value;
        if (!name || selectedContacts.size === 0) return showToast("Enter name & select contacts", "error");
        fetch(`${BACKEND_URL}/api/create-direct`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numbers: Array.from(selectedContacts), groupName: name }) }).then(() => { showToast("Group creating!", "success"); setTimeout(goBack, 2000); });
    };

    window.handleFileUpload = (e) => {
        const file = e.target.files[0]; const reader = new FileReader();
        reader.onload = (ev) => {
            let p = [];
            if (file.name.endsWith('.csv')) { ev.target.result.split('\n').forEach(l => { const x = l.split(','); if(x.length >= 2) p.push({name: x[0], phone: x[1].replace(/\D/g,'')}); }); }
            else if (file.name.endsWith('.vcf')) { ev.target.result.split('END:VCARD').forEach(c => { const n = c.match(/FN:(.*?)(?:\r?\n|$)/), t = c.match(/TEL.*?:(.*?)(?:\r?\n|$)/); if(t) p.push({name: n ? n[1] : 'Unknown', phone: t[1].replace(/\D/g,'')}); }); }
            allContacts = processRawContacts(p); document.getElementById('contact-upload-card').style.display = 'none'; document.getElementById('contact-list-card').style.display = 'block'; filterContacts();
            showToast(`Loaded ${allContacts.length} contacts`, "success");
        };
        reader.readAsText(file);
    };

    window.loadGroups = async () => {
        try {
            const res = await fetch(`${BACKEND_URL}/api/groups`); const g = await res.json();
            document.getElementById('groups-list').innerHTML = g.map(x => `<div style="padding:10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between;"><span>${x.subject} (${x.size})</span><button onclick="extractGroup('${x.id}', '${x.subject}')" style="background:#28a745; color:white; border:none; padding:5px 10px; border-radius:5px;">Extract</button></div>`).join('');
        } catch(e) { showToast("Error loading groups", "error"); }
    };
    window.extractGroup = async (id, name) => {
        currentGroupName = name;
        const res = await fetch(`${BACKEND_URL}/api/extract/${id}`); const raw = await res.json();
        extractedContacts = processRawContacts(raw);
        document.getElementById('selected-group-name').innerText = name;
        document.getElementById('extract-group-list-card').style.display = 'none';
        document.getElementById('extract-contact-list-card').style.display = 'block';
        document.getElementById('extract-contacts-list').innerHTML = extractedContacts.map(c => `<div class="contact-row"><div><div>${c.name}</div><small>+${c.phone}</small></div></div>`).join('');
        showToast(`Extracted ${extractedContacts.length} contacts`, "success");
    };
    window.handleChatExport = (e) => {
        const reader = new FileReader(); reader.onload = (ev) => {
            const m = ev.target.result.match(/(?:\+?91[\-\s]?)?[6-9]\d{9}/g);
            if (!m) return showToast("No numbers found", "error");
            let p = []; const s = new Set();
            m.forEach(n => { let c = n.replace(/\D/g,''); if(c.length === 10) c = '91'+c; if(c.length === 12 && !s.has(c)) { s.add(c); p.push({name: `Extracted_${p.length+1}`, phone: c}); } });
            extractedContacts = p;
            document.getElementById('selected-group-name').innerText = "Imported from File";
            document.getElementById('extract-group-list-card').style.display = 'none';
            document.getElementById('extract-contact-list-card').style.display = 'block';
            document.getElementById('extract-contacts-list').innerHTML = p.map(c => `<div class="contact-row"><div><div>${c.name}</div><small>+${c.phone}</small></div></div>`).join('');
            showToast(`Extracted ${p.length} numbers`, "success");
        }; reader.readAsText(e.target.files[0]);
    };
    window.downloadExtracted = (type) => {
        if (extractedContacts.length === 0) return;
        const l = document.getElementById('labelInput').value.trim(); const pre = l ? `${l} - ` : '';
        let c = "", f = currentGroupName + "_contacts";
        if (type === 'csv') { c = "Name,Phone\n" + extractedContacts.map(x => `"${pre}${x.name}","+${x.phone}"`).join("\n"); f += ".csv"; }
        else if (type === 'vcf') { c = extractedContacts.map(x => `BEGIN:VCARD\nVERSION:3.0\nFN:${pre}${x.name}\nTEL;TYPE=CELL:+${x.phone}\nEND:VCARD`).join("\n"); f += ".vcf"; }
        else { c = extractedContacts.map((x,i) => `BEGIN:VCARD\nVERSION:3.0\nFN:${pre}${(i+1).toString().padStart(2,'0')} - ${x.name}\nTEL;TYPE=CELL:+${x.phone}\nEND:VCARD`).join("\n"); f += "_Serial.vcf"; }
        const b = new Blob([c], {type:'text/plain'}); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f; a.click(); showToast("Downloaded!", "success");
    };
    window.startBulkSend = () => {
        const m = document.getElementById('bulkMessageInput').value.trim(); const n = document.getElementById('bulkNumbersInput').value.trim();
        if (!m || !n) return showToast("Enter message and numbers", "error");
        let valid = []; n.split(/[\n,]+/).forEach(x => { let c = x.replace(/\D/g,''); if(c.length === 10) c = '91'+c; if(c.length >= 11) valid.push(c); });
        valid = [...new Set(valid)];
        fetch(`${BACKEND_URL}/api/send-bulk`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({numbers: valid, message: m}) }).then(() => { showToast("Sending started!", "success"); setTimeout(goBack, 2000); });
    };
});