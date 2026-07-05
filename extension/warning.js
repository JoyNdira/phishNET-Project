// warning.js
// Handles warning page interactions

// Get the URL from storage
chrome.storage.local.get(['warningURL'], function(result) {
    const warningUrl = result.warningURL || 'Unknown URL';
    document.getElementById('warningUrl').textContent = warningUrl;
});

// Go Back button
document.getElementById('goBackBtn').addEventListener('click', function() {
    console.log('User chose to go back');
    
    // Get the current tab
    chrome.tabs.getCurrent(function(tab) {
        if (tab && tab.id) {
            // Try to go back in history
            chrome.tabs.goBack(tab.id, function() {
                // Check for errors
                if (chrome.runtime.lastError) {
                    console.log('Could not go back, closing tab instead');
                    // If goBack fails, just close the tab
                    chrome.tabs.remove(tab.id);
                }
            });
        } else {
            // If no tab found, try to close the current window
            window.close();
        }
    });
});

// Proceed Anyway button
document.getElementById('proceedBtn').addEventListener('click', function() {
    console.log('User chose to proceed anyway');
    
    chrome.storage.local.get(['warningURL'], function(result) {
        const url = result.warningURL;
        if (url) {
            // Get the current tab
            chrome.tabs.getCurrent(function(tab) {
                if (tab && tab.id) {
                    // Update the current tab with the original URL
                    chrome.tabs.update(tab.id, { url: url });
                } else {
                    // If no tab found, open a new tab
                    chrome.tabs.create({ url: url });
                    window.close();
                }
            });
        } else {
            // No URL stored, just close
            window.close();
        }
    });
});

// Keyboard shortcuts
document.addEventListener('keydown', function(event) {
    if (event.key === 'Enter' || event.key === ' ') {
        // Enter or Space goes back (recommended action)
        document.getElementById('goBackBtn').click();
    } else if (event.key === 'Escape') {
        // Escape closes the window
        window.close();
    }
});

console.log('Warning page loaded');
