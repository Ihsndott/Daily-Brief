import nodemailer from "nodemailer";

let transporter;
let newsletterTransporter;
export default function getTransporter({ newsletter = false } = {}) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) throw new Error("Email is not configured");
  const options = {
    service: "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASSWORD },
  };
  if (!newsletter) return transporter ||= nodemailer.createTransport(options);
  return newsletterTransporter ||= nodemailer.createTransport({
    ...options, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 7000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}
