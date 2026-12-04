import "server-only";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "@/models/User";
import connectDB from "@/lib/mongodb";
import getTransporter from "@/lib/email";
import { createApi } from "@/lib/api";

export const api = createApi({ User, connectDB, bcrypt, jwt, sendMail: mail => getTransporter().sendMail(mail), env: process.env });
