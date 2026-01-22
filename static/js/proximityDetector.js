/**
 * Proximity Detector with Cross-Validation
 * Handles detection of nearby patrols and prevents duplicate validations
 */

class ProximityDetector {
    constructor(detectionRadius = 200) { // 200 meters
        this.detectionRadius = detectionRadius;
        this.cooldownPeriod = 300000; // 5 minutes in milliseconds
        this.activeDetections = new Set(); // Track currently detected pairs
    }

    /**
     * Calculate distance between two points using Haversine formula
     * Returns distance in meters
     */
    calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371000; // Earth's radius in meters
        const φ1 = lat1 * Math.PI / 180;
        const φ2 = lat2 * Math.PI / 180;
        const Δφ = (lat2 - lat1) * Math.PI / 180;
        const Δλ = (lon2 - lon1) * Math.PI / 180;

        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c; // Distance in meters
    }

    /**
     * Check proximity between all active patrols
     */
    checkProximity(patrols) {
        const encounters = [];
        const currentDetections = new Set();

        // Check each pair of patrols
        for (let i = 0; i < patrols.length; i++) {
            for (let j = i + 1; j < patrols.length; j++) {
                const patrol1 = patrols[i];
                const patrol2 = patrols[j];

                const distance = this.calculateDistance(
                    patrol1.lat, patrol1.lng,
                    patrol2.lat, patrol2.lng
                );

                const pairKey = this.getPairKey(patrol1.id, patrol2.id);

                // If within detection radius
                if (distance <= this.detectionRadius) {
                    currentDetections.add(pairKey);

                    // Check if this is a new detection (wasn't detected before)
                    const isNewDetection = !this.activeDetections.has(pairKey);

                    // Check if enough time has passed since last validation
                    const hasRecentValidation = database.hasRecentValidation(
                        patrol1.id,
                        patrol2.id,
                        this.cooldownPeriod
                    );

                    // Create encounter if:
                    // 1. It's a new detection (just entered radius)
                    // 2. No recent validation exists (cooldown period passed)
                    if (isNewDetection && !hasRecentValidation) {
                        const encounter = this.createEncounter(patrol1, patrol2, distance);
                        encounters.push(encounter);

                        // Record the validation to prevent duplicates
                        database.recordValidation(patrol1.id, patrol2.id);

                        console.log(`New encounter detected: ${patrol1.id} ↔ ${patrol2.id} (${distance.toFixed(2)}m)`);
                    }
                }
            }
        }

        // Update active detections (remove pairs that are no longer in range)
        this.activeDetections = currentDetections;

        return encounters;
    }

    /**
     * Create encounter record
     */
    createEncounter(patrol1, patrol2, distance) {
        return {
            patrol1: {
                id: patrol1.id,
                officer: patrol1.officer,
                lat: patrol1.lat,
                lng: patrol1.lng
            },
            patrol2: {
                id: patrol2.id,
                officer: patrol2.officer,
                lat: patrol2.lat,
                lng: patrol2.lng
            },
            distance: Math.round(distance * 10) / 10, // Round to 1 decimal
            detectionRadius: this.detectionRadius,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Get unique key for patrol pair
     */
    getPairKey(patrol1Id, patrol2Id) {
        const ids = [patrol1Id, patrol2Id].sort();
        return `${ids[0]}_${ids[1]}`;
    }

    /**
     * Check if two specific patrols are within range
     */
    arePatrolsNearby(patrol1, patrol2) {
        const distance = this.calculateDistance(
            patrol1.lat, patrol1.lng,
            patrol2.lat, patrol2.lng
        );
        return distance <= this.detectionRadius;
    }

    /**
     * Get all patrols within range of a specific patrol
     */
    getNearbyPatrols(targetPatrol, allPatrols) {
        return allPatrols
            .filter(patrol => patrol.id !== targetPatrol.id)
            .map(patrol => {
                const distance = this.calculateDistance(
                    targetPatrol.lat, targetPatrol.lng,
                    patrol.lat, patrol.lng
                );
                return { patrol, distance };
            })
            .filter(({ distance }) => distance <= this.detectionRadius)
            .sort((a, b) => a.distance - b.distance);
    }

    /**
     * Reset detector state
     */
    reset() {
        this.activeDetections.clear();
        console.log('Proximity detector reset');
    }

    /**
     * Update detection radius
     */
    setDetectionRadius(radius) {
        this.detectionRadius = radius;
        console.log(`Detection radius updated to ${radius}m`);
    }

    /**
     * Update cooldown period
     */
    setCooldownPeriod(milliseconds) {
        this.cooldownPeriod = milliseconds;
        console.log(`Cooldown period updated to ${milliseconds / 1000}s`);
    }

    /**
     * Get detection statistics
     */
    getStats() {
        return {
            detectionRadius: this.detectionRadius,
            cooldownPeriod: this.cooldownPeriod,
            activeDetections: this.activeDetections.size
        };
    }
}

// Initialize global proximity detector
const proximityDetector = new ProximityDetector(200);
