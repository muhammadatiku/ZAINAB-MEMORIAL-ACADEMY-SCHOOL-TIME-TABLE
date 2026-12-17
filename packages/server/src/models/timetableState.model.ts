import mongoose, { Schema } from "mongoose";

interface TimetableStateRecord {
  key: string;
  value: Record<string, unknown>;
}

const timetableStateSchema = new Schema<TimetableStateRecord>({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true }
}, { timestamps: true, collection: "timetable_states" });

export const TimetableState = (mongoose.models.TimetableState as mongoose.Model<TimetableStateRecord> | undefined)
  || mongoose.model<TimetableStateRecord>("TimetableState", timetableStateSchema);
