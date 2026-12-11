// Security questions used to reset a forgotten password. Shared by the app and the server.
export const SECURITY_QUESTIONS = [
  { id: "pet", text: "What was the name of your first pet?" },
  { id: "school", text: "What was the name of your first school?" },
  { id: "city", text: "In which city were you born?" },
  { id: "food", text: "What is your favourite food?" },
  { id: "friend", text: "What was the name of your childhood best friend?" },
  { id: "teacher", text: "Who was your favourite teacher?" },
];

export const questionText = (id) => (SECURITY_QUESTIONS.find((q) => q.id === id) || { text: id }).text;

// Answers are compared ignoring capital letters and extra spaces
export const normalizeAnswer = (answer) => String(answer || "").trim().toLowerCase().replace(/\s+/g, " ");

export const MIN_ANSWER_LENGTH = 2;
