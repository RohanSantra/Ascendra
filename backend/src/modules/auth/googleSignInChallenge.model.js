/**
 * @file googleSignInChallenge.model.js
 * @module auth/googleSignInChallenge.model.js
 * @description Stores expiring, single-use Google sign-in nonces bound to the requesting browser.
 */
import mongoose from "mongoose";

const schema = new mongoose.Schema(
    {
        nonce: { type: String, required: true, unique: true },
        proofHash: { type: String, required: true },
        expiresAt: { type: Date, required: true, expires: 0 }
    },
    { versionKey: false }
);

const GoogleSignInChallenge =
    mongoose.models.GoogleSignInChallenge ||
    mongoose.model("GoogleSignInChallenge", schema);

export default GoogleSignInChallenge;
