declare namespace App {
  interface Locals {
    member: { email: string; name: string; image: string | null };
    isSignedIn?: boolean;
    sessionToken?: string;
  }
}
