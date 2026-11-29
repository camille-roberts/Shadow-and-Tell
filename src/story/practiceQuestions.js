// Placeholder questions for testing the speech loop before Claude is connected.
// Each question has an open version, three easier follow-ups, and a yes/no
// version, matching the fallback steps in Section 4.4 (FR16).
// Later, Claude will generate these instead.

export const practiceQuestions = [
  {
    stage: "characters",
    open: "Who is the main character in your story?",
    followUps: [
      "Look at the puppets on the stage. Which one is the story about?",
      "Is the story about the rabbit or the bear?",
      "Can you say the name of one puppet?",
    ],
    yesNo: "Is the story about the rabbit?",
  },
  {
    stage: "setting",
    open: "Where does the story happen?",
    followUps: [
      "Is it inside or outside?",
      "Is it in a forest or at a house?",
      "Can you name one place?",
    ],
    yesNo: "Does the story happen in a forest?",
  },
  {
    stage: "problem",
    open: "What goes wrong in the story?",
    followUps: [
      "Does someone lose something, or get lost?",
      "Is there a storm, or an argument?",
      "Can you tell me one thing that goes wrong?",
    ],
    yesNo: "Does someone get lost?",
  },
  {
    stage: "feelings",
    open: "How does the main character feel when that happens?",
    followUps: [
      "Are they happy, sad, mad, or scared?",
      "Are they sad or scared?",
      "Can you say one feeling?",
    ],
    yesNo: "Do they feel scared?",
  },
  {
    stage: "resolution",
    open: "How does the story end?",
    followUps: [
      "Who helps fix the problem?",
      "Do they find what they lost, or make a new friend?",
      "Can you tell me one thing that happens at the end?",
    ],
    yesNo: "Does a friend help at the end?",
  },
];
