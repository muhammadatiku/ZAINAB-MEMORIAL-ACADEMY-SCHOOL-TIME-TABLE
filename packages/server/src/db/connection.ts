import mongoose from "mongoose";

export async function connectDB(): Promise<boolean> {
  const isProduction = process.env.NODE_ENV === "production";
  const mongoURI = isProduction ? process.env.PROD_MONGO_URI : process.env.DEV_MONGO_URI;
  if (!mongoURI) {
    if (isProduction) throw new Error("PROD_MONGO_URI must be set in production.");
    return false;
  }

  try {
    await mongoose.connect(mongoURI, {
      dbName: isProduction ? "zainab_memorial_academy" : "zainab_memorial_academy_dev",
      serverSelectionTimeoutMS: isProduction ? 10000 : 2000
    });
    console.log("Database connected");
    return true;
  } catch {
    if (!isProduction) {
      console.warn("Database unavailable in development; using local file storage.");
      return false;
    }
    throw new Error("Database connection failed. Check the MongoDB URI and network access settings.");
  }
}