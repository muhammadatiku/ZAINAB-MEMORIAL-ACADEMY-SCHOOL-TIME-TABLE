import mongoose, { Schema } from "mongoose";

const timetableStateSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true }
}, { timestamps: true, collection: "timetable_states" });

export const TimetableState = mongoose.models.TimetableState
  || mongoose.model("TimetableState", timetableStateSchema);
