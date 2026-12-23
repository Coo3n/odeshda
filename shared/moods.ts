// The backdrops a user can choose for the mirror. The code calls a backdrop a "mood".
//
// The server and the website both import this file, so the list exists only once.
// - The website shows one backdrop per mood (the `data-mood` rules in web/src/styles/).
// - The server saves the chosen mood for a signed-in user and accepts only these words (server/src/preferences.ts).
//
// To add a mood: add the word here, then add its colours and its music on the website. TypeScript reports the places.
//
// Keep this file plain data without imports. Node (the server) and the browser (the website) both load it.

export const MOODS = ['street', 'club', 'gala'] as const;

export type Mood = (typeof MOODS)[number];
