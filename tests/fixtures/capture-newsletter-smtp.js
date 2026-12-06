import { appendFileSync } from "node:fs";
import nodemailer from "nodemailer";

const capture = process.env.TEST_NEWSLETTER_CAPTURE;
if (!capture) throw new Error("The isolated SMTP capture path is required.");
nodemailer.createTransport = () => ({
  async sendMail(message) {
    appendFileSync(capture, `${JSON.stringify(message)}\n`);
    if ((message.to === "rejected-newsletter@example.test" && message.subject === "Isolated newsletter campaign") ||
        (message.to === "rejected-invite@example.test" && message.subject === "Your Daily Brief Journalist Invitation")) {
      throw Object.assign(new Error("Simulated SMTP rejection"), { responseCode: 550 });
    }
    return { accepted: [message.to], rejected: [] };
  },
});
