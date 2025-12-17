console.log("LingoCap Extractor Loaded");

class SubtitleExtractor {
    constructor() {
        this.video = null;
        this.activeMethod = null;
        this.observer = null;
        this.init();
    }

    init() {
        // Poll for video player presence
        this.pollInterval = setInterval(() => {
            const video = document.querySelector('video');
            if (video && video !== this.video) {
                this.attach(video);
            }
        }, 2000);
    }

    attach(video) {
        console.log("LingoCap: Video detected", video);
        this.video = video;
        this.setupControlListeners();

        // Determine extraction method
        if (window.location.hostname.includes('youtube.com')) {
            this.activeMethod = 'youtube';
            this.setupYouTubeObserver();
        } else {
            this.activeMethod = 'generic';
            this.setupGenericListeners();
        }
    }

    // --- generic HTML5 <track> handling ---
    setupGenericListeners() {
        // Check existing tracks
        Array.from(this.video.textTracks).forEach(track => {
            if (track.mode === 'showing' || track.mode === 'hidden') {
                this.hookTrack(track);
            }
        });

        // Listen for new tracks
        this.video.textTracks.addEventListener('addtrack', (evt) => {
            this.hookTrack(evt.track);
        });
    }

    hookTrack(track) {
        track.addEventListener('cuechange', () => {
            const activeCues = track.activeCues;
            if (activeCues && activeCues.length > 0) {
                // Get the latest cue text
                const text = Array.from(activeCues).map(c => c.text).join('\n');
                this.broadcastSubtitle(text);
            }
        });
    }

    // --- YouTube DOM Observation ---
    setupYouTubeObserver() {
        console.log("LingoCap: Setting up YouTube observer");
        // Target the main player container or body if not found
        const targetNode = document.getElementById('movie_player') || document.body;

        this.observer = new MutationObserver((mutations) => {
            // Check for captions in standard location
            const segments = targetNode.querySelectorAll('.ytp-caption-segment');
            if (segments.length > 0) {
                // Join text with spaces
                const text = Array.from(segments)
                    .map(s => s.textContent)
                    .join(' ')
                    .replace(/\s+/g, ' ')
                    .trim();

                this.broadcastSubtitle(text);
            } else {
                // If no segments found, we might want to clear the subtitle
                // But only if we previously had them. For now, sending empty string helps clear.
                this.broadcastSubtitle('');
            }
        });

        this.observer.observe(targetNode, {
            childList: true,
            subtree: true,
            characterData: true,
            characterDataOldValue: true
        });

        console.log("LingoCap: YouTube observer attached to", targetNode);
    }

    broadcastSubtitle(text) {
        // Send to Overlay
        if (!text) return;
        // Debounce or check for duplicates could go here

        // Dispatch event for local content scripts (Overlay.js)
        window.dispatchEvent(new CustomEvent('LINGOCAP_SUBTITLE', { detail: { text } }));
    }

    setupControlListeners() {
        window.addEventListener('LINGOCAP_REQ_PAUSE', () => {
            if (this.video && !this.video.paused) {
                this.video.pause();
                this.wasPlayingBeforeHover = true;
            }
        });
        window.addEventListener('LINGOCAP_REQ_PLAY', () => {
            if (this.video && this.wasPlayingBeforeHover) {
                this.video.play();
                this.wasPlayingBeforeHover = false;
            }
        });
    }
}

new SubtitleExtractor();
