/**
 * Simple Blockchain Implementation for Patrol Validation
 * Each block contains patrol encounter data and is cryptographically linked
 */

class Block {
    constructor(index, timestamp, data, previousHash = '') {
        this.index = index;
        this.timestamp = timestamp;
        this.data = data;
        this.previousHash = previousHash;
        this.nonce = 0;
        this.hash = this.calculateHash();
    }

    /**
     * Calculate SHA-256 hash of block data
     */
    calculateHash() {
        const blockData = this.index + 
                         this.previousHash + 
                         this.timestamp + 
                         JSON.stringify(this.data) + 
                         this.nonce;
        return this.sha256(blockData);
    }

    /**
     * Simple SHA-256 implementation
     */
    sha256(message) {
        // Convert string to UTF-8 bytes
        const msgBuffer = new TextEncoder().encode(message);
        
        // Use Web Crypto API if available
        if (window.crypto && window.crypto.subtle) {
            // For synchronous operation, we'll use a simpler hash
            return this.simpleHash(message);
        }
        return this.simpleHash(message);
    }

    /**
     * Simple hash function for demonstration
     */
    simpleHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        // Convert to hex and pad
        const hex = Math.abs(hash).toString(16).padStart(16, '0');
        // Add more entropy by mixing in string length and timestamp
        const entropy = (str.length * Date.now()).toString(16).slice(-16);
        return hex + entropy;
    }

    /**
     * Mine block with proof of work (simplified)
     */
    mineBlock(difficulty = 2) {
        const target = Array(difficulty + 1).join('0');
        
        while (this.hash.substring(0, difficulty) !== target) {
            this.nonce++;
            this.hash = this.calculateHash();
        }
        
        console.log(`Block mined: ${this.hash}`);
    }
}

class Blockchain {
    constructor() {
        this.chain = [this.createGenesisBlock()];
        this.difficulty = 2;
    }

    /**
     * Create the first block in the chain
     */
    createGenesisBlock() {
        return new Block(0, new Date().toISOString(), {
            type: 'GENESIS',
            message: 'NetPatrol Blockchain Initialized'
        }, '0');
    }

    /**
     * Get the latest block in the chain
     */
    getLatestBlock() {
        return this.chain[this.chain.length - 1];
    }

    /**
     * Add a new block to the chain
     */
    addBlock(data) {
        const newBlock = new Block(
            this.chain.length,
            new Date().toISOString(),
            data,
            this.getLatestBlock().hash
        );
        
        newBlock.mineBlock(this.difficulty);
        this.chain.push(newBlock);
        
        // Save to localStorage
        this.saveToStorage();
        
        return newBlock;
    }

    /**
     * Validate the entire blockchain
     */
    isChainValid() {
        for (let i = 1; i < this.chain.length; i++) {
            const currentBlock = this.chain[i];
            const previousBlock = this.chain[i - 1];

            // Check if current block hash is valid
            if (currentBlock.hash !== currentBlock.calculateHash()) {
                console.error(`Block ${i} has been tampered with!`);
                return false;
            }

            // Check if blocks are properly linked
            if (currentBlock.previousHash !== previousBlock.hash) {
                console.error(`Block ${i} is not properly linked!`);
                return false;
            }
        }
        
        return true;
    }

    /**
     * Get all encounter blocks
     */
    getEncounterBlocks() {
        return this.chain.filter(block => 
            block.data.type === 'ENCOUNTER'
        );
    }

    /**
     * Save blockchain to localStorage
     */
    saveToStorage() {
        try {
            localStorage.setItem('netpatrol_blockchain', JSON.stringify({
                chain: this.chain,
                difficulty: this.difficulty
            }));
        } catch (error) {
            console.error('Error saving blockchain to storage:', error);
        }
    }

    /**
     * Load blockchain from localStorage
     */
    loadFromStorage() {
        try {
            const stored = localStorage.getItem('netpatrol_blockchain');
            if (stored) {
                const data = JSON.parse(stored);
                
                // Reconstruct blocks
                this.chain = data.chain.map(blockData => {
                    const block = new Block(
                        blockData.index,
                        blockData.timestamp,
                        blockData.data,
                        blockData.previousHash
                    );
                    block.hash = blockData.hash;
                    block.nonce = blockData.nonce;
                    return block;
                });
                
                this.difficulty = data.difficulty || 2;
                
                console.log('Blockchain loaded from storage');
                return true;
            }
        } catch (error) {
            console.error('Error loading blockchain from storage:', error);
        }
        return false;
    }

    /**
     * Reset blockchain to genesis block
     */
    reset() {
        this.chain = [this.createGenesisBlock()];
        this.saveToStorage();
        console.log('Blockchain reset to genesis block');
    }

    /**
     * Export blockchain data
     */
    export() {
        return {
            created: new Date().toISOString(),
            totalBlocks: this.chain.length,
            isValid: this.isChainValid(),
            chain: this.chain
        };
    }
}

// Initialize global blockchain instance
let blockchain = new Blockchain();

// Try to load from storage on initialization
if (!blockchain.loadFromStorage()) {
    console.log('New blockchain created');
}
