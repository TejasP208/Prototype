// ASHA Interface - WhatsApp Web Clone (Figma Design)

let currentLanguage = 'en';
let isDarkMode = true;

document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
});

function setupEventListeners() {
    
    // Theme toggle
    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
    
    // Search panel
    document.getElementById('search-toggle').addEventListener('click', () => {
        document.getElementById('search-panel').classList.toggle('open');
    });
    document.getElementById('search-close').addEventListener('click', () => {
        document.getElementById('search-panel').classList.remove('open');
    });

    // Image upload
    const imageInput = document.getElementById('image-input');
    imageInput.addEventListener('change', handleImageUpload);

    // Message input - toggle mic/send icon
    const msgInput = document.getElementById('message-input');
    msgInput.addEventListener('input', updateSendButton);
    msgInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && msgInput.value.trim() !== '') {
            sendTextMessage(msgInput.value.trim());
            msgInput.value = '';
            updateSendButton();
        }
    });

    // Send/Mic button
    document.getElementById('mic-send-btn').addEventListener('click', () => {
        const msgInput = document.getElementById('message-input');
        if (msgInput.value.trim() !== '') {
            sendTextMessage(msgInput.value.trim());
            msgInput.value = '';
            updateSendButton();
        }
    });
}

function toggleTheme() {
    isDarkMode = !isDarkMode;
    document.body.className = isDarkMode ? 'dark' : 'light';
}

function updateSendButton() {
    const msgInput = document.getElementById('message-input');
    const btn = document.getElementById('mic-send-btn');
    const micIcon = btn.querySelector('.mic-icon');
    const sendIcon = btn.querySelector('.send-icon');
    
    if (msgInput.value.trim() !== '') {
        micIcon.style.display = 'none';
        sendIcon.style.display = 'block';
        btn.classList.add('active');
    } else {
        micIcon.style.display = 'block';
        sendIcon.style.display = 'none';
        btn.classList.remove('active');
    }
}

function sendTextMessage(text) {
    addSentMessage(escapeHtml(text));
    
    // Send to backend via /chat endpoint
    fetchChatResponse(text);
}

async function fetchChatResponse(message) {
    // Show typing indicator
    const typingId = addTypingIndicator();
    
    try {
        const response = await fetch('/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: message,
                language: currentLanguage,
                user_name: document.getElementById('asha-worker').value || 'ASHA Worker'
            })
        });
        
        // Remove typing indicator
        removeTypingIndicator(typingId);
        
        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }
        
        const result = await response.json();
        
        if (result.success || result.response) {
            const responseText = result.response || 'No response received.';
            addReceivedMessage(responseText);
        } else {
            addErrorMessage(result.error || 'Unknown error occurred');
        }
    } catch (error) {
        removeTypingIndicator(typingId);
        console.error('Chat error:', error);
        addErrorMessage(`Could not reach the server: ${error.message}`);
    }
}

function addTypingIndicator() {
    const container = document.getElementById('messages-container');
    const id = 'typing-' + Date.now();
    const html = `
        <div class="wa-msg wa-msg-received" id="${id}">
            <div class="wa-msg-bubble">
                <div class="wa-msg-text" style="font-style: italic; color: var(--text-secondary);">
                    ⏳ Thinking...
                </div>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', html);
    scrollToBottom();
    return id;
}

function removeTypingIndicator(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function setLanguage(lang) {
    currentLanguage = lang;
    
    // Update active button
    document.querySelectorAll('.wa-lang-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.getElementById(`lang-${lang}`).classList.add('active');
    
    console.log(`Language switched to: ${lang}`);
}

async function handleImageUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // Validate file type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!validTypes.includes(file.type)) {
        addErrorMessage('Please upload a valid image file (JPG, JPEG, PNG)');
        return;
    }
    
    // Validate file size (16MB max)
    if (file.size > 16 * 1024 * 1024) {
        addErrorMessage('File size too large. Maximum 16MB allowed.');
        return;
    }
    
    // Show image preview in chat
    const reader = new FileReader();
    reader.onload = (e) => {
        addSentMessage(`<img src="${e.target.result}" class="image-preview" alt="Ultrasound">`);
    };
    reader.readAsDataURL(file);
    
    // Show analyzing message
    addReceivedMessage('⏳ Analyzing the ultrasound scan...\nPlease wait 10-15 seconds.');
    
    // Show loading
    showLoading();
    
    // Prepare form data
    const formData = new FormData();
    formData.append('image', file);
    formData.append('language', currentLanguage);
    formData.append('asha_worker', document.getElementById('asha-worker').value || 'ASHA-DEMO');
    formData.append('phone', document.getElementById('phone').value || '+91XXXXXXXXXX');
    
    try {
        // Send to server
        const response = await fetch('/process', {
            method: 'POST',
            body: formData
        });
        
        console.log('Response status:', response.status);
        
        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }
        
        const result = await response.json();
        console.log('Result:', result);
        
        // Hide loading
        hideLoading();
        
        // Check if we got a successful analysis
        if (result.success) {
            console.log('Analysis successful');
            displayResult(result);
        } else if (result.status === 'manual_input_required') {
            console.log('Manual input required');
            addReceivedMessage(`Could not extract all measurements from image.\n\nPlease enter the ultrasound measurements to calculate baby weight.`);
            setTimeout(() => showMeasurementForm(result.image_path || filepath, result.extracted || {}), 500);
        } else if (result.error) {
            console.log('Error:', result.error);
            addErrorMessage(result.error || 'Analysis failed');
        } else {
            console.log('Unknown response format:', result);
            addErrorMessage('Could not analyze image. Please check and try again.');
        }
        
    } catch (error) {
        hideLoading();
        console.error('Error processing image:', error);
        addErrorMessage(`Error: ${error.message}`);
    }
    
    // Reset input
    event.target.value = '';
}

function displayResult(result) {
    const container = document.getElementById('messages-container');
    
    // Build response HTML
    let html = '<div class="wa-msg wa-msg-received"><div class="wa-msg-bubble"><div class="wa-msg-text">';
    
    // OCR confidence
    if (result.ocr_confidence !== undefined) {
        html += `<span style="font-size: 12px; color: var(--text-secondary);">OCR Confidence: ${(result.ocr_confidence * 100).toFixed(0)}%</span>\n\n`;
    }

    // Main header
    html += '✅ Analysis Complete!\n\n';
    
    // Measurements
    if (result.measurements && Object.keys(result.measurements).length > 0) {
        html += '</div>'; // close wa-msg-text temporarily
        html += '<div class="measurements"><table>';
        const m = result.measurements;
        if (m.GA_weeks) html += `<tr><td>Gestational Age:</td><td>${m.GA_weeks}w ${m.GA_days || 0}d</td></tr>`;
        if (m.HC) html += `<tr><td>Head Circumference (HC):</td><td>${m.HC} mm</td></tr>`;
        if (m.AC) html += `<tr><td>Abdominal Circumference (AC):</td><td>${m.AC} mm</td></tr>`;
        if (m.FL) html += `<tr><td>Femur Length (FL):</td><td>${m.FL} mm</td></tr>`;
        if (m.EFW) html += `<tr><td>Estimated Fetal Weight (EFW):</td><td>${m.EFW} g</td></tr>`;
        if (m.AFI) html += `<tr><td>Amniotic Fluid Index (AFI):</td><td>${m.AFI} cm</td></tr>`;
        html += '</table></div>';
        html += '<div class="wa-msg-text">'; // reopen wa-msg-text
    }
    
    // Risk badges
    if (result.risks && result.risks.length > 0) {
        html += '</div>'; // close wa-msg-text
        html += '<div class="risk-badges">';
        result.risks.forEach(risk => {
            html += `<span class="risk-badge ${risk.severity}">${risk.type}</span>`;
        });
        html += '</div>';
        html += '<div class="wa-msg-text">'; // reopen
    }
    
    // Response text (formatted)
    if (result.response_text) {
        html += `\n${escapeHtml(result.response_text)}`;
    }

    html += '</div>'; // close wa-msg-text
    
    // Audio player
    if (result.audio_url) {
        html += `
            <div class="audio-player">
                <span style="font-size: 20px;">🔊</span>
                <audio controls>
                    <source src="${result.audio_url}" type="audio/mpeg">
                    Your browser does not support audio playback.
                </audio>
            </div>
        `;
    }
    
    html += `<div class="wa-msg-time">${getCurrentTime()}</div>`;
    html += '</div></div>'; // close bubble and msg
    
    // Add to chat
    container.insertAdjacentHTML('beforeend', html);
    scrollToBottom();
}

function showMeasurementForm(imagePath, extracted) {
    const container = document.getElementById('messages-container');
    const formHtml = `
        <div class="wa-msg wa-msg-received">
            <div class="wa-msg-bubble">
                <div class="wa-msg-text">
                    <form id="measurement-form" style="display: flex; flex-direction: column; gap: 8px;">
                        <div style="font-weight: bold; margin-bottom: 8px; color: #25d366;">📋 Enter Ultrasound Measurements</div>
                        
                        <div>
                            <label style="font-size: 12px; color: var(--text-secondary);">Gestational Age (weeks) *</label>
                            <input type="number" id="form-ga" name="GA" placeholder="e.g., 36" min="14" max="42" step="0.1" required style="width: 100%; padding: 6px; border: 1px solid var(--text-tertiary); border-radius: 4px;">
                        </div>
                        
                        <div>
                            <label style="font-size: 12px; color: var(--text-secondary);">BPD (mm)</label>
                            <input type="number" id="form-bpd" name="BPD" placeholder="e.g., 9.2" step="0.1" style="width: 100%; padding: 6px; border: 1px solid var(--text-tertiary); border-radius: 4px;">
                        </div>
                        
                        <div>
                            <label style="font-size: 12px; color: var(--text-secondary);">HC (mm)</label>
                            <input type="number" id="form-hc" name="HC" placeholder="e.g., 32.5" step="0.1" style="width: 100%; padding: 6px; border: 1px solid var(--text-tertiary); border-radius: 4px;">
                        </div>
                        
                        <div>
                            <label style="font-size: 12px; color: var(--text-secondary);">AC (mm)</label>
                            <input type="number" id="form-ac" name="AC" placeholder="e.g., 30.1" step="0.1" style="width: 100%; padding: 6px; border: 1px solid var(--text-tertiary); border-radius: 4px;">
                        </div>
                        
                        <div>
                            <label style="font-size: 12px; color: var(--text-secondary);">FL (mm)</label>
                            <input type="number" id="form-fl" name="FL" placeholder="e.g., 7.0" step="0.1" style="width: 100%; padding: 6px; border: 1px solid var(--text-tertiary); border-radius: 4px;">
                        </div>
                        
                        <button type="submit" style="padding: 8px 12px; background-color: #25d366; color: white; border: none; border-radius: 20px; cursor: pointer; font-weight: bold; margin-top: 8px;">📊 Calculate Baby Weight</button>
                        <small style="color: var(--text-secondary); text-align: center;">* Gestational age is required. Other measurements are optional.</small>
                    </form>
                </div>
                <div class="wa-msg-time">${getCurrentTime()}</div>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', formHtml);
    scrollToBottom();
    
    // Attach form submit handler
    const form = document.getElementById('measurement-form');
    form.addEventListener('submit', submitMeasurements);
}

async function submitMeasurements(event) {
    event.preventDefault();
    
    const form = event.target;
    const ga = form.querySelector('[name="GA"]').value;
    
    if (!ga || isNaN(ga) || ga < 14 || ga > 42) {
        addErrorMessage('Please enter a valid gestational age (14-42 weeks)');
        return;
    }
    
    // Show user input
    const bpd = form.querySelector('[name="BPD"]').value;
    const hc = form.querySelector('[name="HC"]').value;
    const ac = form.querySelector('[name="AC"]').value;
    const fl = form.querySelector('[name="FL"]').value;
    
    let inputStr = `GA: ${ga}w`;
    if (bpd) inputStr += `, BPD: ${bpd}mm`;
    if (hc) inputStr += `, HC: ${hc}mm`;
    if (ac) inputStr += `, AC: ${ac}mm`;
    if (fl) inputStr += `, FL: ${fl}mm`;
    addSentMessage(inputStr);
    
    // Show processing message
    addReceivedMessage('⏳ Calculating baby weight...');
    showLoading();
    
    // Prepare form data
    const formData = new FormData();
    formData.append('GA', ga);
    if (bpd) formData.append('BPD', bpd);
    if (hc) formData.append('HC', hc);
    if (ac) formData.append('AC', ac);
    if (fl) formData.append('FL', fl);
    formData.append('asha_worker', document.getElementById('asha-worker').value || 'ASHA-DEMO');
    formData.append('language', currentLanguage);
    
    try {
        // Send directly to backend API
        const response = await fetch('http://localhost:5000/api/predict', {
            method: 'POST',
            body: formData
        });
        
        hideLoading();
        
        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }
        
        const result = await response.json();
        
        if (result.status === 'success') {
            // Transform response format for displayResult
            const displayFormat = {
                measurements: {
                    GA_weeks: Math.floor(ga),
                    GA_days: Math.round((ga - Math.floor(ga)) * 7),
                    HC: hc || 'estimated',
                    AC: ac || 'estimated',
                    FL: fl || 'estimated',
                    BPD: bpd || 'estimated',
                    EFW: Math.round((result.prediction.weight_kg || 0) * 1000)
                },
                response_text: result.asha_message || '',
                prediction: result.prediction || {}
            };
            
            if (result.risk_assessment) {
                displayFormat.risks = [{
                    type: result.risk_assessment.category,
                    severity: result.risk_assessment.category.toLowerCase()
                }];
            }
            
            displayResult(displayFormat);
        } else {
            addErrorMessage(result.error || 'Could not calculate baby weight');
        }
    } catch (error) {
        hideLoading();
        console.error('Error submitting measurements:', error);
        addErrorMessage(`Error: ${error.message}`);
    }
}

function addSentMessage(html) {
    const container = document.getElementById('messages-container');
    const messageHtml = `
        <div class="wa-msg wa-msg-sent">
            <div class="wa-msg-bubble">
                <div class="wa-msg-text">${html}</div>
                <div class="wa-msg-time">${getCurrentTime()}</div>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', messageHtml);
    scrollToBottom();
}

function addReceivedMessage(text) {
    const container = document.getElementById('messages-container');
    const messageHtml = `
        <div class="wa-msg wa-msg-received">
            <div class="wa-msg-bubble">
                <div class="wa-msg-text">${escapeHtml(text)}</div>
                <div class="wa-msg-time">${getCurrentTime()}</div>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', messageHtml);
    scrollToBottom();
}

function addErrorMessage(text) {
    const container = document.getElementById('messages-container');
    const messageHtml = `
        <div class="wa-msg wa-msg-received">
            <div class="wa-msg-bubble" style="border-left: 3px solid #e74c3c;">
                <div class="wa-msg-text">⚠️ Error\n\n${escapeHtml(text)}</div>
                <div class="wa-msg-time">${getCurrentTime()}</div>
            </div>
        </div>
    `;
    container.insertAdjacentHTML('beforeend', messageHtml);
    scrollToBottom();
}

function showLoading() {
    document.getElementById('loading-overlay').style.display = 'flex';
}

function hideLoading() {
    document.getElementById('loading-overlay').style.display = 'none';
}

function scrollToBottom() {
    const chatArea = document.getElementById('chat-area');
    chatArea.scrollTop = chatArea.scrollHeight;
}

function getCurrentTime() {
    const now = new Date();
    return now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
