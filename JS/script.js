const ws = new WebSocket('ws://localhost:8765');
let currentChatId = null;
let chats = JSON.parse(localStorage.getItem('chats')) || {};
let currentMessages = [];
let mediaRecorder;
let audioChunks = [];
let isRecording = false;
let pendingAudioUrl = null;  // Store audio URL temporarily for attachment to message

/* Build visualizer */
const visualizer = document.getElementById("voice-visualizer");
for (let i = 0; i < 5; i++) {
    const bar = document.createElement("span");
    visualizer.appendChild(bar);
}

/* WEBSOCKET */
ws.onmessage = function(event) {
    const data = JSON.parse(event.data);

    if (data.type === 'response') {
        addMessage('ai', data.content);
        saveCurrentChat();

    } else if (data.type === 'transcription') {
        // Pass pending audio to the message
        addMessage('user', data.content, pendingAudioUrl);
        pendingAudioUrl = null;  // Clear after use
        ws.send(JSON.stringify({ type: 'text', content: data.content, language: getSelectedLanguage() }));

    } 
    
    /* 🔊 AI AUDIO RESPONSE HANDLING */
    else if (data.type === 'audio_response') {
        const audioContainer = document.getElementById("audio-container");
        const audioPlayer = document.getElementById("audio-preview");

        audioContainer.style.display = "block";
        audioPlayer.src = `data:audio/mp3;base64,${data.content}`;
        audioPlayer.load();
        audioPlayer.play();
    }

    else if (data.type === 'error') {
        addMessage('ai', 'Error: ' + data.content);
    }
};

/* CHAT UI */
function addMessage(sender, content, audioUrl = null) {
    const chatArea = document.getElementById('chat-area');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}`;

    // If audio is provided, add the player above the text
    if (audioUrl) {
        const audioPlayer = document.createElement('audio');
        audioPlayer.src = audioUrl;
        audioPlayer.controls = true;
        audioPlayer.style.width = '100%';
        audioPlayer.style.marginBottom = '10px';
        messageDiv.appendChild(audioPlayer);

        // Hide the global audio-container since it's now in the message
        document.getElementById("audio-container").style.display = "none";
    }

    // Add the text content
    const textDiv = document.createElement('div');
    textDiv.textContent = content;
    messageDiv.appendChild(textDiv);

    chatArea.appendChild(messageDiv);
    chatArea.scrollTop = chatArea.scrollHeight;
    currentMessages.push({ sender, content, audioUrl });
}

function sendMessage() {
    const prompt = document.getElementById('prompt').value;
    if (prompt.trim()) {
        // Attach any pending audio to this message
        addMessage('user', prompt, pendingAudioUrl);
        pendingAudioUrl = null;  // Clear after use
        ws.send(JSON.stringify({ type: 'text', content: prompt, language: getSelectedLanguage() }));
        document.getElementById('prompt').value = '';
        saveCurrentChat();
    }
}

function handleKeyPress(event) {
    if (event.key === 'Enter') sendMessage();
}

/* RECORDING */
async function startRecording() {
    if (isRecording) return;

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);

        audioChunks = [];
        isRecording = true;

        updateAudioButton(true);
        visualizer.style.display = "flex";

        mediaRecorder.ondataavailable = event => audioChunks.push(event.data);

        mediaRecorder.onstop = async () => {
            isRecording = false;

            updateAudioButton(false);
            visualizer.style.display = "none";

            const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
            const audioUrl = URL.createObjectURL(audioBlob);

            // Temporarily show above input for immediate playback
            const audioContainer = document.getElementById("audio-container");
            const audioPlayer = document.getElementById("audio-preview");
            audioContainer.style.display = "block";
            audioPlayer.src = audioUrl;
            audioPlayer.load();
            audioPlayer.play();

            // Store for message attachment
            pendingAudioUrl = audioUrl;

            const reader = new FileReader();
            reader.onload = () => {
                const base64Audio = reader.result.split(',')[1];
                ws.send(JSON.stringify({ type: 'audio', content: base64Audio, language: getSelectedLanguage() }));
            };
            reader.readAsDataURL(audioBlob);
        };

        mediaRecorder.start();
        setTimeout(() => mediaRecorder.stop(), 5000);

    } catch (err) {
        alert('Microphone permission denied: ' + err.message);
        isRecording = false;
        updateAudioButton(false);
        visualizer.style.display = "none";
    }
}

function updateAudioButton(recording) {
    const btn = document.getElementById('audio-btn');

    if (recording) {
        btn.textContent = '🔴';
        btn.classList.add('recording');
    } else {
        btn.textContent = '🎤';
        btn.classList.remove('recording');
    }
}

/* CHAT HISTORY */
function newChat() {
    currentChatId = Date.now().toString();
    currentMessages = [];
    document.getElementById('chat-area').innerHTML = '';
    updateHistory();
}

function loadChat(chatId) {
    currentChatId = chatId;
    currentMessages = chats[chatId] || [];
    document.getElementById('chat-area').innerHTML = '';
    currentMessages.forEach(msg => addMessage(msg.sender, msg.content, msg.audioUrl));
}

function saveCurrentChat() {
    if (currentChatId) {
        chats[currentChatId] = currentMessages;
        localStorage.setItem('chats', JSON.stringify(chats));
        updateHistory();
    }
}

function updateHistory() {
    const historyList = document.getElementById('chat-history');
    historyList.innerHTML = '';

    Object.keys(chats).forEach(id => {
        const li = document.createElement('li');
        li.textContent = `Chat ${id}`;
        li.onclick = () => loadChat(id);
        historyList.appendChild(li);
    });
}