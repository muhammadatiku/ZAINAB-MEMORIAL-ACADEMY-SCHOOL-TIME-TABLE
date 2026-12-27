import mongoose, { Schema } from "mongoose";

export interface AccountRecord {
  email: string;
  name: string;
  passwordHash: string;
  role: "admin" | "teacher";
}

const accountSchema = new Schema<AccountRecord>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true, enum: ["admin", "teacher"], default: "teacher" }
}, { timestamps: true, collection: "accounts" });

export const Account = (mongoose.models.Account as mongoose.Model<AccountRecord> | undefined)
  || mongoose.model<AccountRecord>("Account", accountSchema);
