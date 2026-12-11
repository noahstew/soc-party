// Public, search-facing copy for each playable game. `id` matches the backend module ID.
// Adding an entry creates its page, share image, sitemap URL and structured data.
export type GameInfo = {
  id: string;
  title: string;
  tagline: string;
  description: string;
  genre: string;
  logo: string;
  minPlayers: number;
  maxPlayers: number;
  steps: { title: string; text: string }[];
  faq: { question: string; answer: string }[];
};

export const games: GameInfo[] = [
  {
    id: "zinger",
    title: "Zinger",
    tagline: "The funny-answer party game",
    description:
      "Answer ridiculous prompts, then vote for the funniest reply. Zinger is a free online party game for 3 to 8 players, each on their own device.",
    genre: "Party game",
    logo: "/zinger/logo.png",
    minPlayers: 3,
    maxPlayers: 8,
    steps: [
      {
        title: "Start a room",
        text: "Pick a name, create a room and send the link to your friends. You need 3 to 8 players.",
      },
      {
        title: "Write your zingers",
        text: "In rounds 1 and 2 everyone gets two prompts. Each prompt goes to two players, and you have 45 characters to be funnier than your rival.",
      },
      {
        title: "Vote head to head",
        text: "Both answers appear without names and everyone else picks a favorite. Votes are worth more in round 2, and winning every vote earns a bonus.",
      },
      {
        title: "Survive the final",
        text: "In round 3 everyone answers the same prompt and has three votes to hand out. The highest total score takes the top of the podium.",
      },
    ],
    faq: [
      {
        question: "Is Zinger free?",
        answer: "Yes. It is free to play and you do not need an account.",
      },
      {
        question: "Do we need a TV or a shared screen?",
        answer:
          "No. Every player sees the whole game on their own phone, tablet or computer, so it works in one room or over a call.",
      },
      {
        question: "How many people can play?",
        answer: "Zinger needs at least 3 players and supports up to 8.",
      },
    ],
  },
];

export function findGame(id: string): GameInfo | undefined {
  return games.find((game) => game.id === id);
}
