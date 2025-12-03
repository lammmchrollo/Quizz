// backend/models/User.js
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["student", "teacher", "admin"], default: "student" }
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = async function (pwd) {
  return bcrypt.compare(pwd, this.passwordHash);
};

userSchema.statics.hashPassword = async function (pwd) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(pwd, salt);
};

export default mongoose.model("User", userSchema);
