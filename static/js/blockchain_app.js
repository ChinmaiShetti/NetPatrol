/**
 * NetPatrol - Main Application Logic
 * Manages map, patrols, and real-time proximity detection
 */

// Global state
let map;
let patrolMarkers = new Map();
let detectionCircles = new Map();
let detectionInterval;
let patrolRoutes = new Map(); // Store routes for each patrol
let routePolylines = new Map(); // Store route polylines
let waypointMarkers = new Map(); // Store waypoint markers
let simulationIntervals = new Map(); // Store simulation intervals
let selectedPatrolForRoute = null; // Currently selected patrol for route setting
let liveTrackingWatchers = new Map(); // Store geolocation watchers

// Initialize application when DOM is loaded
document.addEventListener('DOMContentLoaded', function () {
    initializeMap();
    initializeEventListeners();
    loadExistingData();
    startProximityDetection();
    updateUI();
});

/**
 * Initialize Leaflet map
 */
function initializeMap() {
    // Create map centered on RV College of Engineering, Bangalore
    map = L.map('map').setView([12.9237, 77.4987], 16);

    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);

    console.log('Map initialized');
}

/**
 * Initialize event listeners
 */
function initializeEventListeners() {
    // Add patrol button
    document.getElementById('addPatrolBtn').addEventListener('click', addPatrol);

    // Clear all button
    document.getElementById('clearAllBtn').addEventListener('click', clearAllPatrols);

    // Export data button
    document.getElementById('exportDataBtn').addEventListener('click', exportData);

    // Reset blockchain button
    document.getElementById('resetBlockchainBtn').addEventListener('click', resetBlockchain);

    // Refresh encounters button
    document.getElementById('refreshEncountersBtn').addEventListener('click', refreshEncounters);

    // Validate chain button
    document.getElementById('validateChainBtn').addEventListener('click', validateBlockchain);

    // Enter key on inputs
    document.getElementById('patrolId').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') addPatrol();
    });

    document.getElementById('officerName').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') addPatrol();
    });

    // Route simulation controls
    document.getElementById('clearRouteBtn').addEventListener('click', clearRoute);
    document.getElementById('startSimulationBtn').addEventListener('click', startSimulation);
    document.getElementById('stopSimulationBtn').addEventListener('click', stopSimulation);
    document.getElementById('simulationSpeed').addEventListener('input', updateSpeedLabel);

    // Map click for adding waypoints
    map.on('click', handleMapClick);
}

/**
 * Load existing data from database
 */
function loadExistingData() {
    const patrols = database.getPatrols();

    patrols.forEach(patrol => {
        addPatrolToMap(patrol);
    });

    refreshEncounters();
    refreshBlockchainExplorer();

    console.log(`Loaded ${patrols.length} existing patrols`);
}

/**
 * Add a new patrol
 */
function addPatrol() {
    const patrolIdInput = document.getElementById('patrolId');
    const officerNameInput = document.getElementById('officerName');

    const patrolId = patrolIdInput.value.trim();
    const officerName = officerNameInput.value.trim();

    if (!patrolId || !officerName) {
        showToast('Please enter both Patrol ID and Officer Name', 'warning');
        return;
    }

    // Check if patrol ID already exists
    if (database.getPatrol(patrolId)) {
        showToast('Patrol ID already exists', 'error');
        return;
    }

    // Generate random position near map center
    const center = map.getCenter();
    const offset = 0.01; // ~1km offset
    const lat = center.lat + (Math.random() - 0.5) * offset;
    const lng = center.lng + (Math.random() - 0.5) * offset;

    // Get patrol mode
    const patrolMode = document.getElementById('patrolMode').value;

    const patrol = {
        id: patrolId,
        officer: officerName,
        lat: lat,
        lng: lng,
        mode: patrolMode
    };

    // Add to database
    database.addPatrol(patrol);

    // Add to map
    addPatrolToMap(patrol);

    // If live mode, start GPS tracking
    if (patrolMode === 'live') {
        startLiveTracking(patrolId);
    }

    // Clear inputs
    patrolIdInput.value = '';
    officerNameInput.value = '';

    // Update UI
    updatePatrolList();
    updateStats();

    showToast(`Patrol ${patrolId} added successfully`, 'success');
}

/**
 * Add patrol to map
 */
function addPatrolToMap(patrol) {
    // Create custom icon
    const patrolIcon = L.divIcon({
        className: 'custom-patrol-marker',
        html: `
            <div style="
                background: linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%);
                width: 40px;
                height: 40px;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 3px solid white;
                box-shadow: 0 4px 8px rgba(0,0,0,0.3);
                font-weight: bold;
                color: white;
                font-size: 14px;
            ">
                ${patrol.id.substring(patrol.id.length - 2)}
            </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 20]
    });

    // Create marker
    const marker = L.marker([patrol.lat, patrol.lng], {
        icon: patrolIcon,
        draggable: true
    }).addTo(map);

    // Add popup
    marker.bindPopup(`
        <div class="patrol-popup">
            <h3>${patrol.id}</h3>
            <p><strong>Officer:</strong> ${patrol.officer}</p>
            <p><strong>Location:</strong> ${patrol.lat.toFixed(6)}, ${patrol.lng.toFixed(6)}</p>
        </div>
    `);

    // Handle marker drag
    marker.on('dragend', function (e) {
        const position = e.target.getLatLng();
        database.updatePatrolPosition(patrol.id, position.lat, position.lng);
        patrol.lat = position.lat;
        patrol.lng = position.lng;

        // Update popup
        marker.setPopupContent(`
            <div class="patrol-popup">
                <h3>${patrol.id}</h3>
                <p><strong>Officer:</strong> ${patrol.officer}</p>
                <p><strong>Location:</strong> ${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}</p>
            </div>
        `);
    });

    // Create detection circle
    const circle = L.circle([patrol.lat, patrol.lng], {
        color: '#3b82f6',
        fillColor: '#3b82f6',
        fillOpacity: 0.1,
        radius: 200, // 200 meters
        weight: 1
    }).addTo(map);

    // Update circle when marker is dragged
    marker.on('drag', function (e) {
        const position = e.target.getLatLng();
        circle.setLatLng(position);
    });

    // Store marker and circle
    patrolMarkers.set(patrol.id, marker);
    detectionCircles.set(patrol.id, circle);
}

/**
 * Remove patrol
 */
function removePatrol(patrolId) {
    // Remove from database
    database.removePatrol(patrolId);

    // Remove marker
    const marker = patrolMarkers.get(patrolId);
    if (marker) {
        map.removeLayer(marker);
        patrolMarkers.delete(patrolId);
    }

    // Remove circle
    const circle = detectionCircles.get(patrolId);
    if (circle) {
        map.removeLayer(circle);
        detectionCircles.delete(patrolId);
    }

    // Update UI
    updatePatrolList();
    updateStats();

    showToast(`Patrol ${patrolId} removed`, 'info');
}

/**
 * Clear all patrols
 */
function clearAllPatrols() {
    if (!confirm('Are you sure you want to remove all patrols?')) {
        return;
    }

    // Get all patrol IDs
    const patrolIds = Array.from(patrolMarkers.keys());

    // Remove each patrol
    patrolIds.forEach(id => {
        removePatrol(id);
    });

    showToast('All patrols cleared', 'info');
}

/**
 * Start proximity detection
 */
function startProximityDetection() {
    // Check proximity every 2 seconds
    detectionInterval = setInterval(() => {
        const patrols = database.getPatrols();

        if (patrols.length < 2) {
            return; // Need at least 2 patrols
        }

        const encounters = proximityDetector.checkProximity(patrols);

        // Process new encounters
        encounters.forEach(encounter => {
            database.addEncounter(encounter);
            showToast(`Encounter detected: ${encounter.patrol1.id} ↔ ${encounter.patrol2.id}`, 'success');

            // Visual feedback - briefly highlight the patrols
            highlightPatrols(encounter.patrol1.id, encounter.patrol2.id);
        });

        if (encounters.length > 0) {
            refreshEncounters();
            refreshBlockchainExplorer();
            updateStats();
        }
    }, 2000);

    console.log('Proximity detection started');
}

/**
 * Highlight patrols when encounter is detected
 */
function highlightPatrols(patrol1Id, patrol2Id) {
    const marker1 = patrolMarkers.get(patrol1Id);
    const marker2 = patrolMarkers.get(patrol2Id);

    if (marker1 && marker2) {
        // Draw temporary line between patrols
        const latlngs = [
            marker1.getLatLng(),
            marker2.getLatLng()
        ];

        const line = L.polyline(latlngs, {
            color: '#10b981',
            weight: 3,
            opacity: 0.7,
            dashArray: '10, 10'
        }).addTo(map);

        // Remove line after 3 seconds
        setTimeout(() => {
            map.removeLayer(line);
        }, 3000);

        // Open both popups
        marker1.openPopup();
        setTimeout(() => marker2.openPopup(), 1500);
    }
}

/**
 * Update patrol list in sidebar
 */
function updatePatrolList() {
    const patrolList = document.getElementById('patrolList');
    const patrols = database.getPatrols();

    if (patrols.length === 0) {
        patrolList.innerHTML = '<p class="empty-state">No active patrols</p>';
        return;
    }

    patrolList.innerHTML = patrols.map(patrol => `
        <div class="patrol-item">
            <div class="patrol-item-header">
                <span class="patrol-id">${patrol.id}</span>
                <button class="remove-patrol-btn" onclick="removePatrol('${patrol.id}')">×</button>
            </div>
            <div class="patrol-item-info">
                <div>${patrol.officer}</div>
                <div style="font-size: 0.75rem; margin-top: 4px;">
                    ${patrol.lat.toFixed(6)}, ${patrol.lng.toFixed(6)}
                </div>
            </div>
        </div>
    `).join('');
}

/**
 * Refresh encounters display
 */
function refreshEncounters() {
    const encountersList = document.getElementById('encountersList');
    const encounters = database.getEncounters();

    if (encounters.length === 0) {
        encountersList.innerHTML = '<p class="empty-state">No encounters detected yet</p>';
        return;
    }

    encountersList.innerHTML = encounters.slice(0, 10).map(encounter => {
        const date = new Date(encounter.timestamp);
        const timeString = date.toLocaleTimeString();
        const dateString = date.toLocaleDateString();

        return `
            <div class="encounter-card">
                <div class="encounter-header">
                    <span class="encounter-patrols">
                        ${encounter.patrol1.id} ↔ ${encounter.patrol2.id}
                    </span>
                    <span class="encounter-time">${timeString}</span>
                </div>
                <div class="encounter-details">
                    <div class="encounter-detail">
                        <strong>${encounter.patrol1.officer}</strong>
                        <span>${encounter.patrol1.lat.toFixed(6)}, ${encounter.patrol1.lng.toFixed(6)}</span>
                    </div>
                    <div class="encounter-detail">
                        <strong>${encounter.patrol2.officer}</strong>
                        <span>${encounter.patrol2.lat.toFixed(6)}, ${encounter.patrol2.lng.toFixed(6)}</span>
                    </div>
                    <div class="encounter-detail">
                        <strong>Distance</strong>
                        <span>${encounter.distance}m</span>
                    </div>
                    <div class="encounter-detail">
                        <strong>Date</strong>
                        <span>${dateString}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Refresh blockchain explorer
 */
function refreshBlockchainExplorer() {
    const explorer = document.getElementById('blockchainExplorer');
    const chain = blockchain.chain;

    explorer.innerHTML = chain.slice().reverse().map((block, index) => {
        const realIndex = chain.length - 1 - index;
        const date = new Date(block.timestamp);

        return `
            <div class="block-card">
                <div class="block-header">
                    <span class="block-index">Block #${block.index}</span>
                    <span class="block-timestamp">${date.toLocaleString()}</span>
                </div>
                <div class="block-content">
                    <div class="block-row">
                        <span class="block-label">Hash:</span>
                        <span class="block-value">${block.hash.substring(0, 24)}...</span>
                    </div>
                    <div class="block-row">
                        <span class="block-label">Previous Hash:</span>
                        <span class="block-value">${block.previousHash.substring(0, 24)}...</span>
                    </div>
                    <div class="block-row">
                        <span class="block-label">Nonce:</span>
                        <span class="block-value">${block.nonce}</span>
                    </div>
                    ${block.data.type === 'ENCOUNTER' ? `
                        <div class="block-row">
                            <span class="block-label">Patrols:</span>
                            <span class="block-value">${block.data.patrol1.id} ↔ ${block.data.patrol2.id}</span>
                        </div>
                        <div class="block-row">
                            <span class="block-label">Distance:</span>
                            <span class="block-value">${block.data.distance}m</span>
                        </div>
                    ` : `
                        <div class="block-row">
                            <span class="block-label">Type:</span>
                            <span class="block-value">${block.data.type}</span>
                        </div>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Update statistics
 */
function updateStats() {
    document.getElementById('activePatrolsCount').textContent = database.getPatrols().length;
    document.getElementById('totalEncounters').textContent = database.getEncounters().length;
    document.getElementById('blockchainBlocks').textContent = blockchain.chain.length;
}

/**
 * Validate blockchain
 */
function validateBlockchain() {
    const isValid = blockchain.isChainValid();

    if (isValid) {
        showToast('Blockchain is valid! All blocks are properly linked.', 'success');
    } else {
        showToast('Blockchain validation failed! Chain may be compromised.', 'error');
    }
}

/**
 * Export data
 */
function exportData() {
    const data = database.exportData();
    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });

    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `netpatrol-export-${Date.now()}.json`;
    link.click();

    URL.revokeObjectURL(url);

    showToast('Data exported successfully', 'success');
}

/**
 * Reset blockchain
 */
function resetBlockchain() {
    if (!confirm('Are you sure you want to reset the blockchain? This action cannot be undone.')) {
        return;
    }

    blockchain.reset();
    refreshBlockchainExplorer();
    updateStats();

    showToast('Blockchain reset to genesis block', 'info');
}

/**
 * Update UI
 */
function updateUI() {
    updatePatrolList();
    updateStats();
    refreshEncounters();
    refreshBlockchainExplorer();
}

/**
 * Show toast notification
 */
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    // Remove toast after 3 seconds
    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => {
            container.removeChild(toast);
        }, 300);
    }, 3000);
}

// Make removePatrol available globally
window.removePatrol = removePatrol;

/**
 * Route Simulation and Live GPS Tracking Functions
 */

// Handle map click for adding waypoints
function handleMapClick(e) {
    if (!selectedPatrolForRoute) {
        return; // No patrol selected for route setting
    }

    const patrol = database.getPatrol(selectedPatrolForRoute);
    if (!patrol || patrol.mode !== 'simulation') {
        return;
    }

    // Add waypoint
    const waypoint = {
        lat: e.latlng.lat,
        lng: e.latlng.lng
    };

    if (!patrolRoutes.has(selectedPatrolForRoute)) {
        patrolRoutes.set(selectedPatrolForRoute, []);
    }

    patrolRoutes.get(selectedPatrolForRoute).push(waypoint);
    updateRouteVisualization(selectedPatrolForRoute);
    updateWaypointCount();
}

// Update route visualization
function updateRouteVisualization(patrolId) {
    const route = patrolRoutes.get(patrolId);
    if (!route || route.length === 0) {
        return;
    }

    // Remove existing polyline
    if (routePolylines.has(patrolId)) {
        map.removeLayer(routePolylines.get(patrolId));
    }

    // Remove existing waypoint markers
    if (waypointMarkers.has(patrolId)) {
        waypointMarkers.get(patrolId).forEach(marker => map.removeLayer(marker));
    }

    // Create new polyline
    const latlngs = route.map(wp => [wp.lat, wp.lng]);
    const polyline = L.polyline(latlngs, {
        color: '#8b5cf6',
        weight: 3,
        opacity: 0.7,
        dashArray: '5, 10'
    }).addTo(map);

    routePolylines.set(patrolId, polyline);

    // Add waypoint markers
    const markers = route.map((wp, index) => {
        const marker = L.circleMarker([wp.lat, wp.lng], {
            radius: 6,
            fillColor: '#8b5cf6',
            color: '#fff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.8
        }).addTo(map);

        marker.bindPopup(`Waypoint ${index + 1}`);
        return marker;
    });

    waypointMarkers.set(patrolId, markers);
}

// Clear route
function clearRoute() {
    if (!selectedPatrolForRoute) {
        showToast('Please select a patrol first', 'warning');
        return;
    }

    // Remove route data
    patrolRoutes.delete(selectedPatrolForRoute);

    // Remove polyline
    if (routePolylines.has(selectedPatrolForRoute)) {
        map.removeLayer(routePolylines.get(selectedPatrolForRoute));
        routePolylines.delete(selectedPatrolForRoute);
    }

    // Remove waypoint markers
    if (waypointMarkers.has(selectedPatrolForRoute)) {
        waypointMarkers.get(selectedPatrolForRoute).forEach(marker => map.removeLayer(marker));
        waypointMarkers.delete(selectedPatrolForRoute);
    }

    updateWaypointCount();
    showToast('Route cleared', 'info');
}

// Start simulation
function startSimulation() {
    if (!selectedPatrolForRoute) {
        showToast('Please select a patrol first', 'warning');
        return;
    }

    const route = patrolRoutes.get(selectedPatrolForRoute);
    if (!route || route.length < 2) {
        showToast('Please add at least 2 waypoints', 'warning');
        return;
    }

    const patrol = database.getPatrol(selectedPatrolForRoute);
    if (!patrol) return;

    // Stop existing simulation if running
    if (simulationIntervals.has(selectedPatrolForRoute)) {
        clearInterval(simulationIntervals.get(selectedPatrolForRoute));
    }

    // Simulation state
    let currentWaypointIndex = 0;
    let progress = 0;
    const speed = parseInt(document.getElementById('simulationSpeed').value);
    const stepsPerSegment = 50; // Number of steps to move between waypoints
    const intervalMs = 100; // Update every 100ms

    const simulationInterval = setInterval(() => {
        if (currentWaypointIndex >= route.length - 1) {
            // Reached end of route, loop back to start
            currentWaypointIndex = 0;
            progress = 0;
        }

        const start = route[currentWaypointIndex];
        const end = route[currentWaypointIndex + 1];

        // Calculate current position
        const lat = start.lat + (end.lat - start.lat) * (progress / stepsPerSegment);
        const lng = start.lng + (end.lng - start.lng) * (progress / stepsPerSegment);

        // Update patrol position
        database.updatePatrolPosition(selectedPatrolForRoute, lat, lng);
        patrol.lat = lat;
        patrol.lng = lng;

        // Update marker position
        const marker = patrolMarkers.get(selectedPatrolForRoute);
        if (marker) {
            marker.setLatLng([lat, lng]);
            marker.setPopupContent(`
                <div class="patrol-popup">
                    <h3>${patrol.id}</h3>
                    <p><strong>Officer:</strong> ${patrol.officer}</p>
                    <p><strong>Location:</strong> ${lat.toFixed(6)}, ${lng.toFixed(6)}</p>
                    <p><strong>Mode:</strong> Simulation (Active)</p>
                </div>
            `);
        }

        // Update detection circle
        const circle = detectionCircles.get(selectedPatrolForRoute);
        if (circle) {
            circle.setLatLng([lat, lng]);
        }

        // Increment progress
        progress += speed;

        if (progress >= stepsPerSegment) {
            currentWaypointIndex++;
            progress = 0;
        }
    }, intervalMs);

    simulationIntervals.set(selectedPatrolForRoute, simulationInterval);

    // Update UI
    document.getElementById('startSimulationBtn').style.display = 'none';
    document.getElementById('stopSimulationBtn').style.display = 'block';

    showToast(`Simulation started for ${selectedPatrolForRoute}`, 'success');
}

// Stop simulation
function stopSimulation() {
    if (!selectedPatrolForRoute) {
        return;
    }

    if (simulationIntervals.has(selectedPatrolForRoute)) {
        clearInterval(simulationIntervals.get(selectedPatrolForRoute));
        simulationIntervals.delete(selectedPatrolForRoute);
    }

    // Update UI
    document.getElementById('startSimulationBtn').style.display = 'block';
    document.getElementById('stopSimulationBtn').style.display = 'none';

    showToast(`Simulation stopped for ${selectedPatrolForRoute}`, 'info');
}

// Update speed label
function updateSpeedLabel() {
    const speed = document.getElementById('simulationSpeed').value;
    const labels = ['Very Slow', 'Slow', 'Medium', 'Fast', 'Very Fast'];
    document.getElementById('speedLabel').textContent = labels[speed - 1];
}

// Update waypoint count
function updateWaypointCount() {
    const count = selectedPatrolForRoute && patrolRoutes.has(selectedPatrolForRoute)
        ? patrolRoutes.get(selectedPatrolForRoute).length
        : 0;
    document.getElementById('waypointCount').textContent = count;
}

// Start live GPS tracking
function startLiveTracking(patrolId) {
    if (!navigator.geolocation) {
        showToast('Geolocation is not supported by your browser', 'error');
        return;
    }

    const patrol = database.getPatrol(patrolId);
    if (!patrol) return;

    showToast('Requesting location permission...', 'info');

    const watchId = navigator.geolocation.watchPosition(
        (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;

            // Update patrol position
            database.updatePatrolPosition(patrolId, lat, lng);
            patrol.lat = lat;
            patrol.lng = lng;

            // Update marker position
            const marker = patrolMarkers.get(patrolId);
            if (marker) {
                marker.setLatLng([lat, lng]);
                marker.setPopupContent(`
                    <div class="patrol-popup">
                        <h3>${patrol.id}</h3>
                        <p><strong>Officer:</strong> ${patrol.officer}</p>
                        <p><strong>Location:</strong> ${lat.toFixed(6)}, ${lng.toFixed(6)}</p>
                        <p><strong>Mode:</strong> Live GPS (Active)</p>
                        <p><strong>Accuracy:</strong> ${position.coords.accuracy.toFixed(0)}m</p>
                    </div>
                `);
            }

            // Update detection circle
            const circle = detectionCircles.get(patrolId);
            if (circle) {
                circle.setLatLng([lat, lng]);
            }

            // Center map on first update
            if (!liveTrackingWatchers.has(patrolId)) {
                map.setView([lat, lng], 16);
                showToast(`Live tracking started for ${patrolId}`, 'success');
            }

            liveTrackingWatchers.set(patrolId, watchId);
        },
        (error) => {
            let errorMsg = 'Failed to get location';
            switch (error.code) {
                case error.PERMISSION_DENIED:
                    errorMsg = 'Location permission denied. Please enable location access.';
                    break;
                case error.POSITION_UNAVAILABLE:
                    errorMsg = 'Location information unavailable.';
                    break;
                case error.TIMEOUT:
                    errorMsg = 'Location request timed out.';
                    break;
            }
            showToast(errorMsg, 'error');
            console.error('Geolocation error:', error);
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

// Stop live GPS tracking
function stopLiveTracking(patrolId) {
    if (liveTrackingWatchers.has(patrolId)) {
        navigator.geolocation.clearWatch(liveTrackingWatchers.get(patrolId));
        liveTrackingWatchers.delete(patrolId);
        showToast(`Live tracking stopped for ${patrolId}`, 'info');
    }
}

// Modified addPatrol function to handle mode
const originalAddPatrol = addPatrol;
window.addPatrol = addPatrol;

// Update patrol list to show mode and allow selection
const originalUpdatePatrolList = updatePatrolList;
window.updatePatrolList = function () {
    const patrolList = document.getElementById('patrolList');
    const patrols = database.getPatrols();

    if (patrols.length === 0) {
        patrolList.innerHTML = '<p class="empty-state">No active patrols</p>';
        document.getElementById('routeControls').style.display = 'none';
        selectedPatrolForRoute = null;
        return;
    }

    patrolList.innerHTML = patrols.map(patrol => {
        const isSelected = patrol.id === selectedPatrolForRoute;
        const mode = patrol.mode || 'simulation';
        return `
        <div class="patrol-item ${isSelected ? 'selected' : ''}" onclick="selectPatrol('${patrol.id}')">
            <div class="patrol-item-header">
                <span class="patrol-id">${patrol.id}</span>
                <button class="remove-patrol-btn" onclick="event.stopPropagation(); removePatrol('${patrol.id}')">×</button>
            </div>
            <div class="patrol-item-info">
                <div>${patrol.officer}</div>
                <div style="font-size: 0.75rem; margin-top: 4px;">
                    ${patrol.lat.toFixed(6)}, ${patrol.lng.toFixed(6)}
                </div>
                <div style="font-size: 0.7rem; margin-top: 4px; color: #8b5cf6;">
                    ${mode === 'live' ? '🟢 Live GPS' : '🎮 Simulation'}
                </div>
            </div>
        </div>
    `;
    }).join('');
};

// Select patrol for route setting
window.selectPatrol = function (patrolId) {
    const patrol = database.getPatrol(patrolId);
    if (!patrol) return;

    selectedPatrolForRoute = patrolId;
    updatePatrolList();

    if (patrol.mode === 'simulation') {
        document.getElementById('routeControls').style.display = 'block';
        updateWaypointCount();

        // Show existing route if any
        if (patrolRoutes.has(patrolId)) {
            updateRouteVisualization(patrolId);
        }

        // Check if simulation is running
        if (simulationIntervals.has(patrolId)) {
            document.getElementById('startSimulationBtn').style.display = 'none';
            document.getElementById('stopSimulationBtn').style.display = 'block';
        } else {
            document.getElementById('startSimulationBtn').style.display = 'block';
            document.getElementById('stopSimulationBtn').style.display = 'none';
        }
    } else {
        document.getElementById('routeControls').style.display = 'none';
    }

    showToast(`Selected ${patrolId}`, 'info');
};

// Override updatePatrolList
updatePatrolList = window.updatePatrolList;

