import mongoose, { Schema } from "mongoose";

interface EmailDeliveryRecord {
  key: string;
  status: "pending" | "sent";
  expiresAt: Date;
}

const emailDeliverySchema = new Schema<EmailDeliveryRecord>({
  key: { type: String, required: true, unique: true },
  status: { type: String, required: true, enum: ["pending", "sent"] },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true, collection: "email_deliveries" });

export const EmailDelivery = (mongoose.models.EmailDelivery as mongoose.Model<EmailDeliveryRecord> | undefined)
  || mongoose.model<EmailDeliveryRecord>("EmailDelivery", emailDeliverySchema);
