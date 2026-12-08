// Capacitor Contacts ప్లగిన్
const { Contacts } = Capacitor.Plugins;

let allContacts = [];
let filteredContacts = [];
let selectedContacts = new Set();

document.getElementById('loadContactsBtn').addEventListener('click', async () => {
    try {
        document.getElementById('loadContactsBtn').innerText = "⏳ Loading Contacts...";
        
        // ఫోన్ బుక్ నుండి కాంటాక్ట్స్ తీసుకోవడం
        const result = await Contacts.getContacts({
            projection: { name: true, phones: true }
        });

        if (result.contacts.length === 0) {
            alert("No contacts found in your phone book.");
            return;
        }

        // కాంటాక్ట్స్ ఫిల్టర్ చేయడం (నంబర్ ఉన్నవి మాత్రమే)
        allContacts = result.contacts
            .filter(c => c.phones && c.phones.length > 0)
            .map(c => {
                let rawNum = c.phones[0].number.replace(/\D/g, '');
                if (rawNum.length === 10) rawNum = '91' + rawNum;
                return {
                    name: c.name ? c.name.display : 'Unknown',
                    phone: rawNum
                };
            })
            .filter(c => c.phone.length >= 10); // చిన్న నంబర్లను తీసేయడం

        // డూప్లికేట్ నంబర్లను తీసేయడం
        const uniqueContacts = [];
        const seenNumbers = new Set();
        allContacts.forEach(c => {
            if (!seenNumbers.has(c.phone)) {
                seenNumbers.add(c.phone);
                uniqueContacts.push(c);
            }
        });
        allContacts = uniqueContacts;

        document.getElementById('contact-upload-card').style.display = 'none';
        document.getElementById('contact-list-card').style.display = 'block';
        filterContacts();

    } catch (error) {
        console.error("Error loading contacts:", error);
        alert("Failed to load contacts. Please check permissions.");
        document.getElementById('loadContactsBtn').innerText = "📱 Load Phone Contacts";
    }
});

function filterContacts() {
    const query = document.getElementById('searchInput').value.toLowerCase();
    filteredContacts = allContacts.filter(c => c.name.toLowerCase().includes(query) || c.phone.includes(query));
    
    const list = document.getElementById('contacts-list');
    list.innerHTML = '';
    
    filteredContacts.forEach((c, i) => {
        const isChecked = selectedContacts.has(c.phone) ? 'checked' : '';
        list.innerHTML += `<div class="contact-row">
            <input type="checkbox" class="contact-checkbox" data-phone="${c.phone}" ${isChecked} onchange="toggleContact('${c.phone}', this.checked)">
            <div class="contact-details">
                <div class="contact-name">${c.name}</div>
                <div class="contact-phone">+${c.phone}</div>
            </div>
        </div>`;
    });
    updateSelectedCount();
}

function toggleContact(phone, isChecked) {
    if (isChecked) selectedContacts.add(phone);
    else selectedContacts.delete(phone);
    updateSelectedCount();
}

function toggleAll() {
    const isChecked = document.getElementById('selectAll').checked;
    filteredContacts.forEach(c => {
        if (isChecked) selectedContacts.add(c.phone);
        else selectedContacts.delete(c.phone);
    });
    filterContacts();
}

function updateSelectedCount() {
    document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
}

function createGroupFromSelected() {
    const groupName = document.getElementById('groupNameInput').value;
    if(!groupName) return alert("Please enter Group Name.");
    if(selectedContacts.size === 0) return alert("Please select at least one contact.");

    const numbers = Array.from(selectedContacts);
    
    // ఇక్కడ మనం మన Render.com బ్యాకెండ్ కి డేటా పంపుతాము
    alert(`Creating group "${groupName}" with ${numbers.length} contacts!`);
    
    // మన బ్యాకెండ్ URL ఇక్కడ ఇవ్వాలి
    const backendURL = const backendURL = "https://shivaji-sena-app.onrender.com/api/create-direct"; ⚠️ మీ రెండర్ లింక్ ఇక్కడ పెట్టండి
    
    fetch(backendURL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numbers: numbers, groupName: groupName })
    }).then(res => {
        if(res.ok) alert("✅ WhatsApp లో గ్రూప్ క్రియేట్ అవుతోంది! చెక్ చేయండి.");
        else alert("❌ ఎర్రర్ వచ్చింది. బ్యాకెండ్ చెక్ చేయండి.");
    }).catch(err => {
        alert("❌ నెట్‌వర్క్ ఎర్రర్: " + err.message);
    });
}