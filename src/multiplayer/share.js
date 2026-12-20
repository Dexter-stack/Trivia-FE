/** The share link players open (or scan) to join: the server's join_url when it sends one. */
export const inviteUrl = (room) => room.joinUrl ?? `${window.location.origin}/room/${room.code}`;

/** "trivia.example.com" from the share link, for "Join at …". */
export function inviteHost(room) {
  try {
    return new URL(inviteUrl(room)).host;
  } catch {
    return window.location.host;
  }
}
