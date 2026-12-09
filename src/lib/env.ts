function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable: ${name}. See .env.example`);
  return value;
}

// Read lazily so `next build` works without secrets present.
export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: () =>
    required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  credentialsKey: () => required("CREDENTIALS_ENCRYPTION_KEY", process.env.CREDENTIALS_ENCRYPTION_KEY),
  timeZone: () => process.env.APP_TIMEZONE || "Asia/Kolkata",
};
