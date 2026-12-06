export const reviewTitle = "Council releases transit figures";
export const reviewSummary = "The council published figures after the monthly transport committee meeting.";
export const reviewBody = "The council have released its monthly transit report. Officials said there were 18,000 passenger trips. The amazing plan will change everything.";

export const sampleAssessment = {
  scores: { grammarReadability: 90, headlineQuality: 80, neutrality: 70, articleStructure: 70 },
  grammar: [{ topic: "Grammar", excerpt: "The council have released", explanation: "Check subject-verb agreement.", improvement: "Use the singular verb consistently." }],
  bias: [{ topic: "Sensational language", excerpt: "The amazing plan will change everything.", explanation: "The wording is broad and subjective.", improvement: "Describe the concrete measures in neutral terms." }],
  claims: [{ excerpt: "18,000 passenger trips", reason: "The reporting period and method need confirmation.", approach: "Compare the figure and period with the official transport report.", priority: "High" }],
  headline: { assessment: "The headline describes the publication of the figures clearly.", alternatives: ["Council publishes monthly transit figures"] },
  recommendation: {
    decision: "Recommend Minor Changes", explanation: "Clarify the reporting period and remove subjective language.",
    strengths: ["The headline is clear."], concerns: ["The count lacks a defined period."],
    improvements: ["Use neutral language to describe the plan."], nextSteps: ["Confirm the time period with the transport committee."],
  },
};
