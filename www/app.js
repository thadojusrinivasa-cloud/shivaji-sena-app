const { Contacts } = Capacitor.Plugins;
const BACKEND_URL = "https://shivaji-sena-app.onrender.com"; // ⚠️ మీ రెండర్ లింక్ ఇక్కడ ఉంది

let allContacts = [];
let filteredContacts = [];
let selectedContacts = new Set();

// Tab Switching
function switchTab(tabId, element) {
    document.querySelectorAll('.tab-content').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    document.getElementById('tab-' + tabId).style.display = 'block';
    element.classList.add('active');
}

// --- CREATE GROUP LOGIC ---
document.getElementById('loadContactsBtn').addEventListener('click', async () => {
    try {
        document.getElementById('loadContactsBtn').innerText = "⏳ Loading...";
        const result = await Contacts.getContacts({ projection: { name: true, phones: true } });
        
        allContacts = result.contacts
            .filter(c => c.phones && c.phones.length > 0)
            .map(c => {
                let rawNum = c.phones[0].number.replace(/\D/g, '');
                if (rawNum.length === 10) rawNum = '91' + rawNum;
                return { name: c.name ? c.name.display : 'Unknown', phone: rawNum };
            }).filter(c => c.phone.length >= 10);

        const uniqueContacts = [];
        const seenNumbers = new Set();
        allContacts.forEach(c => {
            if (!seenNumbers.has(c.phone)) { seenNumbers.add(c.phone); uniqueContacts.push(c); }
        });
        allContacts = uniqueContacts;

        document.getElementById('contact-upload-card').style.display = 'none';
        document.getElementById('contact-list-card').style.display = 'block';
        filterContacts();
    } catch (error) {
        alert("Failed to load contacts. Check permissions.");
        document.getElementById('loadContactsBtn').innerText = "📱 Load Phone Contacts";
    }
});

function filterContacts() {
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
}

function toggleContact(phone, isChecked) {
    if (isChecked) selectedContacts.add(phone); else selectedContacts.delete(phone);
    document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
}

function toggleAll() {
    const isChecked = document.getElementById('selectAll').checked;
    filteredContacts.forEach(c => {
        if (isChecked) selectedContacts.add(c.phone); else selectedContacts.delete(c.phone);
    });
    filterContacts();
}

function createGroupFromSelected() {
    const groupName = document.getElementById('groupNameInput').value;
    if(!groupName) return alert("Please enter Group Name.");
    if(selectedContacts.size === 0) return alert("Select at least one contact.");

    const numbers = Array.from(selectedContacts);
    document.getElementById('contact-list-card').innerHTML = '<h2 style="text-align:center; color:#FF9933;">⏳ Creating Group...</h2><p style="text-align:center;">Please check WhatsApp.</p>';
    
    fetch(`${BACKEND_URL}/api/create-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numbers: numbers, groupName: groupName })
    }).then(res => alert("✅ WhatsApp లో గ్రూప్ క్రియేట్ అవుతోంది!"))
      .catch(err => alert("❌ నెట్‌వర్క్ ఎర్రర్: బ్యాకెండ్ స్లీప్ లో ఉండొచ్చు. 1 నిమిషం తర్వాత ట్రై చేయండి."));
}

// --- EXTRACT GROUP LOGIC ---
let extractedContacts = [];
let currentGroupName = "";

async function loadGroups() {
    document.getElementById('groups-list').innerHTML = '<p>⏳ Loading groups...</p>';
    try {
        const res = await fetch(`${BACKEND_URL}/api/groups`);
        const groups = await res.json();
        const list = document.getElementById('groups-list');
        list.innerHTML = '';
        if(groups.length === 0) list.innerHTML = '<p>No groups found.</p>';
        
        groups.forEach(g => {
            list.innerHTML += `<div class="group-item" style="padding:10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between;">
                <span style="font-size:14px; font-weight:bold;">${g.subject} <br><small style="font-weight:normal; color:#666;">${g.size} members</small></span>
                <button onclick="extractGroup('${g.id}', '${g.subject}')" style="background:#28a745; color:white; border:none; padding:8px 12px; border-radius:5px;">Extract</button>
            </div>`;
        });
    } catch (e) {
        document.getElementById('groups-list').innerHTML = '<p style="color:red;">Error loading groups. Backend may be sleeping.</p>';
    }
}

async function extractGroup(id, name) {
    currentGroupName = name;
    document.getElementById('groups-list').innerHTML = '<p>⏳ Extracting...</p>';
    try {
        const res = await fetch(`${BACKEND_URL}/api/extract/${id}`);
        extractedContacts = await res.json();
        
        document.getElementById('selected-group-name').innerText = name;
        document.getElementById('extract-group-list-card').style.display = 'none';
        document.getElementById('extract-contact-list-card').style.display = 'block';
        
        const clist = document.getElementById('extract-contacts-list');
        clist.innerHTML = '';
        extractedContacts.forEach((c) => {
            clist.innerHTML += `<div class="contact-row">
                <div class="contact-details">
                    <div class="contact-name">${c.name}</div>
                    <div class="contact-phone">+${c.phone}</div>
                </div>
            </div>`;
        });
    } catch (e) {
        alert("Error extracting group.");
    }
}

function goBackToGroups() {
    document.getElementById('extract-contact-list-card').style.display = 'none';
    document.getElementById('extract-group-list-card').style.display = 'block';
}

function downloadExtracted(type) {
    if(extractedContacts.length === 0) return;
    let content = "";
    let filename = currentGroupName + "_contacts";

    if (type === 'csv') {
        content = "Name,Phone\n" + extractedContacts.map(c => `"${c.name}","+${c.phone}"`).join("\n");
        filename += ".csv";
    } else if (type === 'vcf') {
        content = extractedContacts.map(c => `BEGIN:VCARD\nVERSION:3.0\nFN:${c.name}\nTEL;TYPE=CELL:+${c.phone}\nEND:VCARD`).join("\n");
        filename += ".vcf";
    } else if (type === 'serial_vcf') {
        content = extractedContacts.map((c, i) => {
            let serial = (i + 1).toString().padStart(2, '0');
            return `BEGIN:VCARD\nVERSION:3.0\nFN:${serial} - ${c.name}\nTEL;TYPE=CELL:+${c.phone}\nEND:VCARD`;
        }).join("\n");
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
    if(extractedContacts.length === 0) return;
    let text = "*Group:* " + currentGroupName + "\n\n";
    extractedContacts.forEach((c, i) => { text += `${i+1}. ${c.name} - +${c.phone}\n`; });
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
}