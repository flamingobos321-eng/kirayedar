type NameSource = {
  firstName?: string | null;
  lastName?: string | null;
  unsafeMetadata?: unknown;
};

export function accountDisplayName(user: NameSource, email: string): string {
  const canonical = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  if (canonical) return canonical;

  // Client-editable metadata is accepted only as a bounded display name.
  const metadata = user.unsafeMetadata;
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const value = (metadata as Record<string, unknown>).displayName;
    if (typeof value === "string") {
      const name = value.trim();
      if (name.length > 0 && name.length <= 200) return name;
    }
  }
  return email.split("@")[0];
}
