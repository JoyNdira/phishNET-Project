// background.js
// Phase 6: Chrome Extension Background Service Worker

// Configuration
const BACKEND_URL = 'http://localhost:5000';
const HEALTH_ENDPOINT = '/health';
const PREDICT_ENDPOINT = '/predict';

// State
let isBackendOnline = false;

// Check if backend is running
async function checkBackendHealth() {
    try {
        const response = await fetch(`${BACKEND_URL}${HEALTH_ENDPOINT}`);
        if (response.ok) {
            isBackendOnline = true;
            console.log('Backend is online');
            updateBadge('OK', '#4CAF50');
            return true;
        }
    } catch (error) {
        console.log('Backend is offline:', error);
    }
    isBackendOnline = false;
    updateBadge('OFF', '#FF0000');
    return false;
}

// Update extension badge
function updateBadge(text, color) {
    chrome.action.setBadgeText({ text: text });
    chrome.action.setBadgeBackgroundColor({ color: color });
}

// Check if URL is suspicious (quick client-side check)
function isSuspiciousURL(url) {
    const suspiciousKeywords = [
        'login', 'verify', 'secure', 'update', 'confirm',
        'bank', 'paypal', 'signin', 'account', 'password',
        'reset', 'validate', 'authenticate', 'security', 'alert'
    ];
    
    const urlLower = url.toLowerCase();
    
    // Check for suspicious keywords
    for (const keyword of suspiciousKeywords) {
        if (urlLower.includes(keyword)) {
            return true;
        }
    }
    
    // Check for IP address in URL
    const ipPattern = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/;
    if (ipPattern.test(url)) {
        return true;
    }
    
    // Check for suspicious TLDs
    const suspiciousTLDs = ['.tk', '.ml', '.ga', '.cf', '.gq', '.xyz', '.top', '.club'];
    for (const tld of suspiciousTLDs) {
        if (urlLower.includes(tld)) {
            return true;
        }
    }
    
    return false;
}

// Show warning popup
function showWarning(url) {
    console.log('Showing warning for:', url);
    
    // Store the URL for the warning page
    chrome.storage.local.set({ warningURL: url });
    
    // Open warning page with URL as query parameter
    chrome.tabs.create({
        url: `warning.html?url=${encodeURIComponent(url)}`,
        active: true
    });
}

// Handle navigation events
chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
    // Ignore iframe and subframe navigation
    if (details.frameId !== 0) {
        return;
    }
    
    const url = details.url;
    
    // Skip chrome:// and chrome-extension:// URLs
    if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
        return;
    }
    
    console.log('Navigation detected:', url);
    
    // Check if backend is online
    if (!isBackendOnline) {
        await checkBackendHealth();
    }
    
    // If backend is offline, use client-side detection
    if (!isBackendOnline) {
        console.log('Backend offline, using client-side detection');
        if (isSuspiciousURL(url)) {
            showWarning(url);
        }
        return;
    }
    
    // Quick client-side check first (fast path)
    if (isSuspiciousURL(url)) {
        console.log('URL suspicious, checking with backend...');
        
        try {
            // Send to backend for final decision
            const response = await fetch(`${BACKEND_URL}${PREDICT_ENDPOINT}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ url: url })
            });
            
            if (response.ok) {
                const data = await response.json();
                console.log('Prediction:', data);
                
                // If model says phishing (0) or probability is low
                if (data.prediction === 0 || data.probability < 0.3) {
                    showWarning(url);
                }
            } else {
                console.error('Backend error:', response.status);
                if (isSuspiciousURL(url)) {
                    showWarning(url);
                }
            }
        } catch (error) {
            console.error('Error contacting backend:', error);
            if (isSuspiciousURL(url)) {
                showWarning(url);
            }
        }
    } else {
        console.log('URL appears safe');
    }
});

// Periodic health check (every 30 seconds)
setInterval(checkBackendHealth, 30000);

// Check backend when extension starts
checkBackendHealth();

console.log('PhishNet extension loaded');