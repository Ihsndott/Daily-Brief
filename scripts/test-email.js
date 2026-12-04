import getTransporter from "../lib/email.js";

// Explicit manual diagnostic: sends a real message. Not part of test/build.
try {
  const transporter = getTransporter();
  await transporter.verify();
  await transporter.sendMail({ from: `"Daily Brief" <${process.env.EMAIL_USER}>`, to: process.env.EMAIL_USER, subject: "Daily Brief - Email Test", text: "Your Daily Brief email configuration is working!" });
  console.log("Test email sent.");
} catch { console.error("Email test failed. Check email configuration."); process.exitCode = 1; }
