/**
 * @file demo.cache.js
 * @module demo/demo.cache.js
 * @description Provides bounded, cloned in-process caches for public demo data.
 */

const MAX_CACHE_ENTRIES = 24;
const cache = new Map();

function clone(value) {
    return value === undefined ? undefined : structuredClone(value);
}

function removeExpired(now = Date.now()) {
    for (const [key, entry] of cache) {
        if (entry.expiresAt <= now) cache.delete(key);
    }
}

/**
 * Retrieves and clones a live cached value, promoting it to most-recently used.
 * @param {string} key - Cache entry key.
 * @returns {*} A cloned value or undefined when the key is absent/expired.
 */
export function getDemoCache(key) {
    const entry = cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
        cache.delete(key);
        return undefined;
    }
    cache.delete(key);
    cache.set(key, entry);
    return clone(entry.value);
}

/**
 * Stores a cloned value with a TTL and evicts expired or oldest entries.
 * @param {string} key - Cache entry key.
 * @param {*} value - Cloneable value to store.
 * @param {number} ttlMs - Time to live in milliseconds.
 * @returns {*} A cloned copy of the stored value.
 */
export function setDemoCache(key, value, ttlMs) {
    removeExpired();
    cache.delete(key);
    cache.set(key, {
        value: clone(value),
        expiresAt: Date.now() + ttlMs
    });
    while (cache.size > MAX_CACHE_ENTRIES) {
        cache.delete(cache.keys().next().value);
    }
    return clone(value);
}

/**
 * Clears all public demo caches after an eligibility-affecting change.
 * @returns {void}
 */
export function invalidateDemoCache() {
    cache.clear();
}
