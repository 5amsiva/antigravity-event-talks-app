// Application State
let allReleaseNotes = [];
let activeCategory = 'all'; // 'all', 'features', 'issues', 'changes'
let searchQuery = '';

// DOM Elements
const searchInput = document.getElementById('search-input');
const btnRefresh = document.getElementById('btn-refresh');
const refreshSpinner = document.getElementById('refresh-spinner');
const btnRetry = document.getElementById('btn-retry');

const statTotalReleases = document.getElementById('stat-total-releases');
const statFeatures = document.getElementById('stat-features');
const statIssues = document.getElementById('stat-issues');
const statOthers = document.getElementById('stat-others');

const activeFiltersBar = document.getElementById('active-filters-bar');
const activeFilterText = document.getElementById('active-filter-text');
const btnClearFilters = document.getElementById('btn-clear-filters');

const loaderView = document.getElementById('loader-view');
const errorView = document.getElementById('error-view');
const errorMessage = document.getElementById('error-message');
const emptyStateView = document.getElementById('empty-state-view');
const timelineContainer = document.getElementById('timeline-container');

// Sidebar Nav Buttons
const navAll = document.getElementById('nav-all');
const navFeatures = document.getElementById('nav-features');
const navIssues = document.getElementById('nav-issues');
const navChanges = document.getElementById('nav-changes');
const feedStatusText = document.getElementById('feed-status-text');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const tweetPreviewTag = document.getElementById('tweet-preview-tag');
const tweetPreviewDate = document.getElementById('tweet-preview-date');
const tweetPreviewText = document.getElementById('tweet-preview-text');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const charWarning = document.getElementById('char-warning');
const btnCloseTweetModal = document.getElementById('btn-close-tweet-modal');
const btnCancelTweet = document.getElementById('btn-cancel-tweet');
const btnPublishTweet = document.getElementById('btn-publish-tweet');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Event Listeners Setup
function setupEventListeners() {
    // Refresh & Retry buttons
    btnRefresh.addEventListener('click', fetchReleaseNotes);
    btnRetry.addEventListener('click', fetchReleaseNotes);
    
    // Sidebar Navigation
    navAll.addEventListener('click', () => setCategory('all'));
    navFeatures.addEventListener('click', () => setCategory('features'));
    navIssues.addEventListener('click', () => setCategory('issues'));
    navChanges.addEventListener('click', () => setCategory('changes'));
    
    // Search input with basic debounce
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchQuery = e.target.value.trim().toLowerCase();
            applyFilters();
        }, 300);
    });
    
    // Clear filters button
    btnClearFilters.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        setCategory('all');
    });
    
    // Tweet Modal actions
    btnCloseTweetModal.addEventListener('click', closeComposer);
    btnCancelTweet.addEventListener('click', closeComposer);
    
    tweetTextarea.addEventListener('input', handleComposerInput);
    
    // Close modal when clicking backdrop
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeComposer();
        }
    });
}

// Fetch notes from Flask backend API
async function fetchReleaseNotes() {
    showState('loading');
    refreshSpinner.classList.add('spin');
    btnRefresh.disabled = true;
    
    try {
        const response = await fetch('/api/release-notes');
        const data = await response.json();
        
        if (data.status === 'success') {
            allReleaseNotes = data.notes;
            
            // Calculate Global Stats
            updateStats(allReleaseNotes);
            
            // Display release notes
            applyFilters();
            feedStatusText.textContent = 'Updated live';
        } else {
            throw new Error(data.message || 'Unknown error occurred.');
        }
    } catch (err) {
        console.error('Fetch error:', err);
        errorMessage.textContent = `Could not load release notes: ${err.message}`;
        showState('error');
        feedStatusText.textContent = 'Connection failed';
    } finally {
        refreshSpinner.classList.remove('spin');
        btnRefresh.disabled = false;
    }
}

// Show/Hide page states
function showState(state) {
    loaderView.style.display = state === 'loading' ? 'flex' : 'none';
    errorView.style.display = state === 'error' ? 'flex' : 'none';
    emptyStateView.style.display = state === 'empty' ? 'flex' : 'none';
    timelineContainer.style.display = state === 'timeline' ? 'flex' : 'none';
}

// Aggregate and display Stats
function updateStats(notes) {
    let featureCount = 0;
    let issueCount = 0;
    let otherCount = 0;
    
    notes.forEach(note => {
        note.updates.forEach(update => {
            const type = update.type.toLowerCase();
            if (type === 'feature') {
                featureCount++;
            } else if (type === 'issue' || type === 'hotfix') {
                issueCount++;
            } else {
                otherCount++;
            }
        });
    });
    
    statTotalReleases.textContent = notes.length;
    statFeatures.textContent = featureCount;
    statIssues.textContent = issueCount;
    statOthers.textContent = otherCount;
}

// Change Active Sidebar Category
function setCategory(category) {
    activeCategory = category;
    
    // Update visual active states
    [navAll, navFeatures, navIssues, navChanges].forEach(btn => btn.classList.remove('active'));
    
    if (category === 'all') navAll.classList.add('active');
    else if (category === 'features') navFeatures.classList.add('active');
    else if (category === 'issues') navIssues.classList.add('active');
    else if (category === 'changes') navChanges.classList.add('active');
    
    applyFilters();
}

// Filter release notes based on active Category and Search Query
function applyFilters() {
    // Show active filters badge ribbon
    const filterTokens = [];
    if (activeCategory !== 'all') {
        filterTokens.push(`Category: ${activeCategory.charAt(0).toUpperCase() + activeCategory.slice(1)}`);
    }
    if (searchQuery) {
        filterTokens.push(`Search: "${searchQuery}"`);
    }
    
    if (filterTokens.length > 0) {
        activeFilterText.textContent = filterTokens.join(' + ');
        activeFiltersBar.style.display = 'flex';
    } else {
        activeFiltersBar.style.display = 'none';
    }
    
    const filteredNotes = [];
    
    allReleaseNotes.forEach(note => {
        // Filter the updates inside this note entry
        const matchingUpdates = note.updates.filter(update => {
            // Check category filter
            const typeLower = update.type.toLowerCase();
            let matchesCategory = true;
            
            if (activeCategory === 'features') {
                matchesCategory = (typeLower === 'feature');
            } else if (activeCategory === 'issues') {
                matchesCategory = (typeLower === 'issue' || typeLower === 'hotfix');
            } else if (activeCategory === 'changes') {
                matchesCategory = (typeLower !== 'feature' && typeLower !== 'issue' && typeLower !== 'hotfix');
            }
            
            if (!matchesCategory) return false;
            
            // Check search filter
            if (searchQuery) {
                const matchesText = update.text.toLowerCase().includes(searchQuery);
                const matchesType = update.type.toLowerCase().includes(searchQuery);
                const matchesDate = note.date.toLowerCase().includes(searchQuery);
                return matchesText || matchesType || matchesDate;
            }
            
            return true;
        });
        
        // Only keep the day's release entry if it has matching updates
        if (matchingUpdates.length > 0) {
            filteredNotes.push({
                ...note,
                updates: matchingUpdates
            });
        }
    });
    
    renderTimeline(filteredNotes);
}

// Render filtered notes to DOM
function renderTimeline(notes) {
    if (notes.length === 0) {
        showState('empty');
        return;
    }
    
    timelineContainer.innerHTML = '';
    
    notes.forEach(note => {
        const releaseGroup = document.createElement('div');
        releaseGroup.className = 'release-group';
        
        // Date dot and header
        const dateDot = document.createElement('div');
        dateDot.className = 'release-date-dot';
        
        const dateHeader = document.createElement('div');
        dateHeader.className = 'release-date-header';
        
        const dateTitle = document.createElement('h3');
        dateTitle.className = 'release-date-title';
        dateTitle.textContent = note.date;
        
        dateHeader.appendChild(dateTitle);
        
        // If a direct alternate link is provided, render external link badge
        if (note.link) {
            const linkAnchor = document.createElement('a');
            linkAnchor.className = 'release-source-link';
            linkAnchor.href = note.link;
            linkAnchor.target = '_blank';
            linkAnchor.title = 'Open official release notes page';
            linkAnchor.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>
                </svg>
            `;
            dateHeader.appendChild(linkAnchor);
        }
        
        // List container
        const updateList = document.createElement('div');
        updateList.className = 'update-list';
        
        note.updates.forEach(update => {
            const card = document.createElement('article');
            card.className = 'update-card';
            
            const cardHeader = document.createElement('div');
            cardHeader.className = 'update-card-header';
            
            // Type badge
            const badge = document.createElement('span');
            const typeClass = getBadgeClass(update.type);
            badge.className = `badge ${typeClass}`;
            badge.textContent = update.type;
            
            // Tweet button
            const tweetBtn = document.createElement('button');
            tweetBtn.className = 'btn-card-action tweet-btn';
            tweetBtn.innerHTML = `
                <svg viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                Tweet
            `;
            
            // Connect tweet button click
            tweetBtn.addEventListener('click', () => openComposer(note.date, note.link, update));
            
            cardHeader.appendChild(badge);
            cardHeader.appendChild(tweetBtn);
            
            // Content body (maintains HTML formatting for tables/code elements)
            const cardBody = document.createElement('div');
            cardBody.className = 'update-body';
            cardBody.innerHTML = update.html;
            
            // Set Target="_blank" for all links in feed content so they open in new tabs
            cardBody.querySelectorAll('a').forEach(anchor => {
                anchor.target = '_blank';
                anchor.rel = 'noopener noreferrer';
            });
            
            card.appendChild(cardHeader);
            card.appendChild(cardBody);
            
            updateList.appendChild(card);
        });
        
        releaseGroup.appendChild(dateDot);
        releaseGroup.appendChild(dateHeader);
        releaseGroup.appendChild(updateList);
        
        timelineContainer.appendChild(releaseGroup);
    });
    
    showState('timeline');
}

// Get Badge color CSS class name based on update type string
function getBadgeClass(type) {
    const t = type.toLowerCase();
    if (t === 'feature') return 'feature';
    if (t === 'issue' || t === 'hotfix') return 'issue';
    if (t === 'change') return 'change';
    if (t === 'deprecation') return 'deprecation';
    return 'change'; // fallback
}

// --- Twitter Composer Modal Logic ---

function openComposer(date, link, update) {
    // Populate Preview Metadata
    tweetPreviewTag.className = `preview-tag ${getBadgeClass(update.type)}`;
    tweetPreviewTag.textContent = update.type;
    tweetPreviewDate.textContent = date;
    tweetPreviewText.textContent = update.text;
    
    // Generate beautiful draft tweet
    const typeLabel = update.type.toUpperCase();
    const updateText = update.text;
    
    // Shorten update text to fit nicely under character limit
    // Total Tweet length constraint is 280.
    // X handles URLs as 23 characters automatically.
    // Static template characters: 
    // "📢 BigQuery Release Notes!\n\n" (28 chars)
    // "🗓️ June 15, 2026\n" (~17 chars)
    // "🛠️ FEATURE: " (~13 chars)
    // "\n\nRead more: " (13 chars)
    // "https://docs.cloud.google.com/... (X links count as 23 chars)"
    // "\n#BigQuery #GoogleCloud #DataWarehouse" (39 chars)
    // Sum = ~133 characters of metadata.
    // Max characters remaining for the update = 280 - 133 = 147 chars.
    
    const charBuffer = 145; 
    let draftSnippet = updateText;
    if (updateText.length > charBuffer) {
        draftSnippet = updateText.slice(0, charBuffer - 3) + '...';
    }
    
    let emoji = '🛠️';
    if (typeLabel.toLowerCase() === 'feature') emoji = '🚀';
    if (typeLabel.toLowerCase() === 'issue') emoji = '⚠️';
    if (typeLabel.toLowerCase() === 'deprecation') emoji = '🛑';
    
    const tweetText = `📢 BigQuery Release Notes!\n\n🗓️ ${date}\n${emoji} ${typeLabel}: ${draftSnippet}\n\nRead more: ${link}\n#BigQuery #GoogleCloud #Data`;
    
    // Initialize Composer textarea
    tweetTextarea.value = tweetText;
    
    // Show Modal
    tweetModal.classList.add('active');
    handleComposerInput(); // calculate length initially
    
    // Bind publish action
    btnPublishTweet.onclick = () => {
        const text = tweetTextarea.value.trim();
        const encodedText = encodeURIComponent(text);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        closeComposer();
    };
}

function closeComposer() {
    tweetModal.classList.remove('active');
}

function handleComposerInput() {
    const text = tweetTextarea.value;
    
    // Calculate character length with Twitter link counting rules.
    // Twitter's web intent handles URLs at exactly 23 characters.
    // We should parse URLs in our text and replace their length with 23 for accurate representation.
    const urlRegex = /https?:\/\/[^\s]+/g;
    let calculatedLength = text.length;
    
    const matches = text.match(urlRegex);
    if (matches) {
        matches.forEach(url => {
            calculatedLength = calculatedLength - url.length + 23;
        });
    }
    
    // Update character limit UI
    charCounter.textContent = `${calculatedLength} / 280`;
    
    if (calculatedLength > 280) {
        charCounter.classList.add('over-limit');
        charCounter.classList.remove('near-limit');
        charWarning.style.display = 'inline';
        btnPublishTweet.classList.add('disabled');
        btnPublishTweet.disabled = true;
    } else {
        charCounter.classList.remove('over-limit');
        charWarning.style.display = 'none';
        btnPublishTweet.classList.remove('disabled');
        btnPublishTweet.disabled = false;
        
        if (calculatedLength > 250) {
            charCounter.classList.add('near-limit');
        } else {
            charCounter.classList.remove('near-limit');
        }
    }
}
