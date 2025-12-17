console.log("LingoCap Overlay Loaded");

class SubtitleOverlay {
    constructor() {
        this.container = null;
        this.shadowRoot = null;
        this.displayElement = null;
        this.init();
    }

    init() {
        // Create Host
        const host = document.createElement('div');
        host.id = 'lingocap-overlay-host';
        host.style.position = 'fixed'; // Changed from absolute to fixed to stay in viewport
        host.style.top = '0';
        host.style.left = '0';
        host.style.width = '100vw'; // Viewport width
        host.style.height = '100vh'; // Viewport height
        host.style.pointerEvents = 'none';
        host.style.zIndex = '2147483647'; // Max z-index

        document.body.appendChild(host);

        // Shadow DOM
        this.shadowRoot = host.attachShadow({ mode: 'open' });

        // Styles
        const style = document.createElement('style');
        style.textContent = `
            .subtitle-container {
                position: fixed;
                bottom: 10%;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.7);
                color: white;
                padding: 10px 20px;
                border-radius: 8px;
                font-size: 24px;
                font-family: sans-serif;
                pointer-events: auto;
                cursor: pointer;
                max-width: 80%;
                text-align: center;
                transition: opacity 0.2s;
            }
            .word {
                padding: 0 2px;
                transition: color 0.2s;
            }
            .word:hover {
                color: #4da6ff;
                text-decoration: underline;
            }
            .hidden {
                opacity: 0;
                pointer-events: none;
            }
        `;
        this.shadowRoot.appendChild(style);

        // Content
        this.displayElement = document.createElement('div');
        this.displayElement.className = 'subtitle-container hidden';
        this.shadowRoot.appendChild(this.displayElement);

        // Listeners
        window.addEventListener('LINGOCAP_SUBTITLE', (e) => {
            this.updateText(e.detail.text);
        });

        // Show "LingoCap Ready" briefly
        this.showToast('LingoCap Active');

        // Auto-Pause Listeners
        this.displayElement.addEventListener('mouseenter', () => {
            this.isLockedPaused = false; // Reset lock on re-entry
            window.dispatchEvent(new CustomEvent('LINGOCAP_REQ_PAUSE'));
        });
        this.displayElement.addEventListener('mouseleave', () => {
            if (!this.isLockedPaused) {
                window.dispatchEvent(new CustomEvent('LINGOCAP_REQ_PLAY'));
            }
        });

        // Dragging Listeners
        this.displayElement.addEventListener('mousedown', (e) => this.startDrag(e));
        window.addEventListener('mousemove', (e) => this.onDrag(e));
        window.addEventListener('mouseup', () => this.stopDrag());

        // Settings Listener
        this.loadSettings();
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'sync') {
                this.loadSettings();
            }
        });

        // Live Preview Listener
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            if (request.type === 'UPDATE_STYLE') {
                this.updateStyles(request.textSize, request.fontFamily);
            }
        });
    }

    showToast(msg) {
        this.displayElement.textContent = msg;
        this.displayElement.classList.remove('hidden');
        setTimeout(() => {
            if (this.displayElement.textContent === msg) {
                this.displayElement.classList.add('hidden');
            }
        }, 2000);
    }

    updateText(rawText) {
        if (!rawText.trim()) {
            this.displayElement.classList.add('hidden');
            return;
        }

        this.displayElement.classList.remove('hidden');
        this.displayElement.innerHTML = ''; // Clear

        // Tokenize
        const words = rawText.split(/\s+/);
        words.forEach(word => {
            const span = document.createElement('span');
            span.textContent = word + ' ';
            span.className = 'word';
            span.onclick = (e) => {
                e.stopPropagation();
                this.handleWordClick(word, e);
            };
            this.displayElement.appendChild(span);
        });
    }

    handleWordClick(word, event) {
        const cleanWord = word.replace(/[.,!?;:"'()]/g, '').trim();
        if (!cleanWord) return;

        // Pause video immediately and lock it
        this.isLockedPaused = true;
        window.dispatchEvent(new CustomEvent('LINGOCAP_REQ_PAUSE'));

        // Directly open dictionary in new tab
        chrome.runtime.sendMessage({
            type: 'OPEN_DICTIONARY',
            word: cleanWord
        });
    }

    showTooltip(word, targetElement, initialText) {
        // Remove existing
        const existing = this.shadowRoot.querySelector('.lingocap-tooltip');
        if (existing) existing.remove();

        const tooltip = document.createElement('div');
        tooltip.className = 'lingocap-tooltip';
        Object.assign(tooltip.style, {
            position: 'fixed',
            backgroundColor: '#ffffff',
            color: '#333',
            padding: '12px',
            borderRadius: '8px',
            minWidth: '200px',
            maxWidth: '300px',
            boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
            zIndex: '1000000',
            fontFamily: 'sans-serif',
            fontSize: '14px',
            lineHeight: '1.4',
            pointerEvents: 'auto' // Crucial: Re-enable pointer events for the tooltip
        });

        // Initial content
        tooltip.innerHTML = `<strong>${word}</strong><br><span style="color:#666">${initialText || '...'}</span>`;

        this.shadowRoot.appendChild(tooltip);
        this.currentTooltip = tooltip;

        // Positioning
        const rect = targetElement.getBoundingClientRect();
        // Temporarily set visibility to calculate height correctly
        tooltip.style.visibility = 'hidden';
        tooltip.style.display = 'block';
        const tooltipHeight = tooltip.offsetHeight;
        tooltip.style.visibility = 'visible';

        let topPosition = (rect.top - tooltipHeight - 10); // Default above
        let leftPosition = Math.max(10, rect.left);

        // Adjust if offscreen (simple check)
        if (topPosition < 10) { // If tooltip goes above the top of the screen
            topPosition = (rect.bottom + 10); // Flip to below
        }

        tooltip.style.top = topPosition + 'px';
        tooltip.style.left = leftPosition + 'px';
    }

    updateTooltip(data) {
        if (!this.currentTooltip) return;

        // Clear previous content but keep structure logic if needed, 
        // essentially re-building the inner content.
        this.currentTooltip.innerHTML = '';

        if (data.error) {
            this.currentTooltip.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
                    <span style="color:red">Definition not found.</span>
                    <button id="lingocap-close" style="border:none;background:none;cursor:pointer;font-size:16px;">✕</button>
                </div>`;
            this.attachCloseHandler();
            return;
        }

        // Header Container
        const header = document.createElement('div');
        Object.assign(header.style, {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #eee',
            paddingBottom: '5px',
            marginBottom: '5px',
            fontWeight: 'bold',
            fontSize: '1.1em'
        });

        // Word & Phonetic
        const wordSpan = document.createElement('div');
        wordSpan.innerHTML = `${data.word} <span style="font-weight:normal;color:#666;font-size:0.9em">[${data.phonetic || ''}]</span>`;

        // External Dictionary Link Button
        const dictBtn = document.createElement('button');
        dictBtn.textContent = '📖';
        dictBtn.title = 'Open in Dictionary (Listen & Define)';
        Object.assign(dictBtn.style, {
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            marginLeft: '8px',
            fontSize: '1.1em'
        });
        dictBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault(); // Extra safety

            // Delegate tab opening to background script to avoid popup blockers and ensure reliability
            chrome.runtime.sendMessage({
                type: 'OPEN_DICTIONARY',
                word: data.word
            });
        });
        wordSpan.appendChild(dictBtn);

        // Close Button
        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        Object.assign(closeBtn.style, {
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            fontSize: '14px',
            color: '#999',
            marginLeft: '10px'
        });
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.currentTooltip.remove();
            this.currentTooltip = null;
        });

        // Details
        const details = document.createElement('div');
        details.innerHTML = `
            <div style="font-style:italic; color:#555; margin-bottom:4px;">${data.partOfSpeech || ''}</div>
            <div>${data.definition}</div>
        `;

        this.currentTooltip.appendChild(header);
        this.currentTooltip.appendChild(details);
    }

    attachCloseHandler() {
        const btn = this.currentTooltip.querySelector('#lingocap-close');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent video click propagation here too
                this.currentTooltip.remove();
                this.currentTooltip = null;
            });
        }
    }

    loadSettings() {
        chrome.storage.sync.get(['textSize', 'fontFamily'], (result) => {
            this.updateStyles(result.textSize || '24', result.fontFamily || 'Arial, sans-serif');
        });
    }

    updateStyles(size, font) {
        if (!this.displayElement) return;

        // Apply Font Size
        this.displayElement.style.fontSize = `${size}px`;

        // Apply Font Family
        // Clean font string to get family name for Google Fonts URL if needed
        let fontFamily = font;
        if (font.includes("'")) {
            // Extract from quotes, e.g. "'Roboto', sans-serif" -> "Roboto"
            const match = font.match(/'([^']+)'/);
            if (match) {
                const familyName = match[1];
                this.loadGoogleFont(familyName);
            }
        }
        this.displayElement.style.fontFamily = font;
    }

    loadGoogleFont(fontName) {
        const id = `lingocap-font-${fontName.replace(/\s+/g, '-')}`;
        if (this.shadowRoot.getElementById(id)) return; // Already loaded

        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${fontName.replace(/\s+/g, '+')}&display=swap`;
        this.shadowRoot.appendChild(link);
    }

    startDrag(e) {
        // Only drag if not clicking a word (though words cover most of it, padding allows drag)
        // Actually, we want to allow dragging even if clicking word? No, clicking word triggers dictionary.
        // Let's rely on the fact that click fires on mouseup. 
        // We'll proceed with drag. If it's a drag, we should probably prevent the click?
        // Simple implementation first.
        if (e.target.tagName === 'SPAN') {
            // It's a word. Let's allow dragging from words too, but maybe distinguishing click vs drag is hard without logic.
            // For now, assume dragging from container padding.
        }

        this.isDragging = true;

        // Get mouse position relative to element
        const rect = this.displayElement.getBoundingClientRect();
        this.dragOffset = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };

        this.displayElement.style.cursor = 'grabbing';
    }

    onDrag(e) {
        if (!this.isDragging) return;
        e.preventDefault(); // Stop selection

        const x = e.clientX - this.dragOffset.x;
        const y = e.clientY - this.dragOffset.y;

        // Update position
        this.displayElement.style.left = `${x}px`;
        this.displayElement.style.top = `${y}px`;
        this.displayElement.style.bottom = 'auto'; // Clear bottom from CSS
        this.displayElement.style.transform = 'none'; // Clear center transform
    }

    stopDrag() {
        if (this.isDragging) {
            this.isDragging = false;
            this.displayElement.style.cursor = 'pointer';
        }
    }
}

new SubtitleOverlay();
