// types/express.d.ts or global.d.ts (recommended name: express.d.ts)

import type { Document } from "mongoose";
import type { JwtPayload } from "../utils/jwt"; // your JWT token payload type

// Combine your own user props with JwtPayload (if JwtPayload doesn't have all you want)
export interface AuthUser extends JwtPayload {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: "rider" | "driver" | "admin";
}

declare module "express-serve-static-core" {
export interface IUser extends Document {
  name: string;            
  email: string;            
  password: string;               
  role?: "rider" | "driver" | "admin"; 
  isActive?: boolean;
  timestamps?: {
    createdAt: Date;
    updatedAt: Date;
  };
}


  interface Request {
    user?: AuthUser;
  }
}



