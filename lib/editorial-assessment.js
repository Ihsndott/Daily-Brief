export const assessmentCategories = {
  grammarReadability: "Grammar and Readability",
  headlineQuality: "Headline Quality",
  neutrality: "Neutrality",
  articleStructure: "Article Structure",
};

export function qualityDescription(score) {
  if (score >= 90) return "Excellent writing quality";
  if (score >= 75) return "Good writing quality";
  if (score >= 60) return "Improvements recommended";
  if (score >= 40) return "Significant revision recommended";
  return "Major writing issues identified";
}

export function editorialFeedback(recommendation) {
  return [
    "Draft editorial feedback for human review",
    recommendation.decision,
    recommendation.explanation,
    ...[["Strengths", recommendation.strengths], ["Concerns", recommendation.concerns],
      ["Suggested improvements", recommendation.improvements], ["Editorial next steps", recommendation.nextSteps]]
      .filter(([, items]) => items.length).map(([label, items]) => `${label}\n${items.map(item => `- ${item}`).join("\n")}`),
  ].join("\n\n");
}
