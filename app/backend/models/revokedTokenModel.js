import mongoose from 'mongoose';

// Session tokens that were ended by logging out. JWTs are stateless, so without this list a token
// copied before logout would keep working until it expires (30 days).
// MongoDB removes each entry automatically once the token would have expired anyway.
const revokedTokenSchema = mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

const RevokedToken = mongoose.model('RevokedToken', revokedTokenSchema);

export default RevokedToken;
