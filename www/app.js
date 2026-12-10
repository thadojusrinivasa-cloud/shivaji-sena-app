document.addEventListener('DOMContentLoaded', () => {
    const { Contacts } = Capacitor.Plugins;
    const BACKEND_URL = "https://shivaji-sena-app.onrender.com"; 
    let allContacts = [], filteredContacts = [], selectedContacts = new Set(), extractedContacts = [], currentGroupName = "";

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
            let perm = await Contacts.checkPermissions();
            if (perm.contacts !== 'granted') perm = await Contacts.requestPermissions();
            if (perm.contacts !== 'granted') return alert("Permission denied");
            const result = await Contacts.getContacts({ projection: { name: true, phones: true } });
            allContacts = processRawContacts(result.contacts);
            document.getElementById('contact-upload-card').style.display = 'none';
            document.getElementById('contact-list-card').style.display = 'block';
            filterContacts();
        } catch (e) { alert("Error: " + e.message); }
    });

    function processRawContacts(raw) {
        let processed = raw.map(c => {
            let num = (c.phones ? c.phones[0].number : "") || "";
            num = num.replace(/\D/g, '');
            if (num.length === 10) num = '91' + num;
            return { name: c.name || 'Unknown', phone: num };
        }).filter(c => c.phone.length >= 10);
        const unique = [], seen = new Set();
        processed.forEach(c => { if (!seen.has(c.phone)) { seen.add(c.phone); unique.push(c); } });
        return unique;
    }

    window.filterContacts = () => {
        const q = document.getElementById('searchInput').value.toLowerCase();
        filteredContacts = allContacts.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q));
        const list = document.getElementById('contacts-list');
        list.innerHTML = filteredContacts.map(c => `
            <div class="contact-row">
                <input type="checkbox" ${selectedContacts.has(c.phone) ? 'checked' : ''} onchange="toggleContact('${c.phone}', this.checked)">
                <div><div>${c.name}</div><small>+${c.phone}</small></div>
            </div>
        `).join('');
        document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
    };

    window.toggleContact = (phone, isChecked) => {
        if (isChecked) selectedContacts.add(phone); else selectedContacts.delete(phone);
        document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
    };

    window.toggleAll = () => {
        const isChecked = document.getElementById('selectAll').checked;
        filteredContacts.forEach(c => isChecked ? selectedContacts.add(c.phone) : selectedContacts.delete(c.phone));
        filterContacts();
    };

    window.createGroupFromSelected = () => {
        const name = document.getElementById('groupNameInput').value;
        if (!name || selectedContacts.size === 0) return alert("Enter name and select contacts");
        fetch(`${BACKEND_URL}/api/create-direct`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ numbers: Array.from(selectedContacts), groupName: name })
        }).then(() => { alert("Group creating!"); goBack(); });
    };

    window.handleFileUpload = (e) => {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (ev) => {
            let parsed = [];
            if (file.name.endsWith('.csv')) {
                ev.target.result.split('\n').forEach(l => {
                    const p = l.split(','); if(p.length >= 2) parsed.push({name: p[0], phone: p[1].replace(/\D/g,'')});
                });
            } else if (file.name.endsWith('.vcf')) {
                ev.target.result.split('END:VCARD').forEach(c => {
                    const n = c.match(/FN:(.*?)(?:\r?\n|$)/), t = c.match(/TEL.*?:(.*?)(?:\r?\n|$)/);
                    if(t) parsed.push({name: n ? n[1] : 'Unknown', phone: t[1].replace(/\D/g,'')});
                });
            }
            allContacts = processRawContacts(parsed);
            document.getElementById('contact-upload-card').style.display = 'none';
            document.getElementById('contact-list-card').style.display = 'block';
            filterContacts();
        };
        reader.readAsText(file);
    };
});