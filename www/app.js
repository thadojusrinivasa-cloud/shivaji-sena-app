document.addEventListener('DOMContentLoaded', () => {
    const { Contacts } = Capacitor.Plugins;
    const BACKEND_URL = "https://shivaji-sena-app.onrender.com"; 

    let allContacts = [];
    let filteredContacts = [];
    let selectedContacts = new Set();
    let extractedContacts = [];
    let currentGroupName = "";

    // ==========================================
    // 🎨 Premium Toast Notification Function
    // ==========================================
    window.showToast = function(message, type = 'info', duration = 3000) {
        const container = document.getElementById('toast-container') || createToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        let icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
        toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    };

    function createToastContainer() {
        const div = document.createElement('div');
        div.id = 'toast-container';
        document.body.appendChild(div);
        return div;
    }

    // ==========================================
    // 🎨 UI NAVIGATION
    // ==========================================
    window.openAddMembers = () => document.getElementById('screen-add-members').style.display = 'flex';
    window.openExtractor = () => document.getElementById('screen-extractor').style.display = 'flex';
    window.goBack = () => {
        document.getElementById('screen-add-members').style.display = 'none';
        document.getElementById('screen-extractor').style.display = 'none';
    };
    window.goBackToGroups = () => {
        document.getElementById('extract-contact-list-card').style.display = 'none';
        document.getElementById('extract-group-list-card').style.display = 'block';
    };

    // ==========================================
    // 👥 ADD MEMBERS (CREATE GROUP)
    // ==========================================
    const loadBtn = document.getElementById('loadContactsBtn');
    if (loadBtn) {
        loadBtn.addEventListener('click', async () => {
            try {
                loadBtn.innerHTML = '<span class="spinner"></span> Loading...';
                
                let permStatus = await Contacts.checkPermissions();
                if (permStatus.contacts !== 'granted') {
                    permStatus = await Contacts.requestPermissions();
                }

                if (permStatus.contacts !== 'granted') {
                    showToast("Permission denied. Allow contacts in settings.", "error");
                    loadBtn.innerText = "📱 Load Phone Contacts";
                    return;
                }

                const result = await Contacts.getContacts({ projection: { name: true, phones: true } });
                
                if (!result.contacts || result.contacts.length === 0) {
                    showToast("No contacts found in phone.", "error");
                    loadBtn.innerText = "📱 Load Phone Contacts";
                    return;
                }

                allContacts = result.contacts
                    .filter(c => c.phones && c.phones.length > 0)
                    .map(c => {
                        let rawNum = (c.phones[0].number || c.phones[0].value || "").replace(/\D/g, '');
                        if (rawNum.length === 10) rawNum = '91' + rawNum;
                        return { name: c.name ? (c.name.display || c.name.given) : 'Unknown', phone: rawNum };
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
                showToast(`Loaded ${allContacts.length} unique contacts!`, "success");
                
            } catch (error) {
                showToast("System Error: " + JSON.stringify(error), "error");
                loadBtn.innerText = "📱 Load Phone Contacts";
            }
        });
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
        filteredContacts.forEach(c => {
            if (isChecked) selectedContacts.add(c.phone); else selectedContacts.delete(c.phone);
        });
        filterContacts();
    };

    window.createGroupFromSelected = () => {
        const groupName = document.getElementById('groupNameInput').value;
        if(!groupName) return showToast("Please enter Group Name.", "error");
        if(selectedContacts.size === 0) return showToast("Select at least one contact.", "error");

        const numbers = Array.from(selectedContacts);
        document.getElementById('contact-list-card').innerHTML = '<div style="text-align:center; padding:50px;"><div class="spinner" style="border-color:#FF9933; border-top-color:transparent; width:40px; height:40px; margin-bottom:20px;"></div><h3 style="color:#FF9933;">Creating Group...</h3><p>Please wait, waking up server...</p></div>';
        
        fetch(`${BACKEND_URL}/api/ping`).catch(()=>{}).finally(() => {
            fetch(`${BACKEND_URL}/api/create-direct`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ numbers: numbers, groupName: groupName })
            }).then(res => {
                if(res.ok) {
                    showToast("Group creation started! Check WhatsApp.", "success", 5000);
                    setTimeout(() => { goBack(); }, 2000);
                } else {
                    showToast("Server error occurred.", "error");
                }
            }).catch(err => showToast("Network error. Server might be sleeping.", "error"));
        });
    };

    // ==========================================
    // 📤 EXTRACTOR
    // ==========================================
    window.loadGroups = async () => {
        document.getElementById('groups-list').innerHTML = '<div style="text-align:center; padding:20px;"><div class="spinner" style="border-color:#007bff; border-top-color:transparent; width:30px; height:30px;"></div><p style="margin-top:10px;">Loading groups...</p></div>';
        try {
            const res = await fetch(`${BACKEND_URL}/api/groups`);
            const groups = await res.json();
            const list = document.getElementById('groups-list');
            list.innerHTML = '';
            if(groups.length === 0) list.innerHTML = '<p style="text-align:center; color:#777;">No groups found.</p>';
            
            groups.forEach(g => {
                list.innerHTML += `<div class="group-item" style="padding:15px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:center; background:white;">
                    <span style="font-size:15px; font-weight:bold; color:#333;">${g.subject} <br><small style="font-weight:normal; color:#777;">${g.size} members</small></span>
                    <button onclick="extractGroup('${g.id}', '${g.subject}')" style="background:#28a745; color:white; border:none; padding:10px 15px; border-radius:8px; font-weight:bold; box-shadow:0 3px 8px rgba(40,167,69,0.3);">Extract</button>
                </div>`;
            });
        } catch (e) {
            document.getElementById('groups-list').innerHTML = '<p style="text-align:center; color:#dc3545;">Error loading groups. Server waking up. Try again.</p>';
        }
    };

    window.extractGroup = async (id, name) => {
        currentGroupName = name;
        document.getElementById('groups-list').innerHTML = '<p style="text-align:center; padding:20px;">⏳ Extracting contacts...</p>';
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
            showToast(`Extracted ${extractedContacts.length} contacts!`, "success");
        } catch (e) {
            showToast("Error extracting group.", "error");
        }
    };

    window.downloadExtracted = (type) => {
        if(extractedContacts.length === 0) return;
        let content = "", filename = currentGroupName + "_contacts";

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
        a.href = url; a.download = filename; a.click();
        showToast("File Downloaded successfully!", "success");
    };

    window.shareViaWhatsApp = () => {
        if(extractedContacts.length === 0) return;
        let text = "*Group:* " + currentGroupName + "\n\n";
        extractedContacts.forEach((c, i) => { text += `${i+1}. ${c.name} - +${c.phone}\n`; });
        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
    };

});// 📁 Chat Export (.txt) ఫైల్ నుండి కాంటాక్ట్స్ తీసే ఫంక్షన్
window.handleChatExport = function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        let foundNumbers = new Set();

        // WhatsApp చాట్ ఎక్స్‌పోర్ట్ లో నంబర్లు ఎలా ఉంటాయో గుర్తించే Regex
        // ఉదా: +91 98765 43210 లేదా 9876543210
        const phoneRegex = /(?:\+?91[\-\s]?)?[6-9]\d{9}/g;
        const matches = text.match(phoneRegex);

        if (!matches || matches.length === 0) {
            return showToast("No valid phone numbers found in this chat file.", "error");
        }

        let parsedContacts = [];
        matches.forEach(num => {
            let cleanNum = num.replace(/\D/g, '');
            if (cleanNum.length === 10) cleanNum = '91' + cleanNum;
            if (cleanNum.length === 12) {
                foundNumbers.add(cleanNum);
                // ఫైల్ లో పేరు తీసుకోవడం కష్టం, కాబట్టి Extracted_1, Extracted_2 అని పెడతాం
                parsedContacts.push({ name: `Extracted_${parsedContacts.length + 1}`, phone: cleanNum });
            }
        });

        if (parsedContacts.length > 0) {
            // డూప్లికేట్స్ తీసేయడం
            const unique = [];
            const seen = new Set();
            parsedContacts.forEach(c => {
                if (!seen.has(c.phone)) { seen.add(c.phone); unique.push(c); }
            });

            extractedContacts = unique;
            
            document.getElementById('selected-group-name').innerText = "Imported from File";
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
            showToast(`Extracted ${extractedContacts.length} unique numbers from file!`, "success");
        }
    };
    reader.readAsText(file);
};