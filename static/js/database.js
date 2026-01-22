/**
 * Database Manager for NetPatrol
 * Handles data persistence using localStorage
 */

class Database {
    constructor() {
        this.storageKey = 'netpatrol_data';
        this.data = this.loadData();
    }

    /**
     * Load data from localStorage
     */
    loadData() {
        try {
            const stored = localStorage.getItem(this.storageKey);
            if (stored) {
                return JSON.parse(stored);
            }
        } catch (error) {
            console.error('Error loading data from storage:', error);
        }

        // Return default structure
        return {
            patrols: [],
            encounters: [],
            validations: new Map() // Store as object for JSON serialization
        };
    }

    /**
     * Save data to localStorage
     */
    saveData() {
        try {
            // Convert Map to object for storage
            const dataToStore = {
                ...this.data,
                validations: Object.fromEntries(this.data.validations)
            };
            localStorage.setItem(this.storageKey, JSON.stringify(dataToStore));
        } catch (error) {
            console.error('Error saving data to storage:', error);
        }
    }

    /**
     * Add a patrol
     */
    addPatrol(patrol) {
        this.data.patrols.push({
            ...patrol,
            createdAt: new Date().toISOString()
        });
        this.saveData();
        return patrol;
    }

    /**
     * Remove a patrol
     */
    removePatrol(patrolId) {
        this.data.patrols = this.data.patrols.filter(p => p.id !== patrolId);
        this.saveData();
    }

    /**
     * Get all patrols
     */
    getPatrols() {
        return this.data.patrols;
    }

    /**
     * Get patrol by ID
     */
    getPatrol(patrolId) {
        return this.data.patrols.find(p => p.id === patrolId);
    }

    /**
     * Update patrol position
     */
    updatePatrolPosition(patrolId, lat, lng) {
        const patrol = this.data.patrols.find(p => p.id === patrolId);
        if (patrol) {
            patrol.lat = lat;
            patrol.lng = lng;
            patrol.lastUpdate = new Date().toISOString();
            this.saveData();
        }
    }

    /**
     * Add an encounter
     */
    addEncounter(encounter) {
        const encounterData = {
            ...encounter,
            id: `ENC-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date().toISOString()
        };

        this.data.encounters.push(encounterData);
        this.saveData();

        // Also add to blockchain
        const blockData = {
            type: 'ENCOUNTER',
            ...encounterData
        };
        blockchain.addBlock(blockData);

        return encounterData;
    }

    /**
     * Get all encounters
     */
    getEncounters() {
        return this.data.encounters.sort((a, b) =>
            new Date(b.timestamp) - new Date(a.timestamp)
        );
    }

    /**
     * Record a validation between two patrols
     */
    recordValidation(patrol1Id, patrol2Id) {
        const key = this.getValidationKey(patrol1Id, patrol2Id);
        const timestamp = Date.now();

        // Ensure validations is a Map
        if (!(this.data.validations instanceof Map)) {
            this.data.validations = new Map(Object.entries(this.data.validations || {}));
        }

        this.data.validations.set(key, timestamp);
        this.saveData();
    }

    /**
     * Check if validation recently occurred
     */
    hasRecentValidation(patrol1Id, patrol2Id, cooldownMs = 300000) { // 5 minutes default
        const key = this.getValidationKey(patrol1Id, patrol2Id);

        // Ensure validations is a Map
        if (!(this.data.validations instanceof Map)) {
            this.data.validations = new Map(Object.entries(this.data.validations || {}));
        }

        const lastValidation = this.data.validations.get(key);

        if (!lastValidation) {
            return false;
        }

        const timeSinceLastValidation = Date.now() - lastValidation;
        return timeSinceLastValidation < cooldownMs;
    }

    /**
     * Get validation key for patrol pair
     */
    getValidationKey(patrol1Id, patrol2Id) {
        // Sort IDs to ensure consistent key regardless of order
        const ids = [patrol1Id, patrol2Id].sort();
        return `${ids[0]}_${ids[1]}`;
    }

    /**
     * Clear all data
     */
    clearAll() {
        this.data = {
            patrols: [],
            encounters: [],
            validations: new Map()
        };
        this.saveData();
    }

    /**
     * Export all data
     */
    exportData() {
        return {
            exported: new Date().toISOString(),
            database: {
                patrols: this.data.patrols,
                encounters: this.data.encounters,
                validations: Object.fromEntries(this.data.validations)
            },
            blockchain: blockchain.export()
        };
    }

    /**
     * Import data
     */
    importData(importedData) {
        try {
            if (importedData.database) {
                this.data = {
                    patrols: importedData.database.patrols || [],
                    encounters: importedData.database.encounters || [],
                    validations: new Map(Object.entries(importedData.database.validations || {}))
                };
                this.saveData();
                return true;
            }
        } catch (error) {
            console.error('Error importing data:', error);
        }
        return false;
    }
}

// Initialize global database instance
const database = new Database();
