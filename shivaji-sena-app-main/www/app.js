import { Contacts } from '@capacitor/contacts';

let allContacts = [];
let filteredContacts = [];
let selectedContacts = new Set();

const byId = (id) => document.getElementById(id);

function normalizePhone(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.length === 10) digits = '91' + digits;
    return digits;
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

byId('loadContactsBtn').addEventListener('click', async () => {
    const button = byId('loadContactsBtn');
    button.disabled = true;
    button.innerText = '⏳ Loading Contacts...';

    try {
        // Capacitor Contacts v2 API: find() returns displayName + phoneNumbers.
        // Android runtime READ_CONTACTS permission is requested by the plugin.
        const result = await Contacts.find({
            fields: ['displayName', 'phoneNumbers', 'name'],
            desiredFields: ['displayName', 'phoneNumbers', 'name'],
            multiple: true,
            hasPhoneNumber: true
        });

        const sourceContacts = Array.isArray(result?.contacts) ? result.contacts : [];
        const seenNumbers = new Set();
        allContacts = [];

        sourceContacts.forEach((contact) => {
            const displayName = contact.displayName || contact.name?.formatted ||
                [contact.name?.givenName, contact.name?.middleName, contact.name?.familyName]
                    .filter(Boolean).join(' ') || 'Unknown';

            (contact.phoneNumbers || []).forEach((phoneEntry) => {
                const phone = normalizePhone(phoneEntry.value);
                if (phone.length >= 10 && !seenNumbers.has(phone)) {
                    seenNumbers.add(phone);
                    allContacts.push({ name: displayName, phone });
                }
            });
        });

        if (allContacts.length === 0) {
            alert('ఫోన్ బుక్‌లో ఫోన్ నంబర్లు ఉన్న Contacts కనిపించలేదు. Permission ఇచ్చారో చూడండి.');
            return;
        }

        selectedContacts.clear();
        byId('contact-upload-card').style.display = 'none';
        byId('contact-list-card').style.display = 'block';
        filterContacts();
    } catch (error) {
        console.error('Contacts load failed:', error);
        const code = error?.code ? ` (${error.code})` : '';
        const message = error?.message || 'Unknown error';
        alert(`Contacts లోడ్ కాలేదు${code}: ${message}\n\nAndroid Settings > Apps > Shivaji Sena App > Permissions > Contacts లో Allow చేయండి.`);
    } finally {
        button.disabled = false;
        button.innerText = '📱 Load Phone Contacts';
    }
});

function filterContacts() {
    const query = (byId('searchInput').value || '').toLowerCase().trim();
    filteredContacts = allContacts.filter((contact) =>
        contact.name.toLowerCase().includes(query) || contact.phone.includes(query)
    );

    const list = byId('contacts-list');
    list.innerHTML = '';

    filteredContacts.forEach((contact) => {
        const row = document.createElement('div');
        row.className = 'contact-row';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'contact-checkbox';
        checkbox.checked = selectedContacts.has(contact.phone);
        checkbox.addEventListener('change', () => toggleContact(contact.phone, checkbox.checked));

        const details = document.createElement('div');
        details.className = 'contact-details';
        const name = document.createElement('div');
        name.className = 'contact-name';
        name.textContent = contact.name;
        const phone = document.createElement('div');
        phone.className = 'contact-phone';
        phone.textContent = '+' + contact.phone;
        details.append(name, phone);
        row.append(checkbox, details);
        list.appendChild(row);
    });
    updateSelectedCount();
}

function toggleContact(phone, isChecked) {
    if (isChecked) selectedContacts.add(phone);
    else selectedContacts.delete(phone);
    updateSelectedCount();
}

function toggleAll() {
    const isChecked = byId('selectAll').checked;
    filteredContacts.forEach((contact) => {
        if (isChecked) selectedContacts.add(contact.phone);
        else selectedContacts.delete(contact.phone);
    });
    filterContacts();
}

function updateSelectedCount() {
    byId('selected-count').innerText = selectedContacts.size + ' Selected';
}

async function createGroupFromSelected() {
    const groupName = byId('groupNameInput').value.trim();
    if (!groupName) return alert('Please enter Group Name.');
    if (selectedContacts.size === 0) return alert('Please select at least one contact.');

    const numbers = Array.from(selectedContacts);
    const backendURL = 'https://shivaji-sena-app.onrender.com/api/create-direct';
    try {
        const response = await fetch(backendURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ numbers, groupName })
        });
        if (!response.ok) throw new Error(`Backend returned HTTP ${response.status}`);
        alert('✅ Request sent to WhatsApp backend. Check the backend/WhatsApp status.');
    } catch (error) {
        alert('❌ Backend connection failed: ' + error.message);
    }
}

// Keep the existing inline HTML handlers working after bundling into an IIFE.
window.filterContacts = filterContacts;
window.toggleAll = toggleAll;
window.createGroupFromSelected = createGroupFromSelected;
