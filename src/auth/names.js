// Display-name rules shared with Trivia-BE (NameRules): 2 to 16 characters.
// The server also filters bad words and checks uniqueness in a room.
export const NAME_MIN = 2;
export const NAME_MAX = 16;

export function nameProblem(name) {
  const length = [...name.trim()].length; // count emoji as one character
  if (length < NAME_MIN || length > NAME_MAX) return `Names must be ${NAME_MIN} to ${NAME_MAX} characters.`;
  return null;
}
