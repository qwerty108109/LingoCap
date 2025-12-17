document.addEventListener('DOMContentLoaded', () => {
    const dictionarySelect = document.getElementById('dictionarySelect');
    const textSizeInput = document.getElementById('textSize');
    const fontSelect = document.getElementById('fontSelect');
    const saveBtn = document.getElementById('saveBtn');
    const restoreBtn = document.getElementById('restoreBtn');
    const statusMessage = document.getElementById('statusMessage');

    // Defaults
    const DEFAULTS = {
        preferredDictionary: 'google',
        textSize: '24',
        fontFamily: 'Arial, sans-serif'
    };

    // Load saved settings
    chrome.storage.sync.get(['preferredDictionary', 'textSize', 'fontFamily'], (result) => {
        dictionarySelect.value = result.preferredDictionary || DEFAULTS.preferredDictionary;

        if (result.textSize) {
            textSizeInput.value = result.textSize;
            textSizeInput.nextElementSibling.value = result.textSize;
        }

        if (result.fontFamily) {
            fontSelect.value = result.fontFamily;
        }
    });

    // Live Preview Logic
    const sendPreview = () => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    type: 'UPDATE_STYLE',
                    textSize: textSizeInput.value,
                    fontFamily: fontSelect.value
                });
            }
        });
    };

    textSizeInput.addEventListener('input', () => {
        textSizeInput.nextElementSibling.value = textSizeInput.value;
        sendPreview();
    });

    fontSelect.addEventListener('change', sendPreview);

    saveBtn.addEventListener('click', () => {
        const settings = {
            preferredDictionary: dictionarySelect.value,
            textSize: textSizeInput.value,
            fontFamily: fontSelect.value
        };

        chrome.storage.sync.set(settings, () => {
            // Update status
            statusMessage.textContent = 'Settings saved!';
            statusMessage.style.color = '#27ae60';

            setTimeout(() => {
                statusMessage.textContent = '';
            }, 2000);
        });
    });

    restoreBtn.addEventListener('click', () => {
        // Reset UI
        dictionarySelect.value = DEFAULTS.preferredDictionary;
        textSizeInput.value = DEFAULTS.textSize;
        textSizeInput.nextElementSibling.value = DEFAULTS.textSize;
        fontSelect.value = DEFAULTS.fontFamily;

        // Save Defaults
        chrome.storage.sync.set(DEFAULTS, () => {
            statusMessage.textContent = 'Restored defaults!';
            statusMessage.style.color = '#e67e22';

            // Also update preview
            sendPreview();

            setTimeout(() => {
                statusMessage.textContent = '';
            }, 2000);
        });
    });
});
