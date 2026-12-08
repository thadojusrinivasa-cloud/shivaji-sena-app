// డాక్యుమెంట్ పూర్తిగా లోడ్ అయ్యాకే కోడ్ రన్ అయ్యేలా చేస్తున్నాం (ఎర్రర్స్ రాకుండా)
document.addEventListener('DOMContentLoaded', () => {
    
    const { Contacts } = Capacitor.Plugins;
    const BACKEND_URL = "https://shivaji-sena-app.onrender.com"; // ⚠️ మీ లింక్ కరెక్ట్ గా ఉందా చెక్ చేయండి

    let allContacts = [];
    let filteredContacts = [];
    let selectedContacts = new Set();
    let extractedContacts = [];
    let currentGroupName = "";

    // ==========================================
    // 🎨 UI NAVIGATION FUNCTIONS
    // ==========================================

    window.openAddMembers = function() {
        document.getElementById('screen-add-members').style.display = 'flex';
    };

    window.openExtractor = function() {
        document.getElementById('screen-extractor').style.display = 'flex';
    };

    window.goBack = function() {
        document.getElementById('screen-add-members').style.display = 'none';
        document.getElementById('screen-extractor').style.display = 'none';
    };

    window.goBackToGroups = function() {
        document.getElementById('extract-contact-list-card').style.display = 'none';
        document.getElementById('extract-group-list-card').style.display = 'block';
    };

    // ==========================================
    // 👥 ADD MEMBERS (CREATE GROUP) LOGIC
    // ==========================================

    const loadBtn = document.getElementById('loadContactsBtn');
    if (loadBtn) {
        loadBtn.addEventListener('click', async () => {
            try {
                loadBtn.innerText = "⏳ Loading Contacts...";

                let permStatus = await Contacts.checkPermissions();
                if (permStatus.contacts !== 'granted') {
                    permStatus = await Contacts.requestPermissions();
                }

                if (permStatus.contacts !== 'granted') {
                    alert("❌ Permission denied. Please allow contacts access in phone settings.");
                    loadBtn.innerText = "📱 Load Phone Contacts";
                    return;
                }

                const result = await Contacts.getContacts({ projection: { name: true, phones: true } });
                
                if (!result.contacts || result.contacts.length === 0) {
                    alert("⚠️ No contacts found in your phone.");
                    loadBtn.innerText = "📱 Load Phone Contacts";
                    return;
                }

                allContacts = result.contacts
                    .filter(c => c.phones && c.phones.length > 0)
                    .map(c => {
                        let rawNum = (c.phones[0].number || c.phones[0].value || "").replace(/\D/g, '');
                        if (rawNum.length === 10) rawNum = '91' + rawNum;
                        return { 
                            name: c.name ? (c.name.display || c.name.given) : 'Unknown', 
                            phone: rawNum 
                        };
                    }).filter(c => c.phone.length >= 10);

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
                alert("❌ System Error: " + JSON.stringify(error));
                loadBtn.innerText = "📱 Load Phone Contacts";
            }
        });
    }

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

    window.toggleContact = function(phone, isChecked) {
        if (isChecked) selectedContacts.add(phone); 
        else selectedContacts.delete(phone);
        document.getElementById('selected-count').innerText = selectedContacts.size + " Selected";
    };

    window.toggleAll = function() {
        const isChecked = document.getElementById('selectAll').checked;
        filteredContacts.forEach(c => {
            if (isChecked) selectedContacts.add(c.phone); 
            else selectedContacts.delete(c.phone);
        });
        filterContacts();
    };

    window.createGroupFromSelected = function() {
        const groupName = document.getElementById('groupNameInput').value;
        if(!groupName) return alert("దయచేసి గ్రూప్ పేరు ఇవ్వండి.");
        if(selectedContacts.size === 0) return alert("కనీసం ఒక కాంటాక్ట్ నైనా సెలెక్ట్ చేయండి.");

        const numbers = Array.from(selectedContacts);
        document.getElementById('contact-list-card').innerHTML = '<h2 style="text-align:center; color:#FF9933; margin-top:50px;">⏳ Creating Group...</h2><p style="text-align:center; color:#666;">Please wait, waking up server...</p>';
        
        fetch(`${BACKEND_URL}/api/ping`).catch(()=>{}).finally(() => {
            fetch(`${BACKEND_URL}/api/create-direct`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ numbers: numbers, groupName: groupName })
            }).then(res => {
                if(res.ok) alert("✅ Group creation started! Check WhatsApp in a few seconds.");
                else alert("❌ Server error.");
            }).catch(err => alert("❌ Network error: Backend might be sleeping. Please try again."));
        });
    };

    // ==========================================
    // 📤 GROUP EXTRACTOR LOGIC
    // ==========================================

    window.loadGroups = async function() {
        document.getElementById('groups-list').innerHTML = '<p>⏳ Loading groups... (Server may take 50s to wake up)</p>';
        try {
            const res = await fetch(`${BACKEND_URL}/api/groups`);
            const groups = await res.json();
            const list = document.getElementById('groups-list');
            list.innerHTML = '';
            if(groups.length === 0) list.innerHTML = '<p>No groups found.</p>';
            
            groups.forEach(g => {
                list.innerHTML += `<div class="group-item" style="padding:12px 10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:15px; font-weight:bold; color:#333;">${g.subject} <br><small style="font-weight:normal; color:#777;">${g.size} members</small></span>
                    <button onclick="extractGroup('${g.id}', '${g.subject}')" style="background:#28a745; color:white; border:none; padding:8px 12px; border-radius:6px; font-weight:bold;">Extract</button>
                </div>`;
            });
        } catch (e) {
            document.getElementById('groups-list').innerHTML = '<p style="color:red;">Error loading groups. Backend is waking up. Please try again.</p>';
        }
    };

    window.extractGroup = async function(id, name) {
        currentGroupName = name;
        document.getElementById('groups-list').innerHTML = '<p>⏳ Extracting contacts...</p>';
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
    };

    window.downloadExtracted = function(type) {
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
    };

    window.shareViaWhatsApp = function() {
        if(extractedContacts.length === 0) return;
        let text = "*Group:* " + currentGroupName + "\n\n";
        extractedContacts.forEach((c, i) => { text += `${i+1}. ${c.name} - +${c.phone}\n`; });
        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
    };

});