/** Online version: no account creation, guests only. The API must have GUEST_ONLY=true as well. */
export function isGuestOnly(): boolean {
  return process.env.NEXT_PUBLIC_GUEST_ONLY === "true";
}
