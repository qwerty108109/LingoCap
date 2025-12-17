// Background service worker
console.log("LingoCap background service started.");

// Placeholder for dictionary service and message handling
const CACHE = {};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'LOOKUP_WORD') {
        const word = request.word.toLowerCase();

        // 1. Check Cache
        if (CACHE[word]) {
            sendResponse(CACHE[word]);
            return true;
        }

        // 2. Fetch from API
        fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`)
            .then(res => {
                if (!res.ok) throw new Error('Not found');
                return res.json();
            })
            .then(data => {
                // Parse relevant info
                const entry = data[0];
                const result = {
                    word: entry.word,
                    phonetic: entry.phonetic || (entry.phonetics.find(p => p.text)?.text),
                    audio: entry.phonetics.find(p => p.audio)?.audio,
                    definition: entry.meanings[0]?.definitions[0]?.definition,
                    partOfSpeech: entry.meanings[0]?.partOfSpeech
                };

                CACHE[word] = { success: true, data: result };
                sendResponse({ success: true, data: result });
            })
            .catch(err => {
                sendResponse({ success: false, error: 'Definition not found' });
            });

        return true; // Keep channel open for async response
    }

    if (request.type === 'OPEN_DICTIONARY') {
        chrome.storage.sync.get(['preferredDictionary'], (result) => {
            const dict = result.preferredDictionary || 'google';
            let url = '';
            const word = encodeURIComponent(request.word);

            switch (dict) {
                case 'cambridge':
                    url = `https://dictionary.cambridge.org/dictionary/english/${word}`;
                    break;
                case 'oxford':
                    url = `https://www.oxfordlearnersdictionaries.com/definition/english/${word}`;
                    break;
                case 'merriam':
                    url = `https://www.merriam-webster.com/dictionary/${word}`;
                    break;
                case 'dictionary_com':
                    url = `https://www.dictionary.com/browse/${word}`;
                    break;
                case 'collins':
                    url = `https://www.collinsdictionary.com/dictionary/english/${word}`;
                    break;
                case 'google':
                default:
                    url = `https://translate.google.com/?sl=auto&text=${word}&op=translate`;
                    break;
            }

            chrome.tabs.create({ url: url });
        });
        return false;
    }
});
