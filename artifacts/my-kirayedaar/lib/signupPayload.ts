// Display-only data: never use this metadata for roles or paid access.
export function signupPayload(name: string, email: string, password: string) {
  return {
    emailAddress: email.trim(),
    password,
    unsafeMetadata: { displayName: name.trim() },
  };
}
